"""What a floor plan shows, layer by layer, drawn by ARGUS over the plan's own drawing (docs/plan-layers.md).

The uploaded drawing is the **base**: walls, rooms, doors, what the architect drew. ARGUS never writes on it.
Everything that comes from the records is drawn over it, in layers a person turns on and off:

- **places** — rooms and technical rooms (their outlines, where a plan is placed on the map) and accesses (doors,
  gates): on by default;
- **beamline** — the beamline components placed on the plan: on;
- **racks** — one point per rack, whatever it holds; opening it shows its elevation: on;
- **fixed** — the main fixed plant: klystrons, modulators, chillers, switchboards, UPS, air handling units…: on;
- **devices** — every other record placed on the plan: off;
- **paths** — routes crossing the plan (cables, pipes, fibres): off;
- **zones** — radiation, fire and access zones: off;
- **tickets** — open tickets on what is shown (a rack counts those of what it holds): off;
- **activities** — activities planned or under way, from yesterday to the next 30 days: off.

A unit mounted in a rack, or `located in` one, is not a point of its own: it is in its rack, which says how many
units it holds. Routes and outlines are shown only on a plan placed on the map (their coordinates are turned into
the plan's pixels); outlines that cover the whole plan (its building, the site) are left out.
"""
from __future__ import annotations

from datetime import timedelta
from typing import Callable, Optional

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.models.asset import Asset, Relation
from app.models.indoor import FloorPlan, IndoorPlacement
from app.models.issue import Issue
from app.models.rack import RackMounting
from app.models.schema import Schema
from app.services import indoor, spatial
from app.services.racks import RACK_TYPES, units_of
from app.services.visibility import reachable_in, site_clause

LAYERS = [
    ("places", "Rooms and accesses", True),
    ("beamline", "Beamline", True),
    ("racks", "Racks", True),
    ("fixed", "Main fixed plant", True),
    ("devices", "Other devices", False),
    ("paths", "Cables and pipes", False),
    ("zones", "Zones", False),
    ("tickets", "Open tickets", False),
    ("activities", "Activities", False),
]

ACCESS_TYPES = {"Door", "Gate", "Hatch", "Emergency Exit", "Access Door", "Shielding Door"}
BEAMLINE_TYPES = {"Beamline Component", "Waveguide Section", "Shielding Element", "Survey Reference Point",
                  "Beam Dump", "Undulator", "Collimator"}
FIXED_TYPES = {
    "Klystron", "Modulator", "RF Station", "Chiller", "Heat Exchanger", "Water Pump", "Tank", "Air Handling Unit",
    "HVAC Equipment", "Switchboard", "Distribution Panel", "Transformer", "UPS", "Generator", "Air Compressor",
    "Laser System", "Cooling Tower", "Electronics Crate", "Power Distribution Unit", "Fan Coil Unit",
}
CLOSED_TICKETS = {"resolved", "closed"}


# Rooms and the places that hold them: on the plan, with the accesses, under "Rooms and accesses" — not among the
# other devices (an ELI-NP area placed on the plan showed as a device).
ROOM_TYPES = {"Location", "Room", "Area", "Hall", "Building", "Floor", "Storage", "Storage Location", "Technical Room"}
DEFAULT_STOREY_M = 4.0          # a floor's height when its floors say nothing of their elevation


def layer_of(asset: Asset) -> str:
    t = asset.type or ""
    if t in RACK_TYPES:
        return "racks"
    if t in ACCESS_TYPES or t in ROOM_TYPES:
        return "places"
    if t in BEAMLINE_TYPES:
        return "beamline"
    if t in FIXED_TYPES:
        return "fixed"
    return "devices"


def outline_layer(asset: Asset) -> str:
    t = (asset.type or "").lower()
    return "zones" if "zone" in t or t.endswith(" area") and t != "area" else "places"


def _inside(pt: tuple[float, float], ring: list[tuple[float, float]]) -> bool:
    x, y = pt
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / ((y2 - y1) or 1e-12) + x1:
            hit = not hit
    return hit


