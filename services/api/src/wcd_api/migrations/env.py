"""Run by Alembic. `wcd_api.db.bring_up_to_date` passes the connection and owns the transaction."""

from alembic import context

from wcd_api.db import metadata

context.configure(
    connection=context.config.attributes["connection"],
    target_metadata=metadata,
    render_as_batch=True,  # SQLite can't alter a column in place
    transactional_ddl=True,
)
context.run_migrations()
