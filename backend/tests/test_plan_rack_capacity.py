"""The plan API carries the same rack capacity used by the elevation view."""
import pytest
from app.db import SessionLocal
from app.models.asset import Asset
from tests.test_plan_layers import _unit, client, png
from tests.test_spatial import world  # noqa: F401

@pytest.mark.parametrize("capacity, expected", [(12, 12), (24, 24), (42, 42), (None, 42), (0, 42), (101, 42), ("bad", 42)])
def test_plan_and_scene_expose_rack_capacity(world, capacity, expected):
    h = world["headers"]
    hall = _unit(world, "Capacity hall", "Building")
    response = client.post(f"/v1/assets/{hall}/plans", headers=h,
        files={"file": ("hall.png", png(), "image/png")})
    assert response.status_code == 201, response.text
    plan = response.json()
    rack = _unit(world, "Capacity rack", "Rack")
    db = SessionLocal()
    record = db.get(Asset, rack)
    record.attributes = {"rack_units": capacity} if capacity is not None else {}
    db.commit()
    db.close()
    placed = client.put(f"/v1/assets/{rack}/indoors", headers=h,
        json={"place_uid": hall, "plan_uid": plan["uid"], "x": 10, "y": 20})
    assert placed.status_code == 200, placed.text
    for view in ("layers", "scene"):
        response = client.get(f"/v1/plans/{plan['uid']}/{view}", headers=h)
        assert response.status_code == 200, response.text
        item = next(i for i in response.json()["items"] if i["uid"] == rack)
        assert item["rack"]["units"] == expected
    assert client.get(f"/v1/racks/{rack}", headers=h).json()["rack"]["units"] == expected
