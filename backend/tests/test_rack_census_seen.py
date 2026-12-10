"""A rack full of units, from one photo of its front (docs/rack-census.md): the units are seen top down and become
units of the survey at once — counted down from the top unit the person says — and the rack itself a new record.
The vision model is scripted."""
import json

from app.db import SessionLocal
from app.models.asset import Asset
from app.models.intake import IntakeRun
from app.models.rack import RackMounting
from app.services import rack_census as census
from tests.test_rack_census import client, photo, put_item, site  # noqa: F401  (site is a fixture)

SEEN = {"rack": {"label": "BPM-R3", "total_units": None, "evidence": "BPM-R3 on the top panel"},
        "units": [{"kind": "Server", "manufacturer": "Halberd", "model": "R7", "label": None, "height_u": 2,
                   "gap_above_u": 0, "start_u": None, "confidence": 0.8, "evidence": "Halberd logo, two units"},
                  {"kind": "Switch", "label": "SW-12", "height_u": 1, "gap_above_u": 3, "confidence": 0.9,
                   "evidence": "SW-12 on its label"},
                  {"kind": "Oscilloscope", "height_u": 4, "gap_above_u": 1, "confidence": 0.5}]}


def sees(monkeypatch, whole=SEEN, one=None):
    def look(endpoint, image, mime, system, user, **_):
        return json.dumps(whole if system == census.UNITS_SYSTEM else (one or {}))
    monkeypatch.setattr("app.services.llm.look", look)


def test_the_units_on_a_photo_of_the_whole_rack_are_proposed_top_down(site, monkeypatch):
    w = site
    uid = client.post("/v1/rack-census", headers=w["h"], json={"place_uid": w["room"]}).json()["uid"]
    sees(monkeypatch)
    r = photo(w, uid, "rack_front")["survey"]["rack"]
    seen = r["seen"]
    assert [u["kind"] for u in seen["units"]] == ["Server", "Switch", "Oscilloscope"]
    assert seen["units"][0]["type"] == "Server" and seen["units"][2]["type"] is None   # not a type here
    assert seen["face"] == "front" and seen["taken"] == []
    assert r["proposals"]["name"]["value"] == "BPM-R3"                               # what is written on the rack
    # Only proposals: nothing is in the survey until the person takes them.
    assert client.get(f"/v1/rack-census/{uid}", headers=w["h"]).json()["items"] == []

    # Counted down from U40: 2 U at U39-40, three empty, 1 U at U35, one empty, 4 U at U30-33.
    assert census.positions(seen["units"], 40) == [39, 35, 30]
    assert census.positions(seen["units"], None) == [None, None, None]
    out = client.post(f"/v1/rack-census/{uid}/seen", headers=w["h"],
                      json={"top_u": 40, "units": [0, 1], "rack": True})
    assert out.status_code == 200, out.text
    s = out.json()
    first, second = s["items"]
    assert first["values"] == {"face": {"value": "front", "source": "rack photo"}} and first["decision"] is None
    assert first["proposals"]["start_u"]["value"] == 39 and "counted down from U40" in first["proposals"]["start_u"]["evidence"]
    assert first["proposals"]["name"]["grounded"] is False and first["proposals"]["name"]["value"] == "Halberd R7 1"
    assert first["proposals"]["product_model"]["value"] == w["model"]                 # the catalogue knows the R7
    assert second["proposals"]["name"] == {"value": "SW-12", "confidence": 0.9, "evidence": "written on it: SW-12",
                                           "grounded": True, "source": "rack photo"}
    assert s["rack"]["values"]["name"] == "BPM-R3" and s["rack"]["values"]["units"] == 40   # the rack, a new record
    # Taken once: the same units again are refused; the rest can follow.
    assert client.post(f"/v1/rack-census/{uid}/seen", headers=w["h"], json={"units": [1]}).status_code == 422
    db = SessionLocal()
    try:
        runs = db.query(IntakeRun).filter(IntakeRun.workspace_id == w["ws"], IntakeRun.operation == "rack.units").all()
        assert len(runs) == 1 and runs[0].model == "v" and runs[0].output["units"][1]["label"] == "SW-12"
    finally:
        db.close()


