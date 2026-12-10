"""What a portable archive carries: every table is exported or said not to be, and what the archive was missing —
floors, floor plans and what is placed on them, rack mountings, map features, document folders and templates,
activities, watchers, access reviews, golden incidents, AI suggestions, equipment class requests — travels.

ELI's hub showed AB1 with no place and no floor plan: the archives the cloud published never carried them."""
from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import Base
from app.models.access_review import AccessReview
from app.models.activity import Activity, ActivitySeries, ActivityWorkspace
from app.models.ai_suggestion import AISuggestion
from app.models.asset import Asset
from app.models.document import Document
from app.models.document_navigation import DocumentFolder, DocumentPlacement
from app.models.document_template import DocumentGeneration, DocumentTemplate, DocumentTemplateVersion
from app.models.equipment_class import EquipmentClassRequest
from app.models.indoor import FloorPlan, IndoorPlacement, PlaceLevel
from app.models.legacy_migration import GoldenIncident
from app.models.rack import RackMounting
from app.models.spatial import SpatialFeature
from app.models.workflow import RecordWatcher, TicketEscalation
from app.portability.families import FAMILIES, NOT_EXPORTED
from app.services import template_store

from tests.test_portability import dbs, env, populate, run_export, run_import  # noqa: F401 — fixtures

T = datetime(2026, 12, 1, 9, 0, tzinfo=timezone.utc)


def test_every_table_is_exported_or_said_not_to_be():
    exported = {f.table for f in FAMILIES}
    tables = set(Base.metadata.tables)
    assert not (exported & set(NOT_EXPORTED)), sorted(exported & set(NOT_EXPORTED))
    assert not (tables - exported - set(NOT_EXPORTED)), \
        f"tables an archive says nothing about: {sorted(tables - exported - set(NOT_EXPORTED))}"
    assert not (set(NOT_EXPORTED) - tables), f"no such tables: {sorted(set(NOT_EXPORTED) - tables)}"


def test_an_official_templates_text_has_the_same_uid_everywhere():
    a = template_store.official_uid("procedure", 3, "ab" * 32)
    assert a == template_store.official_uid("procedure", 3, "ab" * 32)
    assert a != template_store.official_uid("procedure", 4, "ab" * 32)
    assert str(uuid.UUID(a)) == a


def _plan_file(tmp, name: bytes) -> str:
    p = tmp / "files" / f"plan-{uuid.uuid4().hex[:6]}.png"
    p.parent.mkdir(exist_ok=True)
    p.write_bytes(b"\x89PNG floor plan of " + name)
    return str(p)


def _place(db, s, tmp) -> dict:
    """A room with a floor and its plan, the pump placed on it, and a rack with the pump mounted."""
    ids = {k: str(uuid.uuid4()) for k in ("room", "rack", "level", "plan", "placement", "mounting", "feature")}
    pump = db.get(Asset, s.unit)
    db.add_all([Asset(uid=ids["room"], workspace_id=s.inv, key=f"{s.fac}-AB1", name="AB1", type=pump.type,
                      schema_uid=pump.schema_uid, attributes={}),
                Asset(uid=ids["rack"], workspace_id=s.inv, key=f"{s.fac}-RK1", name="RK1", type=pump.type,
                      schema_uid=pump.schema_uid, attributes={})])
    db.flush()
    db.add(PlaceLevel(uid=ids["level"], workspace_id=s.inv, place_uid=ids["room"], name="Ground floor", ordinal=0))
    db.flush()
    db.add(FloorPlan(uid=ids["plan"], workspace_id=s.inv, place_uid=ids["room"], level_uid=ids["level"],
                     name="ELI-NP areas", storage_path=_plan_file(tmp, s.fac.encode()), mime_type="image/png",
                     width_px=900, height_px=600, source_kind="image"))
    db.flush()
    db.add(IndoorPlacement(uid=ids["placement"], workspace_id=s.inv, asset_uid=s.unit, place_uid=ids["room"],
                           level_uid=ids["level"], plan_uid=ids["plan"], plan_x=455, plan_y=280, source="manual",
                           state="confirmed"))
    db.add(RackMounting(uid=ids["mounting"], workspace_id=s.inv, rack_uid=ids["rack"], asset_uid=s.unit,
                        kind="device", start_u=10, height_u=2, face="front", source="manual", state="confirmed"))
    db.add(SpatialFeature(uid=ids["feature"], workspace_id=s.inv, subject_kind="asset", subject_uid=ids["room"],
                          role="footprint", geometry={"type": "Point", "coordinates": [26.03, 44.35]},
                          geometry_type="Point", crs="EPSG:4326", source="manual", valid_from=T, state="confirmed",
                          created_at=T))
    return ids


