# Changing the database

The API's database on the server holds real accounts, so a change to a table has to reach it without
losing anything. Migrations do that. They live in `services/api/src/wcd_api/migrations/versions/`,
numbered in order, and use [Alembic](https://alembic.sqlalchemy.org/).

`wcd_api.db.bring_up_to_date(engine)` runs the ones a database hasn't had. The API and its command
line call it when they first open the database, so a deploy needs no extra step. It's all or
nothing: if a migration fails, the database stays as it was and the API doesn't start.

## Adding one

1. Change the table where it's declared (`access/store.py` or `season/tables.py`).
2. Run `uv run pytest tests/migrations`. It fails and prints what differs.
3. Add the next numbered file with an `upgrade()` that makes that change. Copy the shape of
   `0002_seasons_and_drafts.py`. SQLite can't alter a column in place, so use
   `with op.batch_alter_table("...") as table:`. A new column on a table that has rows needs a
   `server_default` or has to allow nulls.
4. Put its file name, without `.py`, in `migrations/LATEST`. If Git reports a conflict in that file,
   someone else added a migration first: renumber yours to follow theirs.
5. Write the migration on its own terms: never import the tables from the app, because they'll
   have moved on by the time an old database runs it.
6. Run the tests again. One of them upgrades `tests/migrations/before_migrations.sql`, a copy of the
   database layout from before migrations began, and checks that every row is still there.

Never edit a migration that has been deployed; add another. There's no way back down: to undo a
deploy that changed the database, restore a backup from before it. Make one just before such a
deploy. `deploy/README.md` has the commands for both, and for a server without backups yet.
Restoring an older backup is fine: the API brings it up to date when it starts.
