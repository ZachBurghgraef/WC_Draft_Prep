"""Admin commands for the server's shell, for the steps that come before any Admin exists.

    uv run python -m wcd_api.access.cli create-league "WC Draft League"
        Creates the League and its Admin Coach Slot, and prints that slot's Invite Link.
        Open it, sign in with Discord, and you're the league's first Admin.

    uv run python -m wcd_api.access.cli invite <slot id>
        A fresh Invite Link for a slot (revokes the slot's older links).

Uses the same `WCD_DATABASE_URL` as the API. `WCD_SITE_URL` (default http://localhost:3000) is
the site the printed links point at.
"""

from __future__ import annotations

import argparse
import os
import sys

from wcd_api.access.routes import get_store


def invite_link(token: str) -> str:
    site = os.environ.get("WCD_SITE_URL", "http://localhost:3000").rstrip("/")
    return f"{site}/invite/{token}"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="wcd_api.access.cli")
    sub = parser.add_subparsers(dest="command", required=True)
    create = sub.add_parser("create-league", help="create a league and its first admin invite")
    create.add_argument("name")
    invite = sub.add_parser("invite", help="new invite link for a coach slot")
    invite.add_argument("slot_id", type=int)
    args = parser.parse_args(argv)

    store = get_store()
    if args.command == "create-league":
        league_id, slot_id = store.create_league(args.name)
        created = store.create_invite(slot_id)
        print(f"League {league_id} created with Admin slot {slot_id}.")
    else:
        created = store.create_invite(args.slot_id)
    print(f"Invite link (one use, expires {created.expires_at:%Y-%m-%d %H:%M} UTC):")
    print(invite_link(created.token))
    return 0


if __name__ == "__main__":
    sys.exit(main())
