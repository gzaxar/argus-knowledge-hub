"""Workspace bundles (app/bundle, docs/workspace-bundle.md): the registry covers every table, the two demo workspaces
install from their directories and survive a round trip, and broken, unsafe or unauthorised imports are refused."""
from __future__ import annotations

import hashlib
import json
import re
import secrets
import shutil
import uuid
import zipfile
from collections import Counter
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, inspect as sa_inspect, select

from app.auth import OidcIdentity, get_identity
from app.bundle import core, registry
from app.db import SessionLocal, engine as db_engine
from app.main import app
from app.models.user import User
from app.models.workspace import Workspace

DEMOS = Path(__file__).resolve().parents[1] / "demo_workspaces"
client = TestClient(app)


# --------------------------------------------------------------------------- helpers

def _drop(*workspaces: str) -> None:
    from app.ledger.audit import allow_purge
    db = SessionLocal()
    for ws in workspaces:
        w = db.get(Workspace, ws)
        if w is not None:
            allow_purge(db)
            db.delete(w)
            db.commit()
    db.close()


def _user(admin: bool) -> User:
    t = secrets.token_hex(4)
    db = SessionLocal()
    u = User(id=str(uuid.uuid4()), email=f"bundle-{t}@argus.test", name=f"Bundle {t}", is_admin=admin)
    db.add(u)
    db.commit()
    db.refresh(u)
    db.expunge(u)
    db.close()
    return u


@pytest.fixture()
def admin():
    u = _user(True)
    app.dependency_overrides[get_identity] = lambda: OidcIdentity(user=u)
    yield u
    app.dependency_overrides.pop(get_identity, None)


def _copy(name: str, tmp: Path) -> Path:
    dest = tmp / name
    shutil.copytree(DEMOS / name, dest)
    return dest


def _reseal(root: Path) -> None:
    """After a test edits a bundle's records: the manifest's checksums made to match, so only the edit is wrong."""
    m = json.loads((root / "manifest.json").read_text())
    for meta in m["families"].values():
        p = root / meta["file"]
        if p.exists():
            data = p.read_bytes()
            meta["sha256"] = hashlib.sha256(data).hexdigest()
            meta["rows"] = sum(1 for line in data.splitlines() if line.strip())
    m["files"] = core.inventory(root)
    (root / "manifest.json").write_text(json.dumps(m, indent=1))


def _rows(root: Path, family: str) -> list[dict]:
    p = root / "records" / f"{family}.jsonl"
    return [json.loads(x) for x in p.read_text().splitlines() if x.strip()] if p.exists() else []


