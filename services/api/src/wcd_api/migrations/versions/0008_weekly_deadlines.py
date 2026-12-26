"""The Weekly Deadline counts from the day a week starts, and the API deals with it when it passes.

Weeks start on a Monday so far, so a Season's old weekday (0 was Monday) means the same day. The old
default, Sunday 11:59 PM, left no time to play and becomes the new one, the fourth day.
"""

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"


def upgrade() -> None:
    with op.batch_alter_table("season") as table:
        table.add_column(sa.Column("settled_until", sa.DateTime(timezone=True)))
    op.execute(
        "UPDATE season SET deadline_day = 3 WHERE deadline_day = 6 AND deadline_time = '23:59'"
    )
