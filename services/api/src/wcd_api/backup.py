"""Encrypted copies of the league's database, kept off the server, and putting one back (ADR 0014).

    python -m wcd_api.backup new-key            make the key pair, once
    python -m wcd_api.backup run                the `backup` service in deploy/compose.yaml
    python -m wcd_api.backup now                one copy right away, for example before a deploy
    python -m wcd_api.backup restore URL        put a copy back (use deploy/restore.sh)
    python -m wcd_api.backup restore --check URL   read a copy and change nothing

A copy is the whole SQLite file minus `LEFT_OUT`, built in memory, encrypted with a public key and
sent to a web address that only accepts uploads. The server can't read, list or delete its copies:
the private key and the storage account are Zach's.
"""

from __future__ import annotations

import argparse
import contextlib
import getpass
import hashlib
import hmac
import logging
import os
import secrets
import sqlite3
import sys
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

import httpx
import pyrage
from pyrage import x25519
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.pool import StaticPool

from wcd_api.access.store import AccessError, AccessStore, utc_now
from wcd_api.db import bring_up_to_date

# Rows not worth keeping: they only matter for minutes or days, and bringing old ones back could
# sign in someone who signed out, or revive a cancelled Invite Link. Every other table is copied,
# so a new one is covered without a change here.
LEFT_OUT = ("battle_ticket", "session", "showdown_link_request", "invite")

CHECK_SECONDS = 10 * 60
# Even if nothing changed: the storage deletes copies by age, so a quiet league would run out.
DAILY_SECONDS = 24 * 60 * 60
HEALTH_FILE = Path("/tmp/wcd-backup-ok")  # noqa: S108 - the container's own, and it holds nothing

logger = logging.getLogger("wcd_api.backup")


class BackupError(Exception):
    """Something Zach needs to read. Never holds the storage address, which works as a password."""


@dataclass(frozen=True)
class Settings:
    database: Path
    id_key: str
    upload_url: str
    public_key: str

    @property
    def on(self) -> bool:
        return bool(self.upload_url)

    @classmethod
    def from_env(cls, env: Mapping[str, str] = os.environ) -> Settings:
        url = make_url(env.get("WCD_DATABASE_URL") or "sqlite://")
        if url.get_backend_name() != "sqlite" or not url.database:
            raise BackupError("Backups only know SQLite. Is WCD_DATABASE_URL something else?")
        id_key = env.get("WCD_ID_KEY", "")
        if not id_key:
            raise BackupError("WCD_ID_KEY is not set.")
        upload_url = env.get("WCD_BACKUP_URL", "").strip()
        public_key = env.get("WCD_BACKUP_PUBLIC_KEY", "").strip()
        if bool(upload_url) != bool(public_key):
            raise BackupError("Set both WCD_BACKUP_URL and WCD_BACKUP_PUBLIC_KEY, or neither.")
        if public_key:
            _recipient(public_key)
        return cls(Path(url.database), id_key, upload_url, public_key)


# --- Making a copy -------------------------------------------------------------------------------


def _recipient(public_key: str) -> x25519.Recipient:
    try:
        return x25519.Recipient.from_str(public_key)
    except pyrage.RecipientError:
        raise BackupError("WCD_BACKUP_PUBLIC_KEY should be the line starting with age1.") from None


def _id_key_check(id_key: str) -> str:
    """Tells whether a copy goes with this server's WCD_ID_KEY, without revealing the key."""
    return hmac.new(id_key.encode(), b"wcd backup: which id key", hashlib.sha256).hexdigest()


def _tables(db: sqlite3.Connection) -> set[str]:
    return {name for (name,) in db.execute("select name from sqlite_master where type = 'table'")}


def _count(db: sqlite3.Connection, table: str) -> int:
    return int(db.execute(f"select count(*) from {table}").fetchone()[0])  # noqa: S608 - from _tables


def read_database(path: Path) -> sqlite3.Connection:
    """The live database without `LEFT_OUT`, in memory. Safe while the API is running."""
    copy = sqlite3.connect(":memory:", isolation_level=None)
    try:
        with contextlib.closing(
            sqlite3.connect(f"{path.absolute().as_uri()}?mode=ro", uri=True)
        ) as live:
            live.backup(copy)
        for table in _tables(copy).intersection(LEFT_OUT):
            copy.execute(f"delete from {table}")  # noqa: S608 - from LEFT_OUT
        copy.execute("vacuum")  # deleted rows stay readable in the file until this
    except sqlite3.Error as err:
        copy.close()
        raise BackupError(f"Couldn't read the database: {err}") from None
    return copy


def seal(copy: sqlite3.Connection, settings: Settings, made_at: datetime) -> bytes:
    """Label a copy with its time and WCD_ID_KEY check, and encrypt it."""
    copy.execute("create table backup_info (made_at text, id_key_check text)")
    copy.execute(
        "insert into backup_info values (?, ?)",
        (made_at.astimezone(UTC).isoformat(timespec="seconds"), _id_key_check(settings.id_key)),
    )
    return bytes(pyrage.encrypt(copy.serialize(), [_recipient(settings.public_key)]))


