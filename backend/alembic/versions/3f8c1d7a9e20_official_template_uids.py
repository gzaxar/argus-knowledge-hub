"""Official template texts are named by what they are

Each installation kept the official templates' texts it used under a random uid, so the same text had another uid
on every installation, and a portable archive could not carry a document made from it to one that had kept the
text itself. A text is now named uuid5(namespace, "official_id|version|sha256") (app.services.template_store), and
the texts already kept are renamed, with the generations that name them.

Revision ID: 3f8c1d7a9e20
Revises: 26e84ef5080d
"""
import uuid

import sqlalchemy as sa
from alembic import op

revision = "3f8c1d7a9e20"
down_revision = "26e84ef5080d"
branch_labels = None
depends_on = None

NAMESPACE = uuid.UUID("6a1f0f4e-2b8d-5c3e-9a71-0d4b8e2f6c15")     # app.services.template_store.OFFICIAL_NAMESPACE


def _generation_fk(bind) -> dict:
    for fk in sa.inspect(bind).get_foreign_keys("document_generations"):
        if fk["referred_table"] == "document_template_versions":
            return fk
    raise RuntimeError("document_generations has no foreign key to document_template_versions")


def upgrade() -> None:
    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT uid, official_id, version, sha256 FROM document_template_versions "
                                "WHERE template_uid IS NULL AND official_id IS NOT NULL")).all()
    renames = {r.uid: str(uuid.uuid5(NAMESPACE, f"{r.official_id}|{r.version}|{r.sha256}")) for r in rows}
    renames = {old: new for old, new in renames.items() if old != new}
    if not renames:
        return
    fk = _generation_fk(bind)
    op.drop_constraint(fk["name"], "document_generations", type_="foreignkey")
    # A published version is never changed (document_template_versions_no_update): its text is not, only its name.
    op.execute("ALTER TABLE document_template_versions DISABLE TRIGGER document_template_versions_no_update")
    for old, new in renames.items():
        bind.execute(sa.text("UPDATE document_template_versions SET uid = :new WHERE uid = :old"),
                     {"old": old, "new": new})
        bind.execute(sa.text("UPDATE document_generations SET template_version_uid = :new "
                             "WHERE template_version_uid = :old"), {"old": old, "new": new})
    op.execute("ALTER TABLE document_template_versions ENABLE TRIGGER document_template_versions_no_update")
    op.create_foreign_key(fk["name"], "document_generations", "document_template_versions",
                          fk["constrained_columns"], fk["referred_columns"],
                          ondelete=(fk.get("options") or {}).get("ondelete"))


def downgrade() -> None:
    # The old uids were random: the new ones name the same texts and are kept.
    pass
