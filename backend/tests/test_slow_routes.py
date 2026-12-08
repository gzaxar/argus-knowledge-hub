"""A route that waits on a model (a rack read from its photo, a recording transcribed) keeps the API answering. The
census photo route ran the vision model on the event loop: for the minute or two of a whole rack's reading nothing
else was answered, the health check timed out and the pod was restarted under the reading (ED59's D03, production)."""
import asyncio
import time

import httpx
import pytest

from app.main import app
from app.services import rack_census
from tests.test_spatial import world  # noqa: F401 — a workspace and its token


@pytest.mark.parametrize("seconds", [1.5])
def test_the_api_answers_while_a_rack_photo_is_read(world, monkeypatch, seconds):
    def slow_reading(*args, **kwargs):          # the vision model, reading a whole rack
        time.sleep(seconds)
        return {"photo": "p", "reading": {"proposals": {}}, "survey": {}}
    monkeypatch.setattr(rack_census, "add_photo", slow_reading)
    from fastapi.testclient import TestClient
    uid = TestClient(app).post("/v1/rack-census", headers=world["headers"], json={}).json()["uid"]

    async def both():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
            t0 = time.monotonic()
            photo = asyncio.create_task(c.post(f"/v1/rack-census/{uid}/photos", headers=world["headers"],
                                               data={"role": "rack_front"},
                                               files={"file": ("rack.jpg", b"\xff\xd8 a photo", "image/jpeg")}))
            await asyncio.sleep(0.3)                 # the reading has begun
            health = await c.get("/health")
            answered = time.monotonic() - t0
            return (await photo), health, answered

    photo, health, answered = asyncio.run(both())
    assert photo.status_code == 200, photo.text
    assert health.status_code == 200
    # Asked 0.3 s into the reading, answered at once — not when the reading ends.
    assert answered < seconds - 0.3, f"/health was answered {answered:.2f}s after the photo was sent"