def upload(sealed: bytes, settings: Settings, made_at: datetime) -> None:
    # The random part keeps someone who broke into the server from overwriting older copies: the
    # address can't list names, and this one is never logged.
    name = f"wcd-{made_at.astimezone(UTC):%Y%m%dT%H%M%SZ}-{secrets.token_hex(8)}.age"
    try:
        r = httpx.put(f"{settings.upload_url.rstrip('/')}/{name}", content=sealed, timeout=60)
    except (httpx.HTTPError, httpx.InvalidURL) as err:
        raise BackupError(f"Couldn't reach the backup storage ({type(err).__name__}).") from None
    if not r.is_success:
        hint = " Has the upload address expired?" if r.status_code in (401, 403, 404) else ""
        raise BackupError(f"The backup storage refused the copy (HTTP {r.status_code}).{hint}")


class Backups:
    """Decides when a copy is due: when anything kept has changed, and at least once a day.

    So a deleted account is out of the newest copy within `CHECK_SECONDS`. What was last sent is
    remembered only in memory; a restart sends one more copy."""

    def __init__(
        self,
        settings: Settings,
        *,
        clock: Callable[[], datetime] = utc_now,
    ) -> None:
        self._settings = settings
        self._clock = clock
        self._sent: tuple[str, datetime] | None = None

    def check(self, *, force: bool = False) -> bool:
        """Send a copy if one is due. Returns whether it did."""
        now = self._clock()
        with contextlib.closing(read_database(self._settings.database)) as copy:
            # A rebuilt server starts empty. Sending that would put empty copies on top of the
            # good ones just when they're needed.
            if "coach" not in _tables(copy) or _count(copy, "coach") == 0:
                return False
            digest = hashlib.sha256("\n".join(copy.iterdump()).encode()).hexdigest()
            if self._sent and not force:
                last_digest, last_time = self._sent
                if digest == last_digest and (now - last_time).total_seconds() < DAILY_SECONDS:
                    return False
            upload(seal(copy, self._settings, now), self._settings, now)
        self._sent = (digest, now)
        return True


# --- Putting a copy back -------------------------------------------------------------------------


@dataclass(frozen=True)
class OpenedCopy:
    db: sqlite3.Connection
    made_at: str
    leagues: list[str]
    coaches: int


def open_copy(sealed: bytes, private_key: str, id_key: str) -> OpenedCopy:
    """Decrypt a copy and check that it's whole and belongs with this server's WCD_ID_KEY."""
    try:
        identity = x25519.Identity.from_str(private_key.strip())
    except pyrage.IdentityError:
        raise BackupError("That isn't a backup key. It starts with AGE-SECRET-KEY-1.") from None
    try:
        data = pyrage.decrypt(sealed, [identity])
    except pyrage.DecryptError:
        raise BackupError("This key doesn't open this copy, or the copy is damaged.") from None

    db = sqlite3.connect(":memory:", isolation_level=None)
    try:
        db.deserialize(data)
        problems = [r[0] for r in db.execute("pragma integrity_check") if r[0] != "ok"]
        if problems or db.execute("pragma foreign_key_check").fetchone():
            raise BackupError("The copy opened, but its data is damaged. Try another one.")
        made_at, id_key_check = db.execute("select * from backup_info").fetchone()
        db.execute("drop table backup_info")
        leagues = [name for (name,) in db.execute("select name from league order by id")]
        coaches = _count(db, "coach")
    except sqlite3.Error as err:
        raise BackupError(f"The copy opened, but it isn't a league database: {err}") from None
    if not hmac.compare_digest(id_key_check, _id_key_check(id_key)):
        raise BackupError(
            "This copy was made with a different WCD_ID_KEY, so nobody could sign in to their "
            "account. Put the old WCD_ID_KEY from your password manager in deploy/.env first."
        )
    return OpenedCopy(db, made_at, leagues, coaches)


def left_since(copy: OpenedCopy, live: sqlite3.Connection) -> dict[int, str]:
    """Accounts in the copy that the server no longer has: coach id in the copy -> name."""
    here = {h for (h,) in live.execute("select discord_id_hash from coach")}
    rows = copy.db.execute("select id, discord_id_hash, display_name from coach order by id")
    return {coach_id: name for coach_id, id_hash, name in rows if id_hash not in here}


def forget(copy: OpenedCopy, coach_ids: list[int], id_key: str) -> list[int]:
    """Delete accounts from the copy the way the site does. Returns those it had to keep, because
    they're a League's only Admin."""
    engine = create_engine("sqlite://", creator=lambda: copy.db, poolclass=StaticPool)
    bring_up_to_date(engine)  # the copy may be older than the last migration
    store = AccessStore(engine, id_key=id_key)
    kept = []
    for coach_id in coach_ids:
        try:
            store.delete_account(coach_id)
        except AccessError:
            kept.append(coach_id)
    return kept