def _rack_holdings(db: Session, rack_uids: set[str]) -> dict[str, set[str]]:
    """Per rack, the units it holds: mounted in it, or `located in` it, or placed inside it."""
    held: dict[str, set[str]] = {r: set() for r in rack_uids}
    if not rack_uids:
        return held
    for rack, unit in db.execute(select(RackMounting.rack_uid, RackMounting.asset_uid).where(
            RackMounting.rack_uid.in_(rack_uids), RackMounting.state == "confirmed",
            RackMounting.asset_uid.is_not(None))):
        held[rack].add(unit)
    for unit, rack in db.execute(select(Relation.from_asset_uid, Relation.to_asset_uid).where(
            Relation.to_asset_uid.in_(rack_uids), Relation.relation_type == "located in")):
        held[rack].add(unit)
    for unit, rack in db.execute(select(IndoorPlacement.asset_uid, IndoorPlacement.place_uid).where(
            IndoorPlacement.place_uid.in_(rack_uids), IndoorPlacement.state == "confirmed")):
        held[rack].add(unit)
    return held


def _in_some_rack(db: Session, uids: set[str]) -> set[str]:
    """Which of these records are in a rack, by whichever way it was said."""
    if not uids:
        return set()
    out = set(db.scalars(select(RackMounting.asset_uid).where(RackMounting.asset_uid.in_(uids),
                                                              RackMounting.state == "confirmed")))
    out |= set(db.scalars(select(Relation.from_asset_uid).join(Asset, Asset.uid == Relation.to_asset_uid).where(
        Relation.from_asset_uid.in_(uids), Relation.relation_type == "located in", Asset.type.in_(RACK_TYPES))))
    out |= set(db.scalars(select(IndoorPlacement.asset_uid).join(Asset, Asset.uid == IndoorPlacement.place_uid).where(
        IndoorPlacement.asset_uid.in_(uids), IndoorPlacement.state == "confirmed", Asset.type.in_(RACK_TYPES))))
    return out


def _shapes(db: Session, plan: FloorPlan, may: Callable[[Asset], bool]) -> tuple[list[dict], list[dict]]:
    """(outlines, routes) crossing a plan placed on the map, in the plan's pixels."""
    if not plan.transform:
        return [], []
    w, h, t = plan.width_px, plan.height_px, plan.transform
    corners = indoor.corners(plan) or []
    lons, lats = [c[0] for c in corners], [c[1] for c in corners]
    bbox = (min(lons), min(lats), max(lons), max(lats))
    own = {plan.place_uid} | {c.uid for c in indoor.containers(db, plan.place_uid)}
    box = [(0.0, 0.0), (w, 0.0), (w, h), (0.0, h)]
    outlines, routes = [], []
    # Only what the plan's workspace reaches is looked for: the same spot may hold other workspaces' copies (an
    # imported demo twice), and they must not use up the limit before this workspace's own are found.
    reach = or_(Asset.workspace_id == plan.workspace_id, Asset.is_global.is_(True), site_clause(plan.workspace_id))
    for asset, f in spatial.within(db, and_(Asset.deleted_at.is_(None), reach), bbox, limit=500):
        if f.role not in ("outline", "route") or asset.uid in own or not may(asset):
            continue
        if not reachable_in(asset, plan.workspace_id):
            continue                         # another workspace's record at the same spot (a copy, a neighbour)
        if plan.level_uid and f.role == "outline":
            # A room of another floor of the same building lies over this plan on the map, not on this floor.
            where = indoor.current(db, asset.uid)
            if where is not None and where.level_uid and where.level_uid != plan.level_uid:
                continue
        g = spatial.geojson(f.geometry)
        if f.role == "outline" and g.get("type") == "Polygon":
            ring = [indoor.to_plan(t, lon, lat) for lon, lat, *_ in g["coordinates"][0]]
            if len(ring) > 1 and ring[0] == ring[-1]:
                ring = ring[:-1]
            if len(ring) < 3 or all(_inside(c, ring) for c in box):
                continue
            here = indoor.current(db, asset.uid)
            outlines.append({"uid": asset.uid, "key": asset.key, "name": asset.name, "type": asset.type,
                             "layer": outline_layer(asset), "points": [[round(x, 1), round(y, 1)] for x, y in ring],
                             # The floor it is on: a room of the first floor stands on its floor, not on the ground.
                             "floor_m": floor_height(db, here.level_uid) if here else 0.0})
        elif f.role == "route" and g.get("type") == "LineString":
            line = [indoor.to_plan(t, lon, lat) for lon, lat, *_ in g["coordinates"]]
            routes.append({"uid": asset.uid, "key": asset.key, "name": asset.name, "type": asset.type,
                           "layer": "paths", "points": [[round(x, 1), round(y, 1)] for x, y in line]})
    return outlines, routes