def test_a_rack_of_units_taken_as_read_is_saved_with_the_rack_and_its_photo(site, monkeypatch):
    w = site
    uid = client.post("/v1/rack-census", headers=w["h"], json={"place_uid": w["room"]}).json()["uid"]
    sees(monkeypatch, {"rack": {"label": "BPM-R4", "total_units": 42},
                       "units": [{"kind": "Switch", "label": f"BPM-{n}", "height_u": 1, "gap_above_u": 1,
                                  "start_u": 30 if n == 1 else None, "confidence": 0.85} for n in range(1, 5)]})
    photo(w, uid, "rack_front")
    s = client.post(f"/v1/rack-census/{uid}/seen", headers=w["h"], json={"use": True, "rack": True}).json()
    assert [(i["values"]["name"]["value"], i["values"]["start_u"]["value"], i["decision"]) for i in s["items"]] == [
        ("BPM-1", 30, "create"), ("BPM-2", 28, "create"), ("BPM-3", 26, "create"), ("BPM-4", 24, "create")]
    assert s["rack"]["values"]["units"] == 42
    review = client.get(f"/v1/rack-census/{uid}/review", headers=w["h"]).json()
    assert review["ok"], review
    done = client.post(f"/v1/rack-census/{uid}/apply", headers=w["h"])
    assert done.status_code == 200, done.text
    out = done.json()
    assert out["rack"]["name"] == "BPM-R4" and len(out["created"]) == 4
    db = SessionLocal()
    try:
        rows = db.query(RackMounting).filter(RackMounting.rack_uid == out["rack"]["uid"],
                                             RackMounting.state == "confirmed").all()
        assert sorted(m.start_u for m in rows) == [24, 26, 28, 30]
        front = s["rack"]["seen"]["photo"]
        assert all(front in m.evidence["photos"] and m.evidence["values"]["name"]["source"] == "rack photo" for m in rows)
        assert db.get(Asset, out["rack"]["uid"]).attributes["rack_units"] == 42
        # Each unit says it is in the rack, as mounting it through the editor does: nothing left to "Locate".
        from app.services import racks
        assert out["notes"] == [] and racks.elevation(db, db.get(Asset, out["rack"]["uid"]))["not_located"] == []
    finally:
        db.close()


def test_a_unit_that_may_be_recorded_already_is_left_to_the_person(site, monkeypatch):
    w = site
    uid = client.post("/v1/rack-census", headers=w["h"], json={}).json()["uid"]
    sees(monkeypatch, {"units": [{"kind": "Server", "label": "Backup host", "height_u": 1, "start_u": 5}]})
    photo(w, uid, "rack_front")
    item = client.post(f"/v1/rack-census/{uid}/seen", headers=w["h"], json={"use": True}).json()["items"][0]
    assert item["duplicates"][0]["uid"] == w["old"] and item["decision"] is None
    put_item(w, uid, item["id"], asset_uid=w["old"])


def test_without_a_whole_rack_reading_nothing_is_taken(site, monkeypatch):
    w = site
    uid = client.post("/v1/rack-census", headers=w["h"], json={}).json()["uid"]
    sees(monkeypatch, {"units": []}, one={"name": "Rack B07"})
    r = photo(w, uid, "rack_front")["survey"]["rack"]
    assert r["seen"]["units"] == [] and "one by one" in r["seen"]["note"]
    assert client.post(f"/v1/rack-census/{uid}/seen", headers=w["h"], json={}).status_code == 422