def put_back(copy: OpenedCopy, path: Path) -> None:
    """Replace the live database file in one step. The API must be stopped."""
    fresh = path.with_name(f"{path.name}.restoring")
    fresh.unlink(missing_ok=True)
    try:
        copy.db.execute("vacuum")  # or accounts just deleted stay readable in the file
        with contextlib.closing(sqlite3.connect(fresh)) as db:
            copy.db.backup(db)
        with fresh.open("rb") as f:
            os.fsync(f.fileno())
        # Leftovers of the old file would be applied to the new one.
        for suffix in ("-journal", "-wal", "-shm"):
            path.with_name(path.name + suffix).unlink(missing_ok=True)
        fresh.replace(path)
    finally:
        fresh.unlink(missing_ok=True)


def fetch(source: str) -> bytes:
    if not source.startswith(("https://", "http://")):
        return Path(source).read_bytes()
    try:
        r = httpx.get(source, timeout=60, follow_redirects=True)
    except (httpx.HTTPError, httpx.InvalidURL) as err:
        raise BackupError(f"Couldn't download the copy ({type(err).__name__}).") from None
    if not r.is_success:
        raise BackupError(f"Couldn't download the copy (HTTP {r.status_code}).")
    return r.content


def restore(
    settings: Settings,
    source: str,
    private_key: str,
    *,
    check_only: bool = False,
    safety_copy: bool = True,
    ask: Callable[[str], str] = input,
) -> None:
    copy = open_copy(fetch(source), private_key, settings.id_key)
    print(f"Copy from {copy.made_at}: {', '.join(copy.leagues)}, {copy.coaches} coach account(s).")
    if check_only:
        print("The copy is good. Nothing on the server was changed.")
        return

    live = None
    if settings.database.exists():
        try:
            live = read_database(settings.database)
        except BackupError as err:
            print(f"{err} Replacing it.")
    if live is not None and "coach" in _tables(live) and _count(live, "coach"):
        if gone := left_since(copy, live):
            print("In the copy but no longer on the server:", ", ".join(gone.values()))
            print("If they deleted their account or were removed, they should stay deleted.")
            answer = ""
            while answer not in ("delete", "keep"):
                answer = ask("Type delete to leave them out, or keep to bring them back: ").strip()
            if answer == "delete":
                for coach_id in forget(copy, list(gone), settings.id_key):
                    print(f"Kept {gone[coach_id]}: they're the only admin of a league in the copy.")
        if safety_copy:
            if not settings.on:
                raise BackupError(
                    "Backups are off, so what's on the server now can't be saved first. Set them "
                    "up, or add --no-safety-copy to replace it for good."
                )
            Backups(settings).check(force=True)
            print("Saved what was on the server as a new copy, in case you want it back.")
    put_back(copy, settings.database)
    print(f"Restored {_count(copy.db, 'coach')} coach account(s). Everyone needs to sign in again.")


# --- Command line --------------------------------------------------------------------------------


def run(settings: Settings, *, sleep: Callable[[float], None] = time.sleep) -> None:
    if not settings.on:
        logger.warning("Backups are OFF: WCD_BACKUP_URL isn't set (deploy/README.md).")
    backups = Backups(settings)
    while True:
        if settings.on:
            try:
                if backups.check():
                    logger.info("Sent a copy.")
                HEALTH_FILE.touch()
            except BackupError as err:
                HEALTH_FILE.unlink(missing_ok=True)
                logger.error("No copy made: %s Trying again in 10 minutes.", err)
        sleep(CHECK_SECONDS)


def new_key() -> None:
    identity = x25519.Identity.generate()
    print("Private key. Save it in your password manager, and nowhere on the server:")
    print(f"  {identity}")
    print("Public key. Put this line in deploy/.env:")
    print(f"  WCD_BACKUP_PUBLIC_KEY={identity.to_public()}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m wcd_api.backup")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("new-key", help="make the key pair")
    sub.add_parser("run", help="send copies until stopped")
    sub.add_parser("now", help="send one copy")
    sub.add_parser("health", help="exit 1 if the last attempt failed")
    back = sub.add_parser("restore", help="put a copy back")
    back.add_argument("source", help="web address or file of the copy")
    back.add_argument("--check", action="store_true", help="read the copy, change nothing")
    back.add_argument("--no-safety-copy", action="store_true")
    args = parser.parse_args(argv)

    # httpx logs every address it calls, and the upload address works as a password.
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    try:
        if args.command == "new-key":
            new_key()
            return 0
        settings = Settings.from_env()
        if args.command == "health":
            return 0 if not settings.on or HEALTH_FILE.exists() else 1
        if args.command == "run":
            run(settings)
        elif args.command == "now":
            if not settings.on:
                raise BackupError("Backups are off: set WCD_BACKUP_URL and WCD_BACKUP_PUBLIC_KEY.")
            sent = Backups(settings).check()
            print("Sent a copy." if sent else "Nobody has an account yet, so there's no copy.")
        else:
            restore(
                settings,
                args.source,
                getpass.getpass("Backup private key (nothing shows as you paste): "),
                check_only=args.check,
                safety_copy=not args.no_safety_copy,
            )
    except (BackupError, OSError) as err:
        print(f"Stopped: {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
