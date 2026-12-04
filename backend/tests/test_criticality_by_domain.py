"""A unit's Criticality in the words of its domain (it 1.2): a switch is service-critical, redundant, in the
security and compliance scope… — not safety- or mission-critical; a pump keeps the plant's words. Beam-critical is
offered to both where the accelerator package is installed. A workspace on it 1.1 gets the scoping by upgrading."""
import secrets
import shutil

import yaml

from app.db import SessionLocal
from app.models.schema import Schema
from app.models.workspace import Workspace
from app.packages import install as installer
from app.packages import loader
from app.services import asset_types
from app.services.attribute_validation import effective_attributes, offered_options

IT_WORDS = {"service_critical", "critical_workloads", "security_compliance", "redundant"}


def _offered(db, ws, type_name):
    schema = db.get(Schema, asset_types.type_uid(ws, type_name))
    attrs = {a["key"]: a for a in effective_attributes(db, schema, offered=True)}
    return {o["id"] for o in attrs["argus_criticality"]["options"]}


def _drop(db, ws):
    db.rollback()
    from app.ledger.audit import allow_purge
    allow_purge(db)
    w = db.get(Workspace, ws)
    if w is not None:
        db.delete(w)
    db.commit()
    db.close()


def test_a_switch_and_a_pump_are_offered_the_words_of_their_domain():
    ws = f"crit-{secrets.token_hex(3)}"
    db = SessionLocal()
    try:
        db.add(Workspace(id=ws, name=ws))
        db.flush()
        installer.install(db, ws, ["it", "accelerator"])
        db.flush()
        switch = _offered(db, ws, "Switch")
        assert IT_WORDS <= switch and {"degrades_service", "non_critical"} <= switch
        assert not {"safety", "mission_critical"} & switch
        assert {"beam_critical", "degrades"} <= switch            # a control-network switch can stop the beam
        camera = _offered(db, ws, "Camera")
        assert {"safety", "mission_critical", "beam_critical"} <= camera and not IT_WORDS & camera
        # Every option stays a valid value: a switch recorded Mission-critical before keeps it.
        item = {a["key"]: a for a in db.get(Schema, asset_types.type_uid(ws, "Item")).attributes}
        assert {"safety", "mission_critical", *IT_WORDS} <= {o["id"] for o in item["argus_criticality"]["options"]}
    finally:
        _drop(db, ws)


def test_an_it_workspace_has_no_beam_words():
    ws = f"crit-{secrets.token_hex(3)}"
    db = SessionLocal()
    try:
        db.add(Workspace(id=ws, name=ws))
        db.flush()
        installer.install(db, ws, ["it"])
        db.flush()
        assert _offered(db, ws, "Server") == {"degrades_service", "non_critical", *IT_WORDS}
    finally:
        _drop(db, ws)


def test_offered_options_reads_for_and_not_for_on_the_lineage():
    attr = {"key": "k", "type": "enumeration", "options": [
        {"id": "a", "value": "A"}, {"id": "b", "value": "B", "for": ["IT Equipment"]},
        {"id": "c", "value": "C", "not_for": ["IT Equipment"]}]}
    assert [o["id"] for o in offered_options(attr, {"Switch", "Network Device", "IT Equipment", "Item"})["options"]] == ["a", "b"]
    assert [o["id"] for o in offered_options(attr, {"Pump", "Item"})["options"]] == ["a", "c"]


def test_a_workspace_on_it_1_1_is_scoped_by_upgrading(tmp_path, monkeypatch):
    root = tmp_path / "packages"
    shutil.copytree(loader.packages_dir(), root)
    it = root / "it"
    manifest = yaml.safe_load((it / "package.yaml").read_text())
    manifest["version"] = "1.1.0"
    (it / "package.yaml").write_text(yaml.safe_dump(manifest, sort_keys=False))
    glpi = yaml.safe_load((it / "glpi.yaml").read_text())
    glpi["extends"] = [e for e in glpi["extends"] if e.get("type") not in ("Engineered Item", "Asset")]
    for e in glpi["extends"]:
        if e.get("type") == "Item":
            e.pop("options", None)
            e.pop("scope", None)
    (it / "glpi.yaml").write_text(yaml.safe_dump(glpi, sort_keys=False, allow_unicode=True))
    types = yaml.safe_load((it / "object_types.yaml").read_text())          # 1.1 checked no address
    for t in types["object_types"]["types"]:
        for a in t.get("attributes") or []:
            a.pop("validator", None)
    (it / "object_types.yaml").write_text(yaml.safe_dump(types, sort_keys=False, allow_unicode=True))
    monkeypatch.setenv("ARGUS_PACKAGES_DIR", str(root))
    loader.reload()
    ws = f"crit-{secrets.token_hex(3)}"
    db = SessionLocal()
    try:
        db.add(Workspace(id=ws, name=ws))
        db.flush()
        installer.install(db, ws, ["it"])
        db.commit()
        assert {"safety", "mission_critical"} <= _offered(db, ws, "Switch")         # as 1.1 left it
        monkeypatch.delenv("ARGUS_PACKAGES_DIR")
        loader.reload()
        plan = installer.plan(db, ws, ["it"])
        db.rollback()
        step = next(s for s in plan.steps if s.package_id == "it")
        assert step.action == "upgrade" and step.result["needs_decision"] == []
        installer.install(db, ws, ["it"], actor="t")
        db.commit()
        db.expire_all()
        assert _offered(db, ws, "Switch") == {"degrades_service", "non_critical", *IT_WORDS}
        # and the rest of 1.2 by itself: no plant fields on a switch, its address checked
        switch = db.get(Schema, asset_types.type_uid(ws, "Switch"))
        attrs = {a["key"]: a for a in effective_attributes(db, switch, offered=True)}
        assert "argus_facility" not in attrs and "pbs_code" not in attrs
        assert attrs["ip"]["validator"] == "it.ip_address" and attrs["mac"]["validator"] == "it.mac_address"
    finally:
        _drop(db, ws)
        loader.reload()