def _the_rest(db, s) -> dict:
    """A folder with the procedure in it, a template and a document made from it and from an official text,
    an activity series with an occurrence shared with the other workspace, an escalation, a watcher, an access
    review, a golden incident, an AI suggestion and an equipment class request."""
    ids = {k: str(uuid.uuid4()) for k in ("folder", "template", "version", "official", "generation", "series",
                                          "activity", "review", "incident")}
    db.add(DocumentFolder(uid=ids["folder"], name="Procedures", workspace_id=s.inv))
    db.flush()
    db.add(DocumentPlacement(document_uid=s.doc, folder_uid=ids["folder"], workspace_id=s.inv))
    db.add(DocumentTemplate(uid=ids["template"], workspace_id=s.inv, scope="workspace", owner_user_id="u-rossi",
                            document_type="procedure", name="Vacuum procedure", base_template_id="procedure",
                            base_version=1, draft_source="# {{title}}", latest_version=1, active=True, archived=False))
    db.flush()
    db.add(DocumentTemplateVersion(uid=ids["version"], template_uid=ids["template"], version=1,
                                   source="# {{title}}", sha256="1" * 64))
    sha = hashlib.sha256(b"official").hexdigest()
    ids["official"] = template_store.official_uid("procedure", 2, sha)
    db.add(DocumentTemplateVersion(uid=ids["official"], official_id="procedure", version=2, source="# official",
                                   sha256=sha, note="shipped with ARGUS"))
    db.flush()
    revision = db.get(Document, s.doc).current_revision_uid
    db.add(DocumentGeneration(uid=ids["generation"], workspace_id=s.inv, document_uid=s.doc, revision_uid=revision,
                              template_version_uid=ids["official"], template_id="procedure", template_version=2,
                              template_scope="official", source_kind="blank", source_metadata={}, dates={},
                              extraction={}, issues=[]))
    db.add(ActivitySeries(uid=ids["series"], workspace_id=s.inv, owner_user_id="u-rossi", title="Bake-out",
                          visibility="workspace", rrule="FREQ=WEEKLY", first_local="2026-12-01T09:00",
                          timezone="Europe/Rome", all_day=False, ended=False, asset_uid=s.unit))
    db.flush()
    db.add(Activity(uid=ids["activity"], workspace_id=s.inv, series_uid=ids["series"], occurrence_key="2026-12-01",
                    assignee_user_id="u-rossi", status="planned", timezone="Europe/Rome", all_day=False,
                    planned_start=T, asset_uid=s.unit))
    db.flush()
    db.add(ActivityWorkspace(workspace_id=s.ws, activity_uid=ids["activity"]))
    db.add(TicketEscalation(issue_uid=s.issue, state="open", entered_at=T, due_at=T + timedelta(days=1),
                            escalated_at=T + timedelta(days=2), escalated_to=["rossi@example.org"]))
    db.add(RecordWatcher(subject="asset", subject_uid=s.unit, user_id="u-rossi", created_at=T))
    db.add(AccessReview(id=ids["review"], workspace_id=s.inv, created_by="rossi@example.org", created_at=T,
                        snapshot={"members": 1}, snapshot_hash="2" * 64, changes=[], signatures=[],
                        required_signers=1))
    db.add(GoldenIncident(id=ids["incident"], workspace_id=s.inv, name="Pump trip", symptoms=["pressure"],
                          symptom_kind={}, healthy=[], expected_causes=[s.unit], ticket_uid=s.issue,
                          created_by="rossi@example.org", created_at=T))
    db.add(AISuggestion(target_type="asset", target_uid=s.unit, field="model", suggested_value="StarCell 500",
                        model="qwen", created_at=T, status="pending", workspace_id=s.inv))
    db.add(EquipmentClassRequest(class_name="Ion Pump", attribute="flange", requested_by="rossi@example.org",
                                 workspace_id=s.inv, created_at=T))
    return ids