class _Moved:
    """A placement on an inner plan, as it falls on this one: its point, its facing and its floor."""

    def __init__(self, x: float, y: float, rotation: Optional[float], level_uid: Optional[str], plan_name: str):
        self.plan_x, self.plan_y, self.rotation_deg, self.level_uid, self.plan_name = x, y, rotation, level_uid, plan_name


def _from_inner_plans(db: Session, plan: FloorPlan) -> list[tuple[Asset, "_Moved"]]:
    """The records placed on the plans of places inside this plan's place (a room of the building, a hall of the
    site), and those placed in this plan's place on the plan of a place around it (a room's racks on the building's
    plan), each at the point of this plan where it is — through the map, both plans being placed on it — and facing
    the same way in the world. Nothing when this plan is not placed on the map."""
    if not plan.transform:
        return []
    north_here = indoor.north_deg(plan) or 0.0
    out: list[tuple[Asset, _Moved]] = []
    others = db.scalars(select(FloorPlan).where(FloorPlan.uid != plan.uid, FloorPlan.transform.is_not(None),
                                                FloorPlan.workspace_id == plan.workspace_id))
    for other in others:
        if other.place_uid == plan.place_uid:
            continue
        inside = plan.place_uid in {c.uid for c in indoor.containers(db, other.place_uid)}
        # The other way round: on the building's plan, what was placed in this room (its racks).
        around = not inside and other.place_uid in {c.uid for c in indoor.containers(db, plan.place_uid)}
        if not (inside or around):
            continue
        north_there = indoor.north_deg(other) or 0.0
        for a, p in indoor.on_plan(db, other.uid):
            if around and not (p.place_uid == plan.place_uid or
                               plan.place_uid in {c.uid for c in indoor.containers(db, a.uid)}):
                continue
            lon, lat = indoor.to_lonlat(other.transform, p.plan_x, p.plan_y)
            x, y = indoor.to_plan(plan.transform, lon, lat)
            if not (0 <= x <= plan.width_px and 0 <= y <= plan.height_px):
                continue
            turn = None if p.rotation_deg is None else round((p.rotation_deg - north_there + north_here) % 360, 1)
            out.append((a, _Moved(round(x, 1), round(y, 1), turn, p.level_uid, other.name)))
    return out


def floor_height(db: Session, level_uid: Optional[str]) -> float:
    """How high above the plan's ground a record placed on this floor stands, in metres: the floor's own elevation,
    else its order times a storey (a plan of the whole building holds the first floor's modulators too)."""
    if not level_uid:
        return 0.0
    from app.models.indoor import PlaceLevel
    level = db.get(PlaceLevel, level_uid)
    if level is None:
        return 0.0
    if level.elevation_m is not None:
        return float(level.elevation_m)
    return float(level.ordinal or 0) * DEFAULT_STOREY_M