def test_a_unit_may_point_at_a_model_of_the_shared_catalogue_though_its_workspace_has_its_own_type():
    """A workspace made with its own types (shared from nowhere) still takes the catalogue's Product Models — a
    global record of the type the field names — and still refuses a record of another type."""
    import uuid
    from app.models.asset import Asset
    from app.services.attribute_validation import check_attributes
    ws, cat = f"crit-{secrets.token_hex(3)}", f"crit-cat-{secrets.token_hex(3)}"
    db = SessionLocal()
    try:
        for w in (ws, cat):
            db.add(Workspace(id=w, name=w))
        db.flush()
        installer.install(db, ws, ["it"])
        installer.install(db, cat, ["core-objects"])
        db.flush()
        model = Asset(uid=str(uuid.uuid4()), workspace_id=cat, key=f"{cat}-PM-1", name="Dell PowerEdge R650",
                      type="Product Model", schema_uid=asset_types.type_uid(cat, "Product Model"), is_global=True,
                      attributes={})
        vendor = Asset(uid=str(uuid.uuid4()), workspace_id=cat, key=f"{cat}-V-1", name="Dell", type="Vendor",
                       schema_uid=asset_types.type_uid(cat, "Vendor"), is_global=True, attributes={})
        db.add_all([model, vendor])
        db.flush()
        server = db.get(Schema, asset_types.type_uid(ws, "Server"))
        assert check_attributes(db, server, {"product_model": model.uid}, ws, Asset) == []
        assert any("correct type" in v for v in check_attributes(db, server, {"product_model": vendor.uid}, ws, Asset))
    finally:
        db.rollback()
        from app.ledger.audit import allow_purge
        allow_purge(db)
        for w in (ws, cat):
            x = db.get(Workspace, w)
            if x is not None:
                db.delete(x)
        db.commit()
        db.close()


def test_an_it_unit_is_not_asked_the_plants_fields_and_its_network_identity_is_kept_one_way():
    from app.models.asset import Asset
    from app.services.attribute_validation import check_attributes
    ws = f"crit-{secrets.token_hex(3)}"
    db = SessionLocal()
    try:
        db.add(Workspace(id=ws, name=ws))
        db.flush()
        installer.install(db, ws, ["it", "accelerator"])
        db.flush()
        switch = db.get(Schema, asset_types.type_uid(ws, "Switch"))
        offered = {a["key"]: a for a in effective_attributes(db, switch, offered=True)}
        assert not {"argus_facility", "argus_system", "argus_subsystem", "pbs_code", "wbs_code"} & set(offered)
        assert "faulty" not in {o["id"] for o in offered["condition"]["options"]}             # Lifecycle says it
        camera = {a["key"] for a in effective_attributes(db, db.get(Schema, asset_types.type_uid(ws, "Camera")), offered=True)}
        assert {"argus_facility", "pbs_code"} <= camera                                     # the plant keeps them
        # Every field stays a valid one: a switch imported with a Facility keeps it.
        assert {"argus_facility", "pbs_code"} <= {a["key"] for a in effective_attributes(db, switch)}
        values = {"mac": "AABB.CCDD.EEFF", "ip": " 10.1.2.3 ", "hostname": "SW-Core-01", "fqdn": "sw-core-01.lnf.infn.it."}
        assert check_attributes(db, switch, values, ws, Asset) == []
        assert values == {"mac": "AA:BB:CC:DD:EE:FF", "ip": "10.1.2.3", "hostname": "sw-core-01",
                          "fqdn": "sw-core-01.lnf.infn.it"}
        problems = check_attributes(db, switch, {"ip": "10.1.2", "mac": "aabb", "management_url": "idrac"}, ws, Asset)
        assert len(problems) == 3 and any("IP address" in p for p in problems)
    finally:
        _drop(db, ws)


def test_a_unit_placed_in_a_room_is_located_in_it():
    import uuid
    from app.models.asset import Asset
    from app.services import indoor
    ws = f"crit-{secrets.token_hex(3)}"
    db = SessionLocal()
    try:
        db.add(Workspace(id=ws, name=ws))
        db.flush()
        installer.install(db, ws, ["it"])
        db.flush()
        def rec(type_, name):
            a = Asset(uid=str(uuid.uuid4()), workspace_id=ws, schema_uid=asset_types.type_uid(ws, type_),
                      key=f"{ws}-{name}", name=name, type=type_, attributes={})
            db.add(a)
            db.flush()
            return a
        room, server = rec("Area", "CED"), rec("Server", "srv-web-01")
        indoor.place(db, server, place_uid=room.uid, actor="t")
        db.flush()
        db.refresh(server)
        assert server.attributes.get("argus_location") == room.key
    finally:
        _drop(db, ws)
