"""Following a Git repository: the increments published after a finalized import's export, imported here in order
as they appear, each through every step of an import; a run stops at an import a person must look at, carries it
on once it can go on, and three failures in a row switch the follow off."""
from datetime import datetime, timezone

import pytest
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.ledger import service as ledger_service, writer
from app.models.asset import Asset
from app.models.portability import PortabilityChainLink, PortabilityEvent, PortabilityFollow, PortabilityImport
from app.portability import follows, service
from app.portability.service import ServiceError
from tests.test_portability import dbs, env, populate, run_export, run_import  # noqa: F401 — fixtures


def _edit(eng, s, value):
    with Session(eng) as db:
        ledger_service.edit_value(db, s.inv, "rossi@example.org", s.unit, "attr:argus_location", value)
        db.commit()


def _follow(eng, env, import_id, **kw):
    with Session(eng) as db:
        f = follows.create(db, db.get(PortabilityImport, import_id), kw.pop("actor", "dave@example.org"),
                           every_minutes=kw.pop("every", 60), admin=kw.pop("admin", True), cfg=env.cfg("dst"))
        db.commit()
        return f.id


def _run(eng, env, fid):
    with Session(eng) as db:
        return follows.run_now(eng, db, db.get(PortabilityFollow, fid), env.cfg("dst"))


def _location(eng, s):
    with Session(eng) as db:
        return db.get(Asset, s.unit).attributes["argus_location"]


def _start(dbs, env):
    src, dst = dbs(), dbs()
    s = populate(src, env.tmp)
    first, _ = run_export(src, env, s)
    imp_id, _ = run_import(dst, env, first["git"]["tag"])
    return src, dst, s, first, imp_id


def test_the_tag_prefix_of_a_chain():
    assert follows.tag_prefix("export/workspace/eli/2026-12-05@cp23-920d94e76578") == "export/increment/eli/"
    assert follows.tag_prefix("export/increment/eli/2026-12-09@cp28-7e8f295f32b5") == "export/increment/eli/"
    assert follows.tag_prefix("export/full/2026-12-05@cp3-abc") == "export/increment/full/"
    with pytest.raises(ServiceError):
        follows.tag_prefix("main")


def test_a_follow_imports_every_new_increment_in_order_and_then_has_nothing_to_do(dbs, env):
    src, dst, s, first, imp_id = _start(dbs, env)
    fid = _follow(dst, env, imp_id)
    assert _run(dst, env, fid)["outcome"] == "up_to_date"

    # Two increments published since: both come, the older first, each finalized before the next.
    _edit(src, s, "Rack F1")
    inc1, _ = run_export(src, env, s, mode="incremental", base=first["id"])
    _edit(src, s, "Rack F2")
    inc2, _ = run_export(src, env, s, mode="incremental", base=inc1["id"])
    out = _run(dst, env, fid)
    assert out["outcome"] == "imported", out["message"]
    assert out["applied"] == [inc1["git"]["tag"], inc2["git"]["tag"]]
    assert _location(dst, s) == "Rack F2"
    with Session(dst) as db:
        chain = [l.export_id for l in db.scalars(select(PortabilityChainLink).order_by(PortabilityChainLink.position))]
        assert chain == [first["id"], inc1["id"], inc2["id"]]
        imp = db.get(PortabilityImport, out["import"])
        assert imp.state == "finalized" and imp.requested_by.startswith(f"follow {fid}")
        assert "standing approval" in imp.approved_by
        f = db.get(PortabilityFollow, fid)
        assert f.imported == 2 and f.last_applied_tag == inc2["git"]["tag"] and f.running_since is None
        kinds = [e.kind for e in db.query(PortabilityEvent).filter_by(subject_kind="follow", subject_id=fid)]
    assert kinds == ["follow_set", "follow_run", "follow_run"]
    assert _run(dst, env, fid)["outcome"] == "up_to_date"


def test_a_blocked_dry_run_waits_for_a_person_and_the_next_run_carries_it_on(dbs, env):
    src, dst, s, first, imp_id = _start(dbs, env)
    fid = _follow(dst, env, imp_id)
    # A person's change here: the origin's next change to the same record is never laid over it.
    with Session(dst) as db, writer.writing(db):
        a = db.get(Asset, s.unit)
        before = (dict(a.attributes), a.updated_at)
        db.execute(update(Asset).where(Asset.uid == s.unit).values(
            attributes={**a.attributes, "argus_location": "Changed here"}, updated_at=datetime.now(timezone.utc)))
        db.commit()
    _edit(src, s, "Rack F3")
    inc, _ = run_export(src, env, s, mode="incremental", base=first["id"])
    out = _run(dst, env, fid)
    assert out["outcome"] == "waiting" and "stops it" in out["message"] and s.unit in out["message"]
    assert _location(dst, s) == "Changed here"
    waiting = out["import"]
    with Session(dst) as db:
        assert db.get(PortabilityImport, waiting).state == "dry_run_ready"
    # Still waiting: the next run looks at the same import again, and makes no other.
    again = _run(dst, env, fid)
    assert again["outcome"] == "waiting" and again["import"] == waiting
    # The record is put back exactly as the import left it (its content and its stamp): the dry run passes, and
    # the next run carries the same import on.
    with Session(dst) as db, writer.writing(db):
        db.execute(update(Asset).where(Asset.uid == s.unit).values(attributes=before[0], updated_at=before[1]))
        db.commit()
    with Session(dst) as db:
        n = db.scalar(select(func.count()).select_from(PortabilityImport))
    done = _run(dst, env, fid)
    assert done["outcome"] == "imported" and done["import"] == waiting, done["message"]
    assert _location(dst, s) == "Rack F3"
    with Session(dst) as db:
        assert db.scalar(select(func.count()).select_from(PortabilityImport)) == n     # the same import, carried on