def layers(db: Session, plan: FloorPlan, may: Callable[[Asset], bool], *, may_read_tickets: Callable[[str], bool],
           activities_of: Optional[Callable[[], list]] = None) -> dict:
    """The plan and what it shows, layer by layer (the module's description)."""
    placed = [(a, p) for a, p in indoor.on_plan(db, plan.uid) if may(a)]
    # What stands on the plan of a room inside this plan's place (a control room's desks on its own plan, the linac on
    # the accelerator hall's) is shown here too, where it is: both plans are placed on the map.
    inner = [(a, p) for a, p in _from_inner_plans(db, plan) if may(a)]
    placed += inner
    shown_from = {a.uid: p.plan_name for a, p in inner}
    uids = {a.uid for a, _ in placed}
    in_rack = _in_some_rack(db, uids)
    racks = {a.uid for a, _ in placed if a.type in RACK_TYPES}
    held = _rack_holdings(db, racks)
    visible_held = {r: {u for u in units if (x := db.get(Asset, u)) is not None and x.deleted_at is None and may(x)}
                    for r, units in held.items()}
    owner = {u: r for r, units in visible_held.items() for u in units}

    items = []
    for a, p in placed:
        if a.uid in in_rack and a.type not in RACK_TYPES:
            continue
        layer = layer_of(a)
        if layer == "devices" and BEAM_ROOT in _lineage(db, a):
            layer = "beamline"                   # a magnet, a cavity, a BPM: what the beam passes through
        item = {"uid": a.uid, "key": a.key, "name": a.name, "type": a.type, "x": p.plan_x, "y": p.plan_y,
                "layer": layer, "tickets": 0, "activities": 0, "floor_m": floor_height(db, p.level_uid),
                "rotation": p.rotation_deg or 0}
        if a.uid in shown_from:
            item["on_plan"] = shown_from[a.uid]          # placed on that room's own plan, shown here where it is
        if a.uid in racks:
            item["rack"] = {"units": units_of(a), "holds": len(visible_held.get(a.uid, ())),
                            "mounted": db.scalar(select(RackMounting.uid).where(
                                RackMounting.rack_uid == a.uid, RackMounting.state == "confirmed").limit(1)) is not None}
        items.append(item)
    by_uid = {i["uid"]: i for i in items}

    def shown_as(asset_uid: Optional[str]) -> Optional[dict]:
        if not asset_uid:
            return None
        return by_uid.get(asset_uid) or by_uid.get(owner.get(asset_uid, ""))

    counted = set(by_uid) | set(owner)
    tickets = []
    if counted:
        for t in db.scalars(select(Issue).where(Issue.asset_uid.in_(counted), Issue.deleted_at.is_(None),
                                                Issue.state.notin_(CLOSED_TICKETS))):
            target = shown_as(t.asset_uid)
            if target is None or not may_read_tickets(t.workspace_id):
                continue
            target["tickets"] += 1
            tickets.append({"uid": t.uid, "key": t.key, "title": t.title, "state": t.state, "priority": t.priority,
                            "asset_uid": t.asset_uid, "shown_at": target["uid"]})

    activities = []
    for item in (activities_of() if activities_of else []):
        target = shown_as(getattr(item, "asset_uid", None))
        if target is None:
            continue
        target["activities"] += 1
        activities.append({"id": item.id, "title": item.title, "status": item.status,
                           "planned_start": item.planned_start, "asset_uid": item.asset_uid,
                           "shown_at": target["uid"]})

    outlines, routes = _shapes(db, plan, may)
    count = {k: 0 for k, _, _ in LAYERS}
    for i in items:
        count[i["layer"]] += 1
    for s in outlines + routes:
        count[s["layer"]] += 1
    count["tickets"], count["activities"] = len(tickets), len(activities)
    model = indoor._drawing(plan)
    return {**indoor.plan_out(db, plan),
            # A drawing ARGUS made knows its building's walls: routes are drawn inside them, not over the title.
            "building": model["building"] if model else None,
            "layers": [{"id": k, "label": label, "on": on, "count": count[k]} for k, label, on in LAYERS],
            "items": items, "outlines": outlines, "routes": routes, "tickets": tickets, "activities": activities,
            "in_racks": len(owner), "held": owner}


