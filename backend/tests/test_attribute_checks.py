"""The checks a field of a type may be given, as the type editor offers them; and a field given one keeps its value
one way however it was typed."""
import secrets
import uuid

from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.main import app
from app.models.schema import Schema
from app.models.workspace import Workspace
from tests.test_ledger_transition import token

client = TestClient(app)


def test_the_type_editor_offers_the_checks_and_a_custom_type_uses_them():
    ws = f"checks-{secrets.token_hex(3)}"
    db = SessionLocal()
    db.add(Workspace(id=ws, name=ws))
    db.flush()
    h = token(db, ws)
    db.commit()
    db.close()
    checks = {c["id"]: c for c in client.get("/v1/schemas/attribute-checks", headers=h).json()}
    assert checks["it.mac_address"]["normalizes"] and checks["core.url"]["checks"].startswith("a web address")
    uid = f"{ws}:pdu"
    r = client.post("/v1/schemas", headers=h, json={"uid": uid, "name": "PDU", "applies_to": "objects", "attributes": [
        {"key": "outlets", "name": "Outlets", "type": "integer", "required": True, "unit": "sockets"},
        {"key": "mac", "name": "MAC", "type": "string", "validator": "it.mac_address", "indexed": True,
         "description": "On the label at the back", "group": "Network"}]})
    assert r.status_code in (200, 201), r.text
    ok = client.post("/v1/assets", headers=h, json={"uid": str(uuid.uuid4()), "schema_uid": uid, "name": "PDU A1",
                                                     "attributes": {"outlets": 24, "mac": "0030.5337.8628"}})
    assert ok.status_code in (200, 201), ok.text
    assert ok.json()["attributes"]["mac"] == "00:30:53:37:86:28"          # digits only: the same either way
    bad = client.post("/v1/assets", headers=h, json={"uid": str(uuid.uuid4()), "schema_uid": uid, "name": "PDU A2",
                                                      "attributes": {"outlets": 24, "mac": "00:30"}})
    assert bad.status_code == 422 and "MAC" in bad.text
    missing = client.post("/v1/assets", headers=h, json={"uid": str(uuid.uuid4()), "schema_uid": uid, "name": "PDU A3",
                                                          "attributes": {}})
    assert missing.status_code == 422
    db = SessionLocal()
    stored = {a["key"]: a for a in db.get(Schema, uid).attributes}
    assert stored["mac"]["validator"] == "it.mac_address" and stored["outlets"]["unit"] == "sockets"
    db.close()