def _write(root: Path, family: str, rows: list[dict]) -> None:
    (root / "records" / f"{family}.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows))


def _apply(root: Path, ws: str, tmp: Path, dry_run: bool = False, actor: str | None = None) -> dict:
    db = SessionLocal()
    try:
        rep = core.apply(db, core.read(root), workspace_id=ws, name=f"Test {ws}", actor=actor, dry_run=dry_run,
                         files_root=tmp / "files")
        if not dry_run and rep.view()["ok"]:
            db.commit()
        return rep.view()
    finally:
        db.close()


def _shape(db, ws: str) -> dict:
    """What a workspace holds, independent of identifiers: counts, file hashes, geometry, plans and placements."""
    from app.models.asset import Asset, Relation
    from app.models.attachment import Attachment
    from app.models.beam_model import BeamAssetBinding, BeamModelValue
    from app.models.indoor import FloorPlan, IndoorPlacement, PlaceLevel
    from app.models.issue import Issue
    from app.models.package import WorkspacePackage
    from app.models.spatial import SpatialFeature
    from app.models.document import Document

    def files(paths):
        out = []
        for p in paths:
            out.append(hashlib.sha256(Path(p).read_bytes()).hexdigest() if p and Path(p).is_file() else None)
        return sorted(out, key=str)

    assets = {a.uid: a for a in db.scalars(select(Asset).where(Asset.workspace_id == ws))}
    key = {u: a.key.rsplit("-", 1)[0] if a.key.endswith(f"-{ws}") else a.key for u, a in assets.items()}
    plans = list(db.scalars(select(FloorPlan).where(FloorPlan.workspace_id == ws)))
    placements = db.scalars(select(IndoorPlacement).where(IndoorPlacement.workspace_id == ws))
    return {
        "packages": sorted((p.package_id, p.version, p.checksum) for p in
                           db.scalars(select(WorkspacePackage).where(WorkspacePackage.workspace_id == ws))),
        "assets": Counter(a.type for a in assets.values()),
        "names": sorted(a.name for a in assets.values()),
        "relations": sorted((assets[r.from_asset_uid].name, r.relation_type, assets[r.to_asset_uid].name)
                            for r in db.scalars(select(Relation).where(Relation.workspace_id == ws))),
        "tickets": sorted(i.title for i in db.scalars(select(Issue).where(Issue.workspace_id == ws))),
        "documents": sorted(d.title for d in db.scalars(select(Document).where(Document.workspace_id == ws))),
        "attachments": files(a.storage_path for a in db.scalars(select(Attachment).where(Attachment.workspace_id == ws))),
        "geometry": sorted((assets[f.subject_uid].name, f.role, json.dumps(f.geometry, sort_keys=True))
                           for f in db.scalars(select(SpatialFeature).where(SpatialFeature.workspace_id == ws,
                                                                            SpatialFeature.state == "confirmed"))),
        "levels": sorted((assets[lv.place_uid].name, lv.name, lv.ordinal) for lv in
                         db.scalars(select(PlaceLevel).where(PlaceLevel.workspace_id == ws))),
        "plans": sorted((p.name, json.dumps(p.control_points, sort_keys=True)) for p in plans),
        "plan_files": files(p.storage_path for p in plans),
        # A record may have an earlier placement (in a room, no point) beside the one on a plan: both are kept.
        "placements": sorted(((assets[p.asset_uid].name, assets[p.place_uid].name if p.place_uid else None,
                               p.plan_x, p.plan_y) for p in placements),
                             key=lambda r: tuple("" if v is None else repr(v) for v in r)),
        "beam_values": sorted((v.s, v.x, v.y) for v in db.scalars(select(BeamModelValue).where(BeamModelValue.workspace_id == ws))),
        "bindings": sorted((b.component_id, assets[b.asset_uid].name, b.status) for b in
                           db.scalars(select(BeamAssetBinding).where(BeamAssetBinding.workspace_id == ws))),
    }


# --------------------------------------------------------------------------- the registry

def test_every_table_is_carried_rebuilt_or_said_not_to_be():
    tables = set(sa_inspect(db_engine).get_table_names())
    carried = {f.model.__tablename__ for f in registry.build()}
    told = set(registry.REBUILT) | set(registry.NOT_CARRIED)
    assert not (tables - carried - told), f"tables the bundle says nothing about: {sorted(tables - carried - told)}"


def test_no_secret_column_is_written():
    for f in registry.build():
        for c in f.model.__table__.columns:
            if re.search(r"secret|password|api_key|(^|_)token(_hash)?$", c.name):
                assert c.name in f.drop, f"{f.name}.{c.name} would be exported"


# --------------------------------------------------------------------------- the demos

@pytest.mark.parametrize("name", ["it-services", "medium-linac"])
def test_a_demo_directory_is_a_valid_bundle(name):
    b = core.read(DEMOS / name)
    assert core.verify(b) == []
    assert all(p["status"] == "ok" for p in core.check_packages(b)), core.check_packages(b)
    m = b.manifest
    assert m["demo"]["synthetic"] is True and m["demo"]["steps"] and "fictional" in m["demo"]["notice"]
    assert m["missing_files"] == []
    people = b.rows("people")
    assert people and all(p["email"].endswith(".example") for p in people)
    text = "".join(p.read_text(errors="ignore") for p in (DEMOS / name / "records").glob("*.jsonl"))
    for word in ("password", "BEGIN PRIVATE KEY", "api_key\": \""):
        assert word not in text


@pytest.mark.parametrize("name", ["it-services", "medium-linac"])
def test_a_demo_round_trips(name, tmp_path):
    """Installed from its directory, exported, imported again elsewhere: the same packages, records, files,
    geometry, plans, placements and beam layout."""
    t = secrets.token_hex(3)
    first, second = f"rt1-{t}", f"rt2-{t}"
    try:
        view = _apply(DEMOS / name, first, tmp_path)
        assert view["ok"], view["blockers"]
        assert view["files"]["stored"] > 0 and view["not_reproduced"] == core.read(DEMOS / name).manifest["not_reproduced"]
        db = SessionLocal()
        out = tmp_path / "export"
        m = core.export(db, first, out, actor="test")
        a = _shape(db, first)
        db.close()
        assert core.verify(core.read(out)) == []
        assert m["missing_files"] == []
        source = core.read(DEMOS / name).manifest
        # The demo's replayed provenance (manifest demo.provenance) can add the edges a record's first ledger facts
        # imply (`instance of` from its product model): exported, they are rows like any other.
        from app.models.asset import Relation
        db = SessionLocal()
        projected = db.scalar(select(func.count()).select_from(Relation).where(
            Relation.workspace_id == first, Relation.derivation == "ledger"))
        db.close()
        projected -= sum(1 for line in (DEMOS / name / "records" / "relations.jsonl").read_text().splitlines()
                         if line.strip() and json.loads(line).get("derivation") == "ledger")
        for fam, meta in source["families"].items():
            if fam not in ("people", "icons", "types", "workspace_packages", "ticket_workflows", "roles", "global_values",
                           "memberships"):
                extra = projected if fam == "relations" else 0
                assert m["families"].get(fam, {}).get("rows", 0) == meta["rows"] + extra, fam
        zip_path = core.zip_dir(out, tmp_path / "rt.zip")
        unpacked = core.unpack(zip_path, tmp_path / "unpacked")
        view = _apply(unpacked, second, tmp_path)
        assert view["ok"], view["blockers"]
        db = SessionLocal()
        b = _shape(db, second)
        db.close()
        for k in a:
            assert a[k] == b[k], k
        assert a["plans"] and a["placements"] and a["geometry"]
        if name == "medium-linac":
            rows = core.read(DEMOS / name).manifest["families"]
            assert len(a["beam_values"]) == rows["beam_model_values"]["rows"] > 0
            # One binding per component; a component has a value in each dataset of its path (design, test beam).
            assert len(a["bindings"]) == rows["beam_asset_bindings"]["rows"] == len({s for s, _x, _y in a["beam_values"]})
    finally:
        _drop(first, second)


def test_maps_plans_and_the_tour_render_after_import(admin, tmp_path):
    """End to end through the API: the demo applied by an administrator, then its map features, floor plans,
    plan images, beam path and tour served as the web and phone read them."""
    ws = f"e2e-{secrets.token_hex(3)}"
    try:
        r = client.post("/v1/admin/bundles/demos/medium-linac/preview", json={"workspace_id": ws, "name": "E2E linac"})
        assert r.status_code == 200 and r.json()["ok"], r.text
        assert SessionLocal().get(Workspace, ws) is None            # a preview writes nothing
        r = client.post("/v1/admin/bundles/demos/medium-linac/apply", json={"workspace_id": ws, "name": "E2E linac"})
        assert r.status_code == 200 and r.json()["ok"], r.text
        h = {"X-Workspace-Id": ws}
        db = SessionLocal()
        from app.models.asset import Asset
        site = db.scalar(select(Asset).where(Asset.workspace_id == ws, Asset.name == "Valmora Linac Laboratory site"))
        db.close()
        bbox = "11.94,44.61,11.97,44.64"
        feats = client.get(f"/v1/map/features?bbox={bbox}", headers=h)
        assert feats.status_code == 200, feats.text
        kinds = Counter(f["geometry"]["type"] for f in feats.json()["features"])
        assert kinds["Polygon"] >= 10 and kinds["LineString"] >= 3 and kinds["Point"] >= 1, kinds
        plans = client.get(f"/v1/map/plans?bbox={bbox}", headers=h)
        assert plans.status_code == 200 and len(plans.json()) == 4, plans.text
        for p in plans.json():
            uid = p.get("uid") or p["plan"]["uid"]
            one = client.get(f"/v1/plans/{uid}", headers=h)
            assert one.status_code == 200
            img = client.get(f"/v1/plans/{uid}/image", headers=h)
            assert img.status_code == 200 and img.content.startswith(b"<svg"), uid
        bunker = client.get(f"/v1/plans/{plans.json()[0].get('uid') or plans.json()[0]['plan']['uid']}", headers=h)
        assert bunker.status_code == 200
        assert any(len(client.get(f"/v1/plans/{p.get('uid') or p['plan']['uid']}", headers=h).json()["placed"]) > 40
                   for p in plans.json())
        paths = client.get("/v1/beam-paths", headers=h)
        assert paths.status_code == 200 and len(paths.json()) == 2, paths.text
        main = next(p for p in paths.json() if "main dump" in p["name"])
        graph = client.get(f"/v1/beam-paths/{main['uid']}/graph", headers=h)
        assert graph.status_code == 200
        nodes = graph.json()["nodes"]
        model = core.read(DEMOS / "medium-linac").rows("beam_model_documents")[0]["document"]
        placed = next(p for p in model["paths"] if p["id"] == "linac-line")["placements"]
        assert len(nodes) == len(placed) and [n["s"] for n in nodes] == sorted(n["s"] for n in nodes)
        types = client.get("/v1/schemas", headers=h)
        assert types.status_code == 200, types.text           # the sidebar's type tree
        assert "Beamline Component" in {t["name"] for t in types.json()}
        tour = client.get(f"/v1/workspaces/{ws}/tour", headers=h).json()["tour"]
        assert tour["synthetic"] and tour["steps"][0]["link"] == "/map"
        assert site is not None
        for step in tour["steps"]:
            link = step["link"]
            if link.startswith("/assets/"):
                assert client.get(f"/v1/assets/{link.split('/')[2]}", headers=h).status_code == 200, link
            if link.startswith("/tickets/"):
                assert client.get(f"/v1/issues/{link.split('/')[2]}", headers=h).status_code == 200, link
            if link.startswith("/documents/"):
                assert client.get(f"/v1/documents/{link.split('/')[2]}", headers=h).status_code == 200, link
    finally:
        _drop(ws)


def test_the_it_demo_lists_its_types_and_records_after_import(admin):
    ws = f"e2e-it-{secrets.token_hex(3)}"
    try:
        r = client.post("/v1/admin/bundles/demos/it-services/apply", json={"workspace_id": ws, "name": "E2E IT"})
        assert r.status_code == 200 and r.json()["ok"], r.text
        h = {"X-Workspace-Id": ws}
        types = client.get("/v1/schemas", headers=h)
        assert types.status_code == 200, types.text
        assert "IT Service" in {t["name"] for t in types.json()}
        for path in ("/v1/assets", "/v1/issues", "/v1/documents",
                     "/v1/activities?from=2026-01-01T00:00:00Z&to=2027-01-01T00:00:00Z"):
            assert client.get(path, headers=h).status_code == 200, path
    finally:
        _drop(ws)


@pytest.mark.parametrize("name", ["it-services", "medium-linac"])
def test_a_demo_type_holds_its_attributes_as_a_list(name):
    for t in core.read(DEMOS / name).rows("types"):
        assert isinstance(t["attributes"], list), t["name"]


def test_a_type_with_malformed_attributes_blocks(tmp_path):
    root = _copy("it-services", tmp_path)
    types = _rows(root, "types")
    types[0]["attributes"] = {}
    _write(root, "types", types)
    _reseal(root)
    assert any("not a list" in b["detail"] for b in _blocked(root, tmp_path))


# --------------------------------------------------------------------------- refused imports

def _blocked(root: Path, tmp: Path) -> list[dict]:
    ws = f"bad-{secrets.token_hex(3)}"
    try:
        view = _apply(root, ws, tmp)
        assert not view["ok"]
        assert SessionLocal().get(Workspace, ws) is None
        return view["blockers"]
    finally:
        _drop(ws)


def test_a_missing_file_blocks(tmp_path):
    root = _copy("it-services", tmp_path)
    victim = next(p for p in (root / "files").rglob("*") if p.is_file())
    victim.unlink()
    assert any(b["kind"] == "missing_file" for b in _blocked(root, tmp_path))


def test_a_file_missing_from_bundle_and_inventory_blocks(tmp_path):
    root = _copy("it-services", tmp_path)
    plans = _rows(root, "floor_plans")
    digest = plans[0]["storage_path"]["$file"]
    for p in (root / "files").rglob(digest):
        p.unlink()
    _reseal(root)
    assert any("not in the bundle" in b["detail"] for b in _blocked(root, tmp_path))


def test_a_changed_file_blocks(tmp_path):
    root = _copy("it-services", tmp_path)
    victim = next(p for p in (root / "files").rglob("*") if p.is_file())
    victim.write_bytes(victim.read_bytes() + b"x")
    assert any(b["kind"] in ("size", "checksum") for b in _blocked(root, tmp_path))


def test_a_broken_reference_blocks(tmp_path):
    root = _copy("it-services", tmp_path)
    rels = _rows(root, "relations")
    rels[0]["to_asset_uid"] = "no-such-asset"
    _write(root, "relations", rels)
    _reseal(root)
    assert _blocked(root, tmp_path)


def test_an_incompatible_package_blocks(tmp_path):
    root = _copy("it-services", tmp_path)
    m = json.loads((root / "manifest.json").read_text())
    m["packages"][0]["version"] = "99.0.0"
    (root / "manifest.json").write_text(json.dumps(m))
    assert any(b["kind"] == "package" for b in _blocked(root, tmp_path))
    m["packages"][0] = {**m["packages"][0], "id": "no-such-package", "version": "1.0.0"}
    (root / "manifest.json").write_text(json.dumps(m))
    assert any(b["kind"] == "package" for b in _blocked(root, tmp_path))


def test_a_newer_format_blocks(tmp_path):
    root = _copy("it-services", tmp_path)
    m = json.loads((root / "manifest.json").read_text())
    m["format_version"] = core.FORMAT_VERSION + 1
    (root / "manifest.json").write_text(json.dumps(m))
    with pytest.raises(core.BundleError):
        core.read(root)


@pytest.mark.parametrize("geometry", [
    {"type": "Polygon", "coordinates": [[[12.0, 43.0], [12.1, 43.0]]]},          # not a closed ring
    {"type": "Polygon", "coordinates": [[[200.0, 43.0], [12.1, 43.0], [12.1, 43.1], [200.0, 43.0]]]},
    {"type": "Point", "coordinates": [12.0]},
    "not geometry",
])
def test_malformed_geometry_blocks(geometry, tmp_path):
    root = _copy("it-services", tmp_path)
    feats = _rows(root, "spatial_features")
    target = next(f for f in feats if f["role"] == ("position" if isinstance(geometry, dict) and geometry["type"] == "Point"
                                                     else "outline"))
    target["geometry"] = geometry
    _write(root, "spatial_features", feats)
    _reseal(root)
    assert _blocked(root, tmp_path)


def _zip(tmp: Path, members: dict[str, bytes], link: str | None = None) -> Path:
    path = tmp / f"z-{secrets.token_hex(3)}.zip"
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as z:
        for name, data in members.items():
            z.writestr(name, data)
        if link:
            info = zipfile.ZipInfo(link)
            info.external_attr = (0o120777 << 16)
            z.writestr(info, "/etc/passwd")
    return path


@pytest.mark.parametrize("name", ["../evil.json", "/abs/evil.json", "records/../../evil.json", "C:/evil.json",
                                  "records\\..\\..\\evil.json"])
def test_unsafe_archive_paths_are_refused(name, tmp_path):
    with pytest.raises(core.BundleError):
        core.unpack(_zip(tmp_path, {"manifest.json": b"{}", name: b"x"}), tmp_path / "out")
    assert not (tmp_path / "evil.json").exists()


def test_links_and_bombs_are_refused(tmp_path):
    with pytest.raises(core.BundleError):
        core.unpack(_zip(tmp_path, {"manifest.json": b"{}"}, link="records/link"), tmp_path / "out1")
    with pytest.raises(core.BundleError):
        core.unpack(_zip(tmp_path, {"manifest.json": b"{}", "records/big.jsonl": b"0" * (60 * 1024 * 1024)}),
                    tmp_path / "out2")
    with pytest.raises(core.BundleError):
        core.unpack(_write_text(tmp_path / "not.zip", "plain"), tmp_path / "out3")


def _write_text(p: Path, text: str) -> Path:
    p.write_text(text)
    return p


# --------------------------------------------------------------------------- who may

def test_people_who_are_not_administrators_are_refused(tmp_path):
    u = _user(False)
    app.dependency_overrides[get_identity] = lambda: OidcIdentity(user=u)
    try:
        assert client.get("/v1/admin/bundles").status_code == 403
        assert client.post("/v1/admin/bundles/exports", json={"workspace_id": "x"}).status_code == 403
        assert client.post("/v1/admin/bundles/demos/it-services/apply",
                           json={"workspace_id": "nope-ws", "name": "n"}).status_code == 403
        assert client.post("/v1/admin/bundles/demos/it-services/preview",
                           json={"workspace_id": "nope-ws", "name": "n"}).status_code == 403
        z = core.zip_dir(DEMOS / "it-services", tmp_path / "d.zip")
        assert client.post("/v1/admin/bundles/imports", files={"file": ("d.zip", z.read_bytes(), "application/zip")}).status_code == 403
        assert client.get(f"/v1/admin/bundles/exports/{uuid.uuid4()}/download").status_code == 403
    finally:
        app.dependency_overrides.pop(get_identity, None)
    app.dependency_overrides.pop(get_identity, None)
    assert client.get("/v1/admin/bundles").status_code in (401, 403)


def test_export_upload_and_apply_through_the_api_are_audited(admin, tmp_path):
    from app.models.portability import PortabilityEvent
    t = secrets.token_hex(3)
    src, dst = f"api1-{t}", f"api2-{t}"
    try:
        r = client.post("/v1/admin/bundles/demos/it-services/apply", json={"workspace_id": src, "name": "API source"})
        assert r.status_code == 200, r.text
        r = client.post("/v1/admin/bundles/exports", json={"workspace_id": src})
        assert r.status_code == 201, r.text
        bid = r.json()["id"]
        z = client.get(f"/v1/admin/bundles/exports/{bid}/download")
        assert z.status_code == 200 and z.headers["content-type"] == "application/zip"
        up = client.post("/v1/admin/bundles/imports", files={"file": ("ws.zip", z.content, "application/zip")})
        assert up.status_code == 201 and up.json()["problems"] == [], up.text
        iid = up.json()["id"]
        pv = client.post(f"/v1/admin/bundles/imports/{iid}/preview", json={"workspace_id": dst, "name": "API copy"})
        assert pv.status_code == 200 and pv.json()["ok"], pv.text
        ap = client.post(f"/v1/admin/bundles/imports/{iid}/apply", json={"workspace_id": dst, "name": "API copy"})
        assert ap.status_code == 200 and ap.json()["ok"], ap.text
        # The administrator owns the new workspace; nobody else got access without asking for it.
        from app.models.membership import Membership
        db = SessionLocal()
        members = {m.user_id for m in db.scalars(select(Membership).where(Membership.workspace_id == dst))}
        assert members == {admin.id}
        events = list(db.scalars(select(PortabilityEvent).where(PortabilityEvent.actor == admin.email)))
        kinds = {(e.subject_kind, e.kind, (e.detail or {}).get("outcome")) for e in events}
        db.close()
        assert ("bundle-export", "export", "exported") in kinds
        assert ("bundle-export", "download", None) in kinds
        assert ("bundle-import", "upload", "checked") in kinds
        assert ("bundle-import", "preview", "previewed") in kinds
        assert ("bundle-import", "apply", "imported") in kinds
        assert all("format_version" in (e.detail or {}) for e in events if e.kind in ("apply", "preview", "export"))
        client.delete(f"/v1/admin/bundles/exports/{bid}")
        client.delete(f"/v1/admin/bundles/imports/{iid}")
    finally:
        _drop(src, dst)


def test_a_bad_upload_is_refused_and_audited(admin, tmp_path):
    from app.models.portability import PortabilityEvent
    bad = _zip(tmp_path, {"manifest.json": b"{}", "../x": b"y"})
    r = client.post("/v1/admin/bundles/imports", files={"file": ("bad.zip", bad.read_bytes(), "application/zip")})
    assert r.status_code == 422
    db = SessionLocal()
    e = db.scalar(select(PortabilityEvent).where(PortabilityEvent.actor == admin.email, PortabilityEvent.kind == "upload"))
    db.close()
    assert e is not None and e.detail["outcome"] == "refused"


# --------------------------------------------------------------------------- again

def test_importing_again_is_refused_into_the_same_workspace_and_renames_into_another(tmp_path):
    t = secrets.token_hex(3)
    a, b = f"rep1-{t}", f"rep2-{t}"
    try:
        first = _apply(DEMOS / "it-services", a, tmp_path)
        assert first["ok"]
        again = _apply(DEMOS / "it-services", a, tmp_path)
        assert not again["ok"] and again["blockers"][0]["kind"] == "workspace_exists"
        other = _apply(DEMOS / "it-services", b, tmp_path)
        assert other["ok"] and other["renamed_count"] > 0
        db = SessionLocal()
        sa, sb = _shape(db, a), _shape(db, b)
        db.close()
        for k in ("assets", "names", "relations", "tickets", "geometry", "plans", "placements"):
            assert sa[k] == sb[k], k
        # The two copies share no record.
        from app.models.asset import Asset
        db = SessionLocal()
        ua = set(db.scalars(select(Asset.uid).where(Asset.workspace_id == a)))
        ub = set(db.scalars(select(Asset.uid).where(Asset.workspace_id == b)))
        db.close()
        assert ua and ub and not (ua & ub)
    finally:
        _drop(a, b)


def test_document_links_and_the_tour_follow_renamed_records(tmp_path):
    t = secrets.token_hex(3)
    a, b = f"lnk1-{t}", f"lnk2-{t}"
    try:
        assert _apply(DEMOS / "it-services", a, tmp_path)["ok"]
        assert _apply(DEMOS / "it-services", b, tmp_path)["ok"]
        from app.models.app_setting import AppSetting
        from app.models.asset import Asset
        from app.models.document import Document, DocumentRevision
        db = SessionLocal()
        uids = set(db.scalars(select(Asset.uid).where(Asset.workspace_id == b)))
        tour = db.get(AppSetting, f"demo.tour.{b}").value
        for step in tour["steps"]:
            if step["link"].startswith("/assets/"):
                assert step["link"].split("/")[2] in uids, step
        arch = db.scalar(select(Document).where(Document.workspace_id == b, Document.title == "Campus network architecture"))
        body = db.get(DocumentRevision, arch.current_revision_uid).body_markdown
        db.close()
        linked = re.findall(r"\(/assets/([^)]+)\)", body)
        assert linked and all(x in uids for x in linked)
    finally:
        _drop(a, b)


def test_in_the_it_demo_a_failed_host_stops_the_services_on_it_and_only_degrades_a_redundant_one(tmp_path):
    from app.services.root_cause import impact_of
    ws = f"it-impact-{secrets.token_hex(3)}"
    try:
        assert _apply(DEMOS / "it-services", ws, tmp_path)["ok"]
        db = SessionLocal()
        try:
            out = impact_of(db, ws, "NF-HV-01")
            losses = {a["name"]: set(a["losses"]) for a in out["affected"]}
            # Mail runs only on MAIL-01, on this host; the service desk needs mail.
            assert "function" in losses["Mail server MAIL-01"]
            assert "function" in losses["Email"] and "function" in losses["Service Desk"]
            # Hosting runs on four hosts: one of them gone degrades it, and that goes no further.
            assert losses["Virtual Hosting"] == {"degradation"}
            assert "function" not in losses.get("File Storage", set())
            assert not out["unclassified_relations"], out["unclassified_relations"]
        finally:
            db.close()
    finally:
        _drop(ws)


def test_in_the_it_demo_each_unit_is_in_its_rack_each_rack_in_its_room_each_room_in_its_building(tmp_path):
    from app.models.asset import Asset, Relation
    ws = f"it-where-{secrets.token_hex(3)}"
    try:
        assert _apply(DEMOS / "it-services", ws, tmp_path)["ok"]
        db = SessionLocal()
        try:
            names = {a.uid: a.name for a in db.scalars(select(Asset).where(Asset.workspace_id == ws))}
            inside = {(names[r.from_asset_uid], names[r.to_asset_uid]) for r in db.scalars(
                select(Relation).where(Relation.workspace_id == ws, Relation.relation_type == "located in"))}
            assert ("Core switch 01", "Rack R-MDF1") in inside
            assert ("Rack R-MDF1", "Network Room (MDF)") in inside
            assert ("Network Room (MDF)", "Hub Building") in inside
            assert ("Reading Hall", "Library") in inside
        finally:
            db.close()
    finally:
        _drop(ws)


def test_in_the_it_demo_the_causes_of_a_fault_come_from_the_graph(tmp_path):
    """The three troubleshooting cases of the IT demo: four units silent behind one serial converter, one access point
    dark on a switch whose other ports work, and what an attack on the VPN would take down."""
    from app.services.root_cause import impact_of, root_causes
    ws = f"it-rca-{secrets.token_hex(3)}"
    try:
        assert _apply(DEMOS / "it-services", ws, tmp_path)["ok"]
        db = SessionLocal()
        try:
            out = root_causes(db, ws, ["NF-CRAC-01", "NF-CRAC-02", "NF-UPS-01", "NF-UPS-02"],
                              healthy=["NF-VM-MONITOR"], symptom_kind={k: "control" for k in
                                                                       ("NF-CRAC-01", "NF-CRAC-02", "NF-UPS-01",
                                                                        "NF-UPS-02")})
            best = {c["name"] for c in out["candidates"] if c["coverage"] == 1}
            # What all four share: the converter, the process, the VM and the switch port on the way.
            assert {"Serial converter SC-DH1", "Facility agent (process on BMS-01)"} <= best, best
            assert not any(n.startswith("Serial converter SC-DH1 · serial port") for n in best)
            converter = next(c for c in out["candidates"] if c["name"] == "Serial converter SC-DH1")
            assert converter["history"]["tickets"] >= 1, "the June outage is evidence"

            port = root_causes(db, ws, ["NF-AP-LIB-03"], healthy=["NF-AP-LIB-01", "NF-AP-LIB-02", "NF-AP-LIB-04"])
            names = [c["name"] for c in port["candidates"]]
            assert "Library access switch · port ge1/3" in names
            assert "Library access switch" not in names[:3], "its other access points work"

            vpn = {a["name"] for a in impact_of(db, ws, "NF-VM-VPN")["affected"]}
            assert "Remote Access VPN" in vpn
        finally:
            db.close()
    finally:
        _drop(ws)


def test_in_the_it_demo_ask_finds_the_history_from_the_words_of_a_report(tmp_path):
    """What an assistant does with "no Wi-Fi in the south-west corner of the reading room": the words of a report are not the
    words of the ticket, the key it read is not the uid, and the history it needs is linked to the object."""
    from app.services.mcp_tools import get_object, get_ticket, graph_neighbours, search_documents, search_tickets
    ws = f"it-ask-{secrets.token_hex(3)}"
    try:
        assert _apply(DEMOS / "it-services", ws, tmp_path)["ok"]
        db = SessionLocal()
        try:
            found = search_tickets(db, ws, "Wi-Fi reading room south-west corner no connection")
            assert found["tickets"][0]["title"] == "Reading hall, south-west corner: no Wi-Fi", found["tickets"][:3]
            assert not {t["state"] for t in search_tickets(db, ws, "Wi-Fi", state="open")["tickets"]} & {
                "resolved", "closed"}
            assert search_tickets(db, ws, "Wi-Fi", state="open")["total"] >= 1
            assert search_tickets(db, ws, "zebra giraffe unicorn")["total"] == 0
            library = {t["title"] for t in search_tickets(db, ws, "library wifi")["tickets"]}
            assert "Library Wi-Fi drops in the reading hall" in library, library           # wifi finds Wi-Fi
            open_changes = {t["title"] for t in search_tickets(db, ws, "core switch firmware", state="open")["tickets"]}
            assert "Core switch firmware upgrade 10.4 → 10.6" in open_changes, "a change assessed is open"
            high = search_tickets(db, ws, state="open", priority="high")["tickets"]
            assert high and all(t["priority"] == "high" for t in high), high
            wifi = next(t for t in high if t["title"] == "Reading hall, south-west corner: no Wi-Fi")
            assert wifi["on"] == "NF-AP-LIB-03" and wifi["on_name"], "the equipment comes with the list"
            done = {t["title"] for t in search_tickets(db, ws, "core switch firmware", state="done")["tickets"]}
            assert "Core switch firmware upgrade 10.4 → 10.6" not in done
            report = get_ticket(db, ws, found["tickets"][0]["key"])
            assert any("LIB-03" in c["body"] for c in report["comments"]), "the diagnosis is in the comments"

            converter = get_object(db, ws, "NF-SC-DH1")
            assert any("power-room" in t["title"] for t in converter["tickets"]), "the June outage"
            assert {d["code"] for d in converter["documents"]} >= {"NF-RB-004"}, converter["documents"]

            switch = graph_neighbours(db, ws, "asset", "NF-SW-ACC-LIB")
            assert len(switch["nodes"]) > 1, "a key works as well as a uid"

            runbook = search_documents(db, ws, "replace failed switch port")
            assert runbook["documents"] and runbook["documents"][0]["code"] == "NF-RB-005", runbook["documents"][:3]
        finally:
            db.close()
    finally:
        _drop(ws)


def test_in_the_it_demo_a_device_without_a_point_is_shown_where_its_rack_is(tmp_path):
    """SC-DH1 has no point of its own on a plan: it is in rack R-A01, which has one. The record's page and Ask
    show it there, and say it is the rack's point; a spare is found in R-SP01 on the Annex plan the same way."""
    from app.services import indoor
    from app.services.mcp_tools import where_is
    ws = f"it-plan-{secrets.token_hex(3)}"
    try:
        assert _apply(DEMOS / "it-services", ws, tmp_path)["ok"]
        db = SessionLocal()
        try:
            spot = indoor.spot(db, "nf-sc-dh1")
            assert spot and spot["via"]["uid"] == "nf-rack-a01", spot
            assert spot["plan"]["name"] == "Hub Building — ground floor" and (spot["x"], spot["y"]) == (60.0, 100.0)
            own = indoor.spot(db, "nf-rack-a01")
            assert own["via"] is None and own["path"] == []

            spare = indoor.spot(db, "nf-sw-spare-cx48")
            assert spare and spare["via"]["uid"] == "nf-rack-sp01" and spare["plan"]["name"].startswith("Annex"), spare

            where = where_is(db, ws, "NF-SC-DH1")
            assert [c["uid"] for c in where["in"]][:2] == ["nf-rack-a01", "nf-room-datahall"], where["in"]
            assert where["show_on_plan"] == "/floor-plan?show=nf-sc-dh1"
            ups = where_is(db, ws, "NF-SC-DH1", relative_to="NF-UPS-01, NF-UPS-02")
            assert ups["show_on_plan"] == "/floor-plan?show=nf-sc-dh1,nf-ups-01,nf-ups-02"
            ups1 = ups["relative_to"][0]
            # R-A01 is at (60, 100) on the Hub ground floor, UPS-01 at (540, 250): 1 m = 10 px, north up.
            assert ups1["from_it"].startswith("NF-UPS-01 is 50.") and ups1["from_it"].endswith("east of NF-SC-DH1"), ups1
            shown = indoor.show(db, ["nf-sc-dh1", "nf-ups-01", "nf-ap-lib-03"])
            assert [r["spot"]["plan"]["name"] for r in shown["records"]][:2] == ["Hub Building — ground floor"] * 2
            assert shown["records"][2].get("from_first") is None and len(shown["plans"]) == 2
            assert "R-A01" in where["floor_plan"]["shown_at"] or "RACK-A01" in where["floor_plan"]["shown_at"].upper()

            assert indoor.spot(db, "nf-rack-a01", may=lambda a: False) is not None, "its own point needs no place"
            assert indoor.spot(db, "nf-sc-dh1", may=lambda a: False) is None, "a place it may not see is not shown"
        finally:
            db.close()
    finally:
        _drop(ws)


def test_in_the_it_demo_where_is_shows_the_plan_with_the_records_marked(tmp_path):
    """Over MCP, where_is carries a page with the plan the records are on, its picture inside it (the chat's frame
    cannot sign in to fetch it), the first record in red at its rack's point, and the distance in words."""
    import base64
    import re

    from app.services import plan_card
    from app.services.mcp_tools import _asset_visible, where_is
    ws = f"it-card-{secrets.token_hex(3)}"
    try:
        assert _apply(DEMOS / "it-services", ws, tmp_path)["ok"]
        db = SessionLocal()
        try:
            result = where_is(db, ws, "NF-SC-DH1", relative_to="NF-UPS-01")
            may = lambda a: _asset_visible(db, a, ws)  # noqa: E731
            part = plan_card.for_where_is(db, ws, result, may, web_base="https://hub.example")
            assert part and part["resource"]["uri"].startswith("ui://argus-hub/floor-plan/"), part
            page = part["resource"]["text"]
            assert "Hub Building — ground floor" in page
            image = re.search(r'src="data:(image/[a-z+]+);base64,([A-Za-z0-9+/=]+)"', page)
            assert image and len(base64.b64decode(image.group(2))) > 100, "the picture is inside the page"
            first = re.search(r'class="m first[^"]*" style="left:([\d.]+)%;top:([\d.]+)%"', page)
            assert first, page[:500]
            assert "NF-UPS-01 is 50." in page and "shown at the point of" in page
            assert 'href="https://hub.example/floor-plan?show=nf-sc-dh1,nf-ups-01&amp;ws=' in page
            assert plan_card.for_where_is(db, ws, where_is(db, ws, "no-such-thing"), may) is None
            assert plan_card.for_where_is(db, ws, result, lambda a: False) is None, "nothing it may not see"
        finally:
            db.close()
    finally:
        _drop(ws)


def test_in_the_linac_demo_the_failure_model_answers_the_three_troubleshooting_stories(tmp_path):
    """The accelerator demo's stories: three quadrupole supplies silent behind one Moxa port while three others on
    the same IOC work; frozen gauges while the ion pumps (powered by the same rack) are fine; a modulator trip and
    what it takes down. Every relation verb of the bundle is one the failure model knows."""
    from app.services import causal_model
    from app.services.indoor import spot
    from app.services.mcp_tools import get_object, get_ticket, where_is
    from app.services.root_cause import impact_of, root_causes
    verbs = {json.loads(x)["relation_type"] for x in (DEMOS / "medium-linac" / "records" / "relations.jsonl")
             .read_text().splitlines() if x.strip()}
    assert not [v for v in verbs if causal_model.classify(v) is None], "every verb has a meaning"
    ws = f"linac-rca-{secrets.token_hex(3)}"
    try:
        assert _apply(DEMOS / "medium-linac", ws, tmp_path)["ok"]
        db = SessionLocal()
        try:
            quads = ["VL-PS-Q1", "VL-PS-Q2", "VL-PS-Q3"]
            out = root_causes(db, ws, quads, healthy=["VL-PS-Q4", "VL-PS-Q5", "VL-PS-Q6"],
                              symptom_kind={k: "control" for k in quads})
            assert "serial port 3" in out["candidates"][0]["name"], [c["name"] for c in out["candidates"][:5]]
            ioc = next(c for c in out["candidates"] if c["name"] == "IOC magnets-ps")
            assert set(ioc["contradicted_by"]) == {"VL-PS-Q4", "VL-PS-Q5", "VL-PS-Q6"}, "Q4–Q6 on the same IOC work"

            gauges = ["VL-VG-1", "VL-VG-2", "VL-VG-3"]
            vac = root_causes(db, ws, gauges, healthy=[f"VL-IP-{i}" for i in range(1, 6)],
                              symptom_kind={k: "control" for k in gauges})
            names = [c["name"] for c in vac["candidates"] if c["coverage"] == 1]
            assert names and names[0].startswith("Gauge controller module"), names

            lost = {a["name"]: a for a in impact_of(db, ws, "VL-MOD-2")["affected"]}
            assert "Klystron K-2" in lost
            assert any(n.startswith(("ACC02", "VL-U-ACC02")) or "ACC02" in n for n in lost), sorted(lost)[:15]
            ioc = {a["name"] for a in impact_of(db, ws, "VL-SRV-IOC")["affected"]}
            assert {"Quadrupole power supply PS-Q1", "Vacuum controller rack"} <= ioc, sorted(ioc)[:20]

            moxa = get_object(db, ws, "VL-MOXA-01")
            assert {d["code"] for d in moxa["documents"]} >= {"VL-NT-003", "VL-RB-001"}
            q2 = get_object(db, ws, "VL-PS-Q2")
            assert any("PS-Q2 readback frozen" in t["title"] for t in q2["tickets"])
            today = get_ticket(db, ws, next(t["key"] for t in get_object(db, ws, "VL-PS-Q1")["tickets"]
                                            if t["title"].startswith("Quadrupoles Q1")))
            assert any("Q4, Q5, Q6" in c["body"] for c in today["comments"])
            assert spot(db, "vl-moxa-01")["plan"]["name"] == "Accelerator Building — ground floor"
            assert where_is(db, ws, "VL-MOXA-SPARE")["in"][0]["key"] == "VL-ROOM-A0.12"

            # The rest of the laboratory: racks, IT, the external data centre, cooling, purchasing, the MAD-X model.
            node = [c["key"] for c in where_is(db, ws, "VL-K8S-N1")["in"]]
            assert node[:3] == ["VL-RK-S01", "VL-ROOM-D0.02", "VL-BLD-ADM"], node
            assert where_is(db, ws, "VL-PS-Q1")["in"][0]["key"] == "VL-RK-A12-1"
            fibre = {a["name"] for a in impact_of(db, ws, "VL-FO-DC2")["affected"]}
            assert "Backup server BKP-01" in fibre, fibre
            backups = {a["name"]: a for a in impact_of(db, ws, "VL-BKP-01")["affected"]}
            assert "degradation" in backups["Archiver server SRV-ARCH"]["losses"], sorted(backups)
            water = {a["name"] for a in impact_of(db, ws, "VL-MCW-LOOP")["affected"]}
            assert "Quadrupole power supply PS-Q1" in water
            node1 = get_object(db, ws, "VL-K8S-N1")
            assert node1["attributes"]["purchase_order"] == "VL-PO-2026-0501"
            assert any(r["relation"] == "purchased with" for r in node1["relations"])

            from app.beam_converters.common import Options
            from app.beam_converters.madx import convert_madx
            from app.models.beam_model import BeamModelValue
            from app.models.document import Document, DocumentRevision
            from app.models.asset import Asset
            madx_doc = db.scalar(select(Document).where(Document.workspace_id == ws, Document.title ==
                                                        "MAD-X model of the Valmora linac"))
            body = db.get(DocumentRevision, madx_doc.current_revision_uid).body_markdown
            source = body.split("```")[1]
            converted = convert_madx(source, "valmora-linac.madx", Options())
            placed = {c["id"].upper(): v["s"] for d in converted.get("datasets", []) for c in converted["components"]
                      for k, v in d["values"].items() if k == c["id"]}
            assert {"QUA01", "QUA06", "ACC04", "SCR02"} <= set(placed), sorted(placed)[:10]
            assert abs(placed["QUA03"] - 14.0) < 1e-6 and abs(placed["SCR02"] - 21.2) < 1e-6
            datasets = {a.name for a in db.scalars(select(Asset).where(Asset.workspace_id == ws,
                                                                       Asset.type == "Model Dataset"))}
            assert any(n.startswith("Test beam TB-2026-11") for n in datasets)
            tb = db.scalar(select(Asset.uid).where(Asset.workspace_id == ws, Asset.name.like("Test beam TB-2026-11%")))
            waist = [v.optics for v in db.scalars(select(BeamModelValue).where(BeamModelValue.dataset_uid == tb))
                     if v.optics and abs(v.optics.get("alfx", 9)) < 0.2 and abs(v.optics.get("betx", 0) - 2.45) < 0.1]
            assert waist, "the test beam waist at SCR02 is in the dataset"
        finally:
            db.close()
    finally:
        _drop(ws)


@pytest.mark.parametrize("bundle", sorted(p.name for p in (Path(__file__).resolve().parents[1] / "demo_workspaces").iterdir()
                                          if (p / "records" / "tickets.jsonl").exists()))
def test_every_demo_ticket_is_in_a_state_its_workflow_has(bundle):
    """A ticket in a state its workflow does not know shows "No move is possible from here" on stage."""
    records = Path(__file__).resolve().parents[1] / "demo_workspaces" / bundle / "records"
    rows = lambda name: [json.loads(l) for l in (records / name).read_text().splitlines() if l.strip()]  # noqa: E731
    flows = {w["uid"]: w for w in rows("ticket_workflows.jsonl")} if (records / "ticket_workflows.jsonl").exists() else {}
    types = {t["uid"]: t for t in rows("types.jsonl")}
    default = next((w for w in flows.values() if w.get("is_default")), None)

    def flow_of(uid):
        seen = set()
        while uid and uid not in seen:
            seen.add(uid)
            t = types.get(uid) or {}
            if (t.get("metadata") or {}).get("workflow_uid") in flows:
                return flows[t["metadata"]["workflow_uid"]]
            uid = t.get("parent_schema_uid")
        return default

    wrong = []
    for t in rows("tickets.jsonl"):
        wf = flow_of(t.get("schema_uid"))
        if wf is not None and t["state"] not in {s["key"] for s in wf["states"]}:
            wrong.append((t["uid"], t["state"], wf["name"]))
    assert not wrong, wrong


def test_in_the_it_demo_glpi_and_a_technician_disagree_and_both_are_kept(tmp_path):
    """Ledger facts are never copied by a bundle; the demo replays its story instead: GLPI lists LIB-02's old unit,
    the technician records the replacement, GLPI's next reading still has the old one. The record shows the
    technician's values, both sources stay, and the two differences wait in the review queue."""
    from app.models.asset import Asset, Relation
    from app.models.ledger import Claim, Conflict, LedgerStream
    ws = f"it-prov-{secrets.token_hex(3)}"
    try:
        assert _apply(DEMOS / "it-services", ws, tmp_path)["ok"]
        db = SessionLocal()
        try:
            ap = db.scalar(select(Asset).where(Asset.workspace_id == ws, Asset.name == "Access point LIB-02"))
            assert (ap.attributes["serial"], ap.attributes["installed_on"]) == ("SYN92604956", "2026-10-15")
            assert ap.attributes["hostname"] == "ap-lib-02", "the values no source spoke about are untouched"
            streams = {s.id.rsplit("@", 1)[0] for s in db.scalars(select(LedgerStream).join(
                Claim, Claim.stream_id == LedgerStream.id).where(Claim.source_ref == f"uid:{ap.uid}"))}
            assert streams == {"glpi:northfield", "person:teo.lindqvist@northfield-it.example"}, streams
            open_ = {c.predicate for c in db.scalars(select(Conflict).where(
                Conflict.subject_uid == ap.uid, Conflict.conflict_type == "source_vs_confirmed"))}
            assert open_ == {"attr:serial", "attr:installed_on"}, open_
            located = [r for r in db.scalars(select(Relation).where(
                Relation.from_asset_uid == ap.uid, Relation.relation_type == "located in"))]
            assert len(located) == 1, "the first ledger fact does not make the room a second time"
        finally:
            db.close()
        _drop(ws)
        # Deleted and installed again, as a demo is before an event: the earlier install's facts stay behind
        # with their streams gone, and the new one replays as cleanly.
        again = _apply(DEMOS / "it-services", ws, tmp_path)
        assert again["ok"], again["blockers"]
        db = SessionLocal()
        try:
            ap = db.scalar(select(Asset).where(Asset.workspace_id == ws, Asset.name == "Access point LIB-02"))
            assert (ap.attributes["serial"], ap.attributes["installed_on"]) == ("SYN92604956", "2026-10-15")
            assert {c.predicate for c in db.scalars(select(Conflict).where(
                Conflict.subject_uid == ap.uid, Conflict.conflict_type == "source_vs_confirmed"))} == {
                "attr:serial", "attr:installed_on"}
        finally:
            db.close()
    finally:
        _drop(ws)


@pytest.mark.parametrize("bundle", sorted(p.name for p in (Path(__file__).resolve().parents[1] / "demo_workspaces").iterdir()
                                          if (p / "records" / "tickets.jsonl").exists()))
def test_every_demo_ticket_was_opened_before_it_was_closed(bundle):
    """A ticket stamped with the day the demo was built makes Ask say "yesterday" of a September job."""
    records = Path(__file__).resolve().parents[1] / "demo_workspaces" / bundle / "records"
    wrong = []
    for line in (records / "tickets.jsonl").read_text().splitlines():
        t = json.loads(line)
        if t.get("closed_at") and t["created_at"] > t["closed_at"]:
            wrong.append(f"{t['uid']}: opened {t['created_at']}, closed {t['closed_at']}")
        if t.get("updated_at") and t["updated_at"] < t["created_at"]:
            wrong.append(f"{t['uid']}: updated before it was opened")
    assert not wrong, wrong