def drawn_over(db: Session, plan: FloorPlan) -> dict:
    """What ARGUS draws over the plan, in its pixels — every point (a rack for what it holds) and every route —
    for a drawing to keep its room labels clear of it (services/plan_drawing.py)."""
    view = layers(db, plan, lambda a: True, may_read_tickets=lambda w: True)
    return {"points": [(i["x"], i["y"]) for i in view["items"] if i["x"] is not None and i["y"] is not None],
            "lines": [r["points"] for r in view["routes"]]}


ACTIVITY_WINDOW = (timedelta(days=-1), timedelta(days=30))


# --------------------------------------------------------------------------- the 3D scene

# Relations that say where or what a record is, not how it works with others: the scene shows those by placing.
NOT_DRAWN = {"located in", "installation of", "installed at", "placed on", "in work package", "supplied by",
             "covered by", "with", "port of", "on segment", "realized by", "instance of", "part of"}
DEFAULT_MPP = 0.1


def metres_per_px(plan: FloorPlan) -> tuple[float, bool]:
    """The plan's scale, from its placement on the map; a tenth of a metre a pixel when it is not placed."""
    import math
    if not plan.transform:
        return DEFAULT_MPP, False
    t = plan.transform
    lon0, lat0 = indoor.to_lonlat(t, 0, 0)
    lon1, lat1 = indoor.to_lonlat(t, 1, 0)
    dx = (lon1 - lon0) * 111_320 * math.cos(math.radians(lat0))
    dy = (lat1 - lat0) * 110_540
    return round(math.hypot(dx, dy), 5) or DEFAULT_MPP, True


def scene(db: Session, plan: FloorPlan, may: Callable[[Asset], bool], *, may_read_tickets: Callable[[str], bool],
          activities_of: Optional[Callable[[], list]] = None) -> dict:
    """The plan's layers, and for a 3D view: its scale, the units in its racks at their units and face, and the
    relations between everything the plan shows (where things are is shown by placing them, not as lines)."""
    view = layers(db, plan, may, may_read_tickets=may_read_tickets, activities_of=activities_of)
    mpp, known = metres_per_px(plan)
    # On a plan ARGUS drew, its rooms stand as glass walls too, from the drawing — a room with an outline on the map
    # is already among the outlines. A room's record is then its walls, not a point of its own in the middle.
    walled = {s["uid"] for s in view["outlines"]}
    drawn_rooms = []
    for r in (indoor._drawing(plan) or {}).get("rooms", []):
        x, y, w, h = r["box"]
        rec = db.get(Asset, r["record"]) if r.get("record") else None
        if rec is not None and (rec.deleted_at is not None or not may(rec)):
            rec = None
        if rec is not None and rec.uid in walled:
            continue
        drawn_rooms.append({"uid": rec.uid if rec else None, "key": rec.key if rec else None,
                            "name": r.get("name") or (rec.name if rec else ""), "type": rec.type if rec else "Room",
                            "layer": "places", "points": [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]})
    as_walls = {d["uid"] for d in drawn_rooms if d["uid"]}
    # A room is its walls, not a block in the middle of it: a room known only by its point has no body in 3D.
    view["items"] = [i for i in view["items"] if i["uid"] not in as_walls and i["type"] not in ROOM_TYPES]
    units = []
    for unit_uid, rack_uid in view["held"].items():
        a = db.get(Asset, unit_uid)
        m = db.scalar(select(RackMounting).where(RackMounting.asset_uid == unit_uid, RackMounting.state == "confirmed",
                                                 RackMounting.rack_uid == rack_uid))
        units.append({"uid": a.uid, "key": a.key, "name": a.name, "type": a.type, "rack_uid": rack_uid,
                      "start_u": m.start_u if m else None, "height_u": m.height_u if m else None,
                      "face": m.face if m else None, "kind": m.kind if m else None})
    shown = {i["uid"] for i in view["items"]} | {u["uid"] for u in units} | \
        {s["uid"] for s in view["outlines"] + view["routes"]} | as_walls
    edges = []
    if shown:
        for r in db.scalars(select(Relation).where(Relation.from_asset_uid.in_(shown), Relation.to_asset_uid.in_(shown),
                                                   Relation.relation_type.notin_(NOT_DRAWN))):
            edges.append({"from": r.from_asset_uid, "to": r.to_asset_uid, "type": r.relation_type})
    for i in view["items"]:
        a = db.get(Asset, i["uid"])
        if a is None:
            continue
        if _is_workstation(db, a):
            i["shape"] = "desk"
            i["peripherals"] = _peripherals(db, a, may)
        elif i["layer"] == "beamline":
            element = _beam_element(db, a)
            if element:
                i["element"] = element
    return {**view, "metres_per_px": mpp, "scale_known": known, "units": units, "relations": edges,
            "drawn_rooms": drawn_rooms}