def test_places_plans_racks_documents_activities_and_the_rest_travel(dbs, env):
    src, dst = dbs(), dbs()
    s = populate(src, env.tmp)
    with Session(src) as db:
        p = _place(db, s, env.tmp)
        r = _the_rest(db, s)
        db.commit()
    view, manifest = run_export(src, env, s)
    for fam in ("place_levels", "floor_plans", "indoor_placements", "rack_mountings", "spatial_features",
                "document_folders", "document_navigation_placements", "document_templates",
                "document_template_versions", "document_generations", "activity_series", "activities",
                "activity_workspaces", "ticket_escalations", "record_watchers", "access_reviews", "golden_incidents",
                "ai_suggestions", "equipment_class_requests"):
        assert manifest["families"][fam]["rows"] >= 1, fam
    run_import(dst, env, view["git"]["tag"])
    with Session(dst) as db:
        plan = db.get(FloorPlan, p["plan"])
        assert plan is not None and plan.name == "ELI-NP areas"
        with open(plan.storage_path, "rb") as f:
            assert f.read() == b"\x89PNG floor plan of " + s.fac.encode()
        placed = db.get(IndoorPlacement, p["placement"])
        assert (placed.plan_uid, placed.plan_x, placed.plan_y) == (p["plan"], 455, 280)
        assert db.get(RackMounting, p["mounting"]).start_u == 10
        assert json.loads(db.get(SpatialFeature, p["feature"]).geometry)["coordinates"] == [26.03, 44.35]
        assert db.get(DocumentPlacement, s.doc).folder_uid == r["folder"]
        assert db.get(DocumentGeneration, r["generation"]).template_version_uid == r["official"]
        assert db.get(DocumentTemplateVersion, r["version"]).template_uid == r["template"]
        assert db.get(Activity, r["activity"]).series_uid == r["series"]
        assert db.scalar(select(ActivityWorkspace).where(ActivityWorkspace.activity_uid == r["activity"])) \
            .workspace_id == s.ws
        assert db.scalar(select(TicketEscalation).where(TicketEscalation.issue_uid == s.issue)) is not None
        assert db.scalar(select(RecordWatcher).where(RecordWatcher.subject_uid == s.unit)).user_id == "u-rossi"
        assert db.get(AccessReview, r["review"]) is not None
        assert db.get(GoldenIncident, r["incident"]).ticket_uid == s.issue
        assert db.scalar(select(AISuggestion).where(AISuggestion.target_uid == s.unit)).suggested_value == "StarCell 500"
        assert db.scalar(select(EquipmentClassRequest).where(EquipmentClassRequest.attribute == "flange")) is not None


def test_a_floor_plan_drawn_after_the_first_export_comes_with_the_next_increment(dbs, env):
    """ELI imported the cloud's archives before they carried floor plans: the next increment brings them, because an
    increment states the whole of every family but the ledger's events."""
    src, dst = dbs(), dbs()
    s = populate(src, env.tmp)
    first, _ = run_export(src, env, s, mode="full")
    run_import(dst, env, first["git"]["tag"])
    with Session(src) as db:
        p = _place(db, s, env.tmp)
        db.commit()
    later, _ = run_export(src, env, s, mode="incremental", base=first["id"])
    run_import(dst, env, later["git"]["tag"])
    with Session(dst) as db:
        assert db.get(IndoorPlacement, p["placement"]).plan_uid == p["plan"]
        assert db.get(FloorPlan, p["plan"]) is not None


def test_the_official_texts_already_kept_are_renamed_with_the_documents_made_from_them():
    """Migration 3f8c1d7a9e20: an installation's official texts get the uid every installation gives them."""
    import os
    import secrets
    import subprocess
    import sys
    from pathlib import Path

    from sqlalchemy import create_engine, text

    from app.models.document import DocumentRevision
    from app.models.workspace import Workspace
    from tests.test_portability import _url
    backend = Path(__file__).resolve().parents[1]
    name = f"argus_tpl_{secrets.token_hex(4)}"
    admin = create_engine(_url("postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as c:
        c.execute(text(f'CREATE DATABASE "{name}"'))
    env_ = {**os.environ, "DATABASE_URL": _url(name)}

    def upgrade(to):
        done = subprocess.run([sys.executable, "-m", "alembic", "upgrade", to], cwd=backend, env=env_,
                              capture_output=True, text=True)
        assert done.returncode == 0, done.stderr[-3000:]
    eng = create_engine(_url(name))
    try:
        upgrade("26e84ef5080d")
        sha, old, gen = "3" * 64, str(uuid.uuid4()), str(uuid.uuid4())
        with Session(eng) as db:
            db.add(Workspace(id="w", name="W"))
            db.flush()
            db.add(Document(uid="d", workspace_id="w", code="W-1", title="Made from a template"))
            db.flush()
            db.add(DocumentRevision(uid="r", document_uid="d", revision_number=1, state="draft", body_markdown="x"))
            db.add(DocumentTemplateVersion(uid=old, official_id="procedure", version=2, source="#", sha256=sha))
            db.flush()
            db.add(DocumentGeneration(uid=gen, workspace_id="w", document_uid="d", revision_uid="r",
                                      template_version_uid=old, template_id="procedure", template_version=2,
                                      template_scope="official", source_kind="blank", source_metadata={}, dates={},
                                      extraction={}, issues=[]))
            db.commit()
        upgrade("head")
        new = template_store.official_uid("procedure", 2, sha)
        with Session(eng) as db:
            assert db.get(DocumentTemplateVersion, old) is None
            assert db.get(DocumentTemplateVersion, new).sha256 == sha
            assert db.get(DocumentGeneration, gen).template_version_uid == new
    finally:
        eng.dispose()
        with admin.connect() as c:
            c.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        admin.dispose()
