"""What setting up ELI-NP's racks showed (a building, its areas on an uploaded plan, racks with their units):
an area on the plan is a place, not a device; a first-floor rack stands above the ground floor in 3D; a unit
mounted in a rack, or part of a crate in one, is shown where its rack is; units mounted without their Located in
are located in their rack on request; and a map with nothing of its own opens on the workspace's site."""
from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.models.asset import Asset, Relation
from app.models.workspace import Workspace
from app.services import indoor, racks
from tests.test_indoor import png
from tests.test_plan_layers import _unit
from tests.test_spatial import world  # noqa: F401 — the same workspaces, records and token

client = TestClient(app := __import__("app.main", fromlist=["app"]).app)


def _site(w):
    h = w["headers"]
    building = _unit(w, "Building N", "Building")
    plan = client.post(f"/v1/assets/{building}/plans", headers=h, data={"name": "Areas"},
                       files={"file": ("areas.png", png(), "image/png")}).json()
    first = client.post(f"/v1/assets/{building}/levels", headers=h, json={"name": "First floor", "ordinal": 1}).json()
    return building, plan, first


def test_an_area_is_a_place_and_a_first_floor_rack_stands_above_the_ground(world):
    w, h = world, world["headers"]
    building, plan, first = _site(w)
    area, rack = _unit(w, "ROOF", "Area"), _unit(w, "R_RUF_01", "Rack")
    for uid, level, x in ((area, None, 200), (rack, first["uid"], 220)):
        r = client.put(f"/v1/assets/{uid}/indoors", headers=h,
                       json={"place_uid": building, "plan_uid": plan["uid"], "level_uid": level, "x": x, "y": 100})
        assert r.status_code == 200, r.text
    v = client.get(f"/v1/plans/{plan['uid']}/layers", headers=h).json()
    items = {i["name"]: i for i in v["items"]}
    assert items["ROOF"]["layer"] == "places"                          # not among the other devices
    assert items["R_RUF_01"]["floor_m"] == 4.0 and items["ROOF"]["floor_m"] == 0.0
    scene = client.get(f"/v1/plans/{plan['uid']}/scene", headers=h).json()
    assert "ROOF" not in {i["name"] for i in scene["items"]}            # a room point has no body in 3D
    assert {i["name"]: i["floor_m"] for i in scene["items"]}["R_RUF_01"] == 4.0