# --------------------------------------------------------------------------- shapes

DESK_TYPES = {"Workstation"}
BEAM_ROOT = "Beam Element"
# A beam element's kind, for the 3D view's shape: the nearest of its types (or their ancestors) named here.
ELEMENT_KINDS = {"RF Gun": "gun", "Accelerating Structure": "cavity", "Solenoid": "solenoid", "Quadrupole": "quadrupole",
                 "Sextupole": "quadrupole", "Corrector": "corrector", "Dipole": "dipole", "Kicker": "corrector",
                 "Beam Position Monitor": "bpm", "Screen Station": "screen", "Beam Dump": "dump",
                 "Diagnostic Element": "monitor"}
PERIPHERAL_TYPES = {"IT Peripheral"}


def _lineage(db: Session, asset: Asset) -> list[str]:
    names, seen, uid = [], set(), asset.schema_uid
    while uid and uid not in seen:
        seen.add(uid)
        s = db.get(Schema, uid)
        if s is None:
            break
        names.append(s.name)
        uid = s.parent_schema_uid
    return names or [asset.type or ""]


def _is_workstation(db: Session, asset: Asset) -> bool:
    """A console or engineering workstation: shown in 3D as the desk it is used at, with its screens on it."""
    return bool(DESK_TYPES & set(_lineage(db, asset)))


def _peripherals(db: Session, asset: Asset, may: Callable[[Asset], bool]) -> list[dict]:
    """What is attached to a computer (its `attached to` peripherals: monitors, a printer…), for the 3D view to put
    on its desk. Said by the peripheral's Attached to field, or by an `attached to` relation."""
    found: dict[str, Asset] = {}
    for p in db.scalars(select(Asset).where(Asset.attributes["attached_to"].astext == asset.uid,
                                            Asset.deleted_at.is_(None))):
        found[p.uid] = p
    for r in db.scalars(select(Relation).where(Relation.to_asset_uid == asset.uid,
                                               Relation.relation_type == "attached to")):
        p = db.get(Asset, r.from_asset_uid)
        if p is not None and p.deleted_at is None:
            found[p.uid] = p
    out = []
    for p in sorted(found.values(), key=lambda x: (x.key or "", x.name or "")):
        if not may(p) or p.record_status in ("Retired", "Merged"):
            continue
        kind = str((p.attributes or {}).get("peripheral_kind") or "").strip().lower() or "other"
        out.append({"uid": p.uid, "key": p.key, "name": p.name, "type": p.type, "kind": kind})
    return out



def _number(v) -> Optional[float]:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f == f and abs(f) < 1e6 else None


def _beam_element(db: Session, asset: Asset) -> Optional[dict]:
    """What the 3D view needs to draw a beam element as the beamline's own: its kind (a gun, a cavity, a magnet,
    a BPM, a screen…), its length along the beam and its position `s` (its record's *Magnetic/effective length*
    and *s position*), for the pipe to join the elements in their order."""
    lineage = _lineage(db, asset)
    if BEAM_ROOT not in lineage:
        return None
    kind = next((ELEMENT_KINDS[n] for n in lineage if n in ELEMENT_KINDS), "element")
    attrs = asset.attributes or {}
    length = _number(attrs.get("length"))
    return {"kind": kind, "length": length if length and length > 0 else None, "s": _number(attrs.get("s_position"))}