def test_a_phone_photo_is_sent_smaller_for_the_units_and_the_wait_is_longer(monkeypatch):
    import io

    from PIL import Image
    buf = io.BytesIO()
    Image.new("RGB", (4080, 3060), "grey").save(buf, "JPEG")
    small, mime = census._smaller(buf.getvalue(), "image/jpeg")
    assert mime == "image/jpeg" and max(Image.open(io.BytesIO(small)).size) == census.UNITS_SIDE
    assert census._smaller(b"not a picture", "image/png") == (b"not a picture", "image/png")
    assert census.UNITS_TIMEOUT > 120


def test_what_the_person_says_about_the_rack_photo_guides_both_readings(site, monkeypatch):
    """"A rack with 11 switches", written beside the photo, reaches the model with the photo — for the units and for
    the rack itself — and is kept with what was seen, for the person to compare."""
    w = site
    uid = client.post("/v1/rack-census", headers=w["h"], json={}).json()["uid"]
    asked: dict = {}

    def look(endpoint, image, mime, system, user, **_):
        asked["units" if system == census.UNITS_SYSTEM else "rack"] = user
        return json.dumps({"rack": {"evidence": "11 switches; a small box above the fourth is not mounted"},
                           "units": [{"kind": "Switch", "height_u": 1, "confidence": 0.7}] * 11}
                          if system == census.UNITS_SYSTEM else {})
    monkeypatch.setattr("app.services.llm.look", look)
    said = "  A rack with 11 \"Brilliance\" network switches,\n one above the other  "
    r = client.post(f"/v1/rack-census/{uid}/photos", headers=w["h"], data={"role": "rack_front", "hint": said},
                    files={"file": ("p.jpg", b"\xff\xd8\xff\xe0" + b"0" * 64, "image/jpeg")})
    assert r.status_code == 200, r.text
    seen = r.json()["survey"]["rack"]["seen"]
    assert len(seen["units"]) == 11
    assert seen["hint"] == "A rack with 11 \"Brilliance\" network switches, one above the other"
    assert seen["evidence"] == "11 switches; a small box above the fourth is not mounted"
    assert "a guide" in asked["units"] and "A rack with 11 'Brilliance' network switches" in asked["units"]
    assert asked["units"].endswith("List the units in this rack, from the top down.")
    assert "A rack with 11" in asked["rack"]                              # the rack's own reading has it too
    # A "label" that only repeats the product printed on every panel is not the unit's own name.
    assert census._brand_only("Brilliance Single Pass", "Instrumentation Technologies", "Libera Brilliance Single Pass")
    assert not census._brand_only("BPM-07", "Instrumentation Technologies", "Libera Brilliance Single Pass")
    assert not census._brand_only("SW-12", None, None)
    # Without a word, the request is as before.
    assert "says about it" not in census.units_prompt(["Switch"], census._hint("   "))
    assert len(census._hint("x" * 5000)) == census.MAX_HINT


def test_a_unit_is_matched_to_a_product_model_of_the_shared_catalogue(site):
    """The catalogue is shared: a global product model of another workspace is found, and among two that both say
    "Brilliance" the one named exactly as read is taken."""
    import uuid as _uuid
    from app.models.workspace import Workspace
    w = site
    db = SessionLocal()
    try:
        other = f"{w['ws']}-cat"
        db.add(Workspace(id=other, name=other))
        db.flush()
        made = {}
        for name in ("Libera Brilliance", "Libera Brilliance Single Pass"):
            a = Asset(uid=str(_uuid.uuid4()), workspace_id=other, key=f"PM-{len(made)}-{w['t']}", name=name,
                      schema_uid=f"{w['ws']}:ledger:product-model",
                      type="Product Model", is_global=True, record_status="Active",
                      attributes={"vendor": "Instrumentation Technologies"})
            db.add(a)
            made[name] = a.uid
        db.flush()
        found = census._catalogue(db, w["ws"], "Instrumentation Technologies", "Libera Brilliance Single Pass")
        assert found is not None and found.uid == made["Libera Brilliance Single Pass"]
        assert census._catalogue(db, w["ws"], "Instrumentation Technologies", "Libera Brilliance").uid == made["Libera Brilliance"]
        assert census._catalogue(db, w["ws"], None, "Brilliance") is None          # two say it: none is chosen
    finally:
        db.rollback()
        db.close()