def test_three_failures_in_a_row_switch_it_off(dbs, env, monkeypatch):
    src, dst, s, first, imp_id = _start(dbs, env)
    fid = _follow(dst, env, imp_id)

    def broken(*a, **k):
        raise ServiceError("the repository cannot be reached", "fetch_failed", 409)
    monkeypatch.setattr(follows, "remote_tags", broken)
    for _ in range(3):
        assert _run(dst, env, fid)["outcome"] == "failed"
    with Session(dst) as db:
        f = db.get(PortabilityFollow, fid)
        assert not f.enabled and "switched off" in f.last_message
        follows.change(db, f, "dave@example.org", enabled=True)
        db.commit()
        assert f.enabled and f.failures == 0


def test_only_an_administrator_follows_a_finalized_clone_from_git_once(dbs, env):
    src, dst, s, first, imp_id = _start(dbs, env)
    with pytest.raises(ServiceError) as e:
        _follow(dst, env, imp_id, admin=False)
    assert e.value.code == "forbidden"
    with pytest.raises(ServiceError):
        _follow(dst, env, imp_id, every=5)
    _follow(dst, env, imp_id)
    with pytest.raises(ServiceError) as e:
        _follow(dst, env, imp_id)
    assert e.value.code == "exists"
    with Session(dst) as db:
        imp = db.get(PortabilityImport, imp_id)
        imp.mode = "merge"
        with pytest.raises(ServiceError) as e:
            follows.create(db, imp, "dave@example.org", every_minutes=60, admin=True, cfg=env.cfg("dst"))
        assert e.value.code == "mode_not_followable"
        db.rollback()


def test_due_follows_run_with_the_periodic_exports(dbs, env):
    src, dst, s, first, imp_id = _start(dbs, env)
    fid = _follow(dst, env, imp_id)
    _edit(src, s, "Rack F4")
    run_export(src, env, s, mode="incremental", base=first["id"])
    out = follows.run_due(dst, env.cfg("dst"))
    assert [r["follow"] for r in out] == [fid] and out[0]["outcome"] == "imported"
    assert follows.run_due(dst, env.cfg("dst")) == []                  # not due again before its interval
    assert _location(dst, s) == "Rack F4"


def test_the_api_lets_administrators_follow_change_run_and_stop(env, monkeypatch):
    import secrets
    import time

    from fastapi.testclient import TestClient

    from app.auth import OidcIdentity, get_identity
    from app.db import SessionLocal
    from app.main import app
    from app.models.user import User
    monkeypatch.setenv("ARGUS_PORTABILITY_ROOT", str(env.tmp / "api"))
    monkeypatch.setenv("ARGUS_PORTABILITY_REPOSITORIES", f"escrow={env.repo}")
    monkeypatch.setenv("ARGUS_PORTABILITY_TRUSTED_KEYS", str(env.allowed))
    tag = f"export/workspace/w{secrets.token_hex(3)}/2026-12-05@cp1-abcdef012345"
    imp_id = f"imp-test-{secrets.token_hex(4)}"
    db = SessionLocal()
    alice = User(id=f"a-{secrets.token_hex(3)}", email=f"alice-{secrets.token_hex(3)}@example.org", is_admin=True)
    eve = User(id=f"e-{secrets.token_hex(3)}", email=f"eve-{secrets.token_hex(3)}@example.org", is_admin=False)
    imp = PortabilityImport(id=imp_id, mode="clone", state="finalized",
                            source={"repository": "escrow", "ref": tag}, requested_by=alice.email,
                            manifest={"argus": {"instance_id": f"origin-{secrets.token_hex(4)}"}},
                            verification={"git": {"tag": tag}}, decisions={"document_codes": {"x": "y"}})
    db.add_all([alice, eve, imp])
    db.commit()
    for u in (alice, eve):
        db.refresh(u)
        db.expunge(u)
    db.close()
    client = TestClient(app)
    person = lambda u: (lambda: OidcIdentity(user=u, claims={"auth_time": time.time()}))  # noqa: E731
    try:
        app.dependency_overrides[get_identity] = person(eve)
        assert client.get("/v1/portability/follows").status_code == 403
        app.dependency_overrides[get_identity] = person(alice)
        r = client.post("/v1/portability/follows", json={"import_id": imp_id, "every_minutes": 30})
        assert r.status_code == 201, r.text
        f = r.json()
        assert f["repository"] == "escrow" and f["tag_prefix"] == tag.split("/")[0] + "/increment/" + tag.split("/")[2] + "/"
        assert f["enabled"] and f["every_minutes"] == 30 and f["last_applied_tag"] == tag
        r = client.put(f"/v1/portability/follows/{f['id']}", json={"every_minutes": 1440, "enabled": False})
        assert r.json()["every_minutes"] == 1440 and not r.json()["enabled"]
        job = client.post(f"/v1/portability/follows/{f['id']}/run").json()["job"]
        for _ in range(120):
            job = client.get(f"/v1/portability/jobs/{job['id']}").json()
            if job["state"] in ("completed", "failed"):
                break
            time.sleep(0.5)
        assert job["state"] == "completed", job
        [listed] = [x for x in client.get("/v1/portability/follows").json() if x["id"] == f["id"]]
        assert listed["last_outcome"] == "up_to_date" and listed["runs"] == 1
        assert client.delete(f"/v1/portability/follows/{f['id']}").status_code == 204
        assert all(x["id"] != f["id"] for x in client.get("/v1/portability/follows").json())
    finally:
        app.dependency_overrides.pop(get_identity, None)