def test_a_unit_in_a_rack_and_a_channel_of_a_crate_in_it_are_shown_where_the_rack_is(world):
    w, h = world, world["headers"]
    building, plan, _ = _site(w)
    rack, crate, channel, supply = (_unit(w, "R_COR_10", "Rack"), _unit(w, "CPSU01 crate", "Electronics Crate"),
                                    _unit(w, "HCOR01", "Power Supply"), _unit(w, "SPSU01", "Power Supply"))
    client.put(f"/v1/assets/{rack}/indoors", headers=h, json={"place_uid": building, "plan_uid": plan["uid"],
                                                               "x": 300, "y": 120})
    db = SessionLocal()
    out = racks.apply(db, db.get(Asset, rack), [{"op": "place", "asset_uid": crate, "start_u": 39, "height_u": 4},
                                                {"op": "place", "asset_uid": supply, "start_u": 34, "height_u": 4}], "t")
    assert out["ok"]
    db.add(Relation(workspace_id=w["ws"], from_asset_uid=channel, to_asset_uid=crate, relation_type="part of"))
    db.commit()
    # Mounted without its Located in (an import, a script): still shown where its rack is.
    assert indoor.spot(db, supply)["via"]["uid"] == rack
    # A channel part of a crate in the rack: through the crate.
    spot = indoor.spot(db, channel)
    assert spot["via"]["uid"] == rack and [p["uid"] for p in spot["path"]] == [crate, rack]
    db.close()

    # The rack says which units do not have it as their Located in, and locates them on request.
    view = client.get(f"/v1/racks/{rack}", headers=h).json()
    assert set(view["not_located"]) == {crate, supply}
    r = client.post(f"/v1/racks/{rack}/locate", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["located"] == 2 and r.json()["elevation"]["not_located"] == []
    db = SessionLocal()
    assert db.get(Asset, supply).attributes["argus_location"] == rack
    db.close()


def test_a_map_with_nothing_of_its_own_opens_on_the_workspaces_site(world):
    """A facility with nothing located yet: the map opens where its site's buildings are, not at a fixed spot."""
    w = world
    db = SessionLocal()
    site = db.get(Workspace, w["ws"])
    facility = Workspace(id=f"fac-{w['ws']}", name="Facility", site_id=site.id)
    site.role = "site"
    db.add(facility)
    db.commit()
    from tests.test_ledger_transition import token
    fh = token(db, facility.id)
    db.commit()
    db.close()
    building = _unit(w, "Building M", "Building")
    r = client.put(f"/v1/assets/{building}/location", headers=w["headers"],
                   json={"latitude": 44.349731, "longitude": 26.050534})
    assert r.status_code in (200, 201), r.text
    got = client.get("/v1/map/extent", headers=fh)
    assert got.status_code == 200, got.text
    box = got.json()["bbox"]
    assert box is not None and abs(box[0] - 26.050534) < 0.01 and abs(box[1] - 44.349731) < 0.01


def test_choosing_where_something_is_offers_places_only(world):
    """Looking for the place a record is in (Place it inside) finds rooms, areas, buildings and racks — not a chiller
    or an IOC whose name holds the same word (ROOF found the modulators' chiller and its IOC too)."""
    w, h = world, world["headers"]
    roof, rack, chiller = _unit(w, "ROOF", "Area"), _unit(w, "R_ROOF_1", "Rack"), _unit(w, "Chiller ROOF", "Chiller")
    found = {a["uid"] for a in client.get("/v1/assets", headers=h, params={"q": "ROOF", "places": True}).json()}
    assert {roof, rack} <= found and chiller not in found
    every = {a["uid"] for a in client.get("/v1/assets", headers=h, params={"q": "ROOF"}).json()}
    assert chiller in every


def test_a_shelf_moved_and_renamed_keeps_its_units_left_to_right(world):
    """R_COR_08: moving a shelf of two pump controllers listed them the other way round, and its label (VPCON03 /
    VPCON10) could not be changed when one of them was renamed."""
    w = world
    rack, left, right = _unit(w, "R_COR_08", "Rack"), _unit(w, "VPCON03", "Vacuum Controller"), _unit(w, "VPCON04", "Vacuum Controller")
    db = SessionLocal()
    out = racks.apply(db, db.get(Asset, rack), [{"op": "shelf", "ref": "s", "start_u": 11, "height_u": 4, "label": "VPCON03 / VPCON10"},
                                                {"op": "place", "asset_uid": left, "shelf_uid": "s"},
                                                {"op": "place", "asset_uid": right, "shelf_uid": "s"}], "t")
    assert out["ok"], out
    db.commit()
    for start in (15, 11, 15):
        shelf = next(s for s in racks.current(db, rack) if s.kind == "shelf")
        out = racks.apply(db, db.get(Asset, rack), [{"op": "update", "mounting_uid": shelf.uid, "start_u": start,
                                                     "label": "VPCON03 / VPCON04"}], "t")
        assert out["ok"], out
        db.commit()
        now = racks.current(db, rack)
        shelf = next(s for s in now if s.kind == "shelf")
        assert (shelf.start_u, shelf.label) == (start, "VPCON03 / VPCON04")
        assert [s.asset_uid for s in now if s.shelf_uid == shelf.uid] == [left, right]
    # Taken off and put back on the shelf, a unit goes to its right end: the way to swap two.
    out = racks.apply(db, db.get(Asset, rack), [{"op": "remove", "asset_uid": left}], "t")
    db.commit()
    out = racks.apply(db, db.get(Asset, rack), [{"op": "place", "asset_uid": left, "shelf_uid": shelf.uid}], "t")
    assert out["ok"], out
    db.commit()
    assert [s.asset_uid for s in racks.current(db, rack) if s.shelf_uid == shelf.uid] == [right, left]
    db.close()


def test_points_that_would_mirror_a_plan_are_refused():
    """ELI-NP's plan was placed with its writing backwards: three or more points matched in the wrong order fit
    a mirror image exactly (±0.00 m)."""
    import pytest
    from app.services.indoor import IndoorError, fit
    right = [{"x": 0, "y": 0, "longitude": 26.0500, "latitude": 44.3500},
             {"x": 100, "y": 0, "longitude": 26.0510, "latitude": 44.3500},
             {"x": 0, "y": 100, "longitude": 26.0500, "latitude": 44.3493}]
    assert fit(right, 200, 200)["residual_m"] < 0.01
    mirrored = [dict(right[0]), dict(right[1], longitude=26.0490), dict(right[2])]
    with pytest.raises(IndoorError, match="mirror"):
        fit(mirrored, 200, 200)