def test_a_rack_that_has_units_starts_from_them_and_the_photo_checks_them(site, monkeypatch):
    """A survey of a rack ARGUS already fills shows its units, tells the model about them, and the units seen on the
    photo are those records: taken where they are, they are checked, not made again, and saving leaves them alone."""
    import uuid

    from app.ledger import engine
    from app.services import racks
    w = site
    db = SessionLocal()
    try:
        rack = Asset(uid=str(uuid.uuid4()), workspace_id=w["ws"], schema_uid=engine.ensure_type(db, w["ws"], "Rack").uid,
                     key=f"D03-{w['t']}", name="D03", type="Rack", attributes={"rack_units": 42}, record_status="Active")
        db.add(rack)
        nodes = []
        for n in (1, 2):
            a = Asset(uid=str(uuid.uuid4()), workspace_id=w["ws"], schema_uid=engine.ensure_type(db, w["ws"], "Server").uid,
                      key=f"CN-{n}-{w['t']}", name=f"Server CN {n}", type="Server", attributes={}, record_status="Active")
            db.add(a)
            nodes.append(a.uid)
        db.flush()
        assert racks.apply(db, rack, [{"op": "place", "asset_uid": nodes[0], "start_u": 3, "height_u": 2},
                                      {"op": "place", "asset_uid": nodes[1], "start_u": 1, "height_u": 2}], "t")["ok"]
        db.commit()
        rack_uid = rack.uid
    finally:
        db.close()
    prompts = []

    def look(endpoint, image, mime, system, user, **_):
        prompts.append(user)
        return json.dumps({"units": [{"kind": "Server", "height_u": 1, "confidence": 0.6}] * 2}
                          if system == census.UNITS_SYSTEM else {})
    monkeypatch.setattr("app.services.llm.look", look)
    uid = client.post("/v1/rack-census", headers=w["h"], json={"rack_uid": rack_uid}).json()["uid"]
    s = client.get(f"/v1/rack-census/{uid}", headers=w["h"]).json()
    assert [(m["name"], m["start_u"], m["height_u"]) for m in s["rack"]["mounted"]] == [
        ("Server CN 1", 3, 2), ("Server CN 2", 1, 2)]                        # what is there, top down
    r = photo(w, uid, "rack_front")["survey"]["rack"]
    assert any("Server CN 1 (Server, 2 U, U3–U4, front)" in p for p in prompts)    # the model is told
    assert [u["in_argus"]["name"] for u in r["seen"]["units"]] == ["Server CN 1", "Server CN 2"]
    s = client.post(f"/v1/rack-census/{uid}/seen", headers=w["h"], json={"use": True}).json()
    assert [(i["asset_uid"], i["decision"], i["values"]["start_u"]["value"], i["values"]["height_u"]["value"])
            for i in s["items"]] == [(nodes[0], "link", 3, 2), (nodes[1], "link", 1, 2)]
    assert s["items"][0]["proposals"]["height_u"]["value"] == 1                    # what the photo said, beside it
    review = client.get(f"/v1/rack-census/{uid}/review", headers=w["h"]).json()
    assert review["ok"] and review["new_records"] == 0, review
    assert review["changes"] == ["Server CN 1: stays at U3–U4 front", "Server CN 2: stays at U1–U2 front"]
    db = SessionLocal()
    try:
        before = {m.uid for m in db.query(RackMounting).filter(RackMounting.rack_uid == rack_uid,
                                                               RackMounting.state == "confirmed")}
    finally:
        db.close()
    assert client.post(f"/v1/rack-census/{uid}/apply", headers=w["h"]).status_code == 200
    db = SessionLocal()
    try:
        after = {m.uid for m in db.query(RackMounting).filter(RackMounting.rack_uid == rack_uid,
                                                              RackMounting.state == "confirmed")}
        assert after == before                                                    # their mountings untouched
    finally:
        db.close()
