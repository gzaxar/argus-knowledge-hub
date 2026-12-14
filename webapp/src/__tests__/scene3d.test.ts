import { describe, expect, it } from "vitest";
import type { PlanSceneView } from "../api/client";
import { BEAM_Y, DESK, floorSlabs, planPointOf, turned, RACK, U_M, anchors, arc, deskParts, drawnRelations, elementParts, pipeSegments, relationColour, turnOf, unitBox } from "../lib/scene3d";

const v = {
  metres_per_px: 0.1,
  items: [
    { uid: "rk", key: "RK", name: "Rack", type: "Rack", x: 100, y: 50, layer: "racks", tickets: 0, activities: 0 },
    { uid: "ups", key: "UPS", name: "UPS", type: "UPS", x: 300, y: 50, layer: "fixed", tickets: 0, activities: 0 },
  ],
  units: [
    { uid: "srv", key: null, name: "Server", type: "Server", rack_uid: "rk", start_u: 10, height_u: 2, face: "front", kind: "device" },
    { uid: "pdu", key: null, name: "PDU", type: "PDU", rack_uid: "rk", start_u: null, height_u: 0, face: "rear", kind: "zero_u" },
  ],
  outlines: [], routes: [],
  relations: [{ from: "ups", to: "srv", type: "powers" }, { from: "srv", to: "ups", type: "monitors" }, { from: "ups", to: "rk", type: "powers" }],
} as unknown as PlanSceneView;

describe("the 3D view's geometry", () => {
  it("puts a unit at its units in its rack, on its face", () => {
    const b = unitBox(v.units[0]);
    expect(b.h).toBeCloseTo(2 * U_M);
    expect(b.y).toBeCloseTo(RACK.base + 9 * U_M + U_M);      // U10–U11: nine units up, then half its height
    expect(b.dz).toBeLessThan(0);                             // the front
    expect(unitBox(v.units[1]).dz).toBeGreaterThan(0);        // a 0U strip on the rear
  });

  it("anchors relations on records in metres, and units inside their rack", () => {
    const at = anchors(v);
    expect(at.get("ups")![0]).toBeCloseTo(30);
    const srv = at.get("srv")!;
    expect(srv[0]).toBeCloseTo(10);
    expect(srv[2]).toBeLessThan(5);
  });

  it("anchors a room drawn on the plan at its middle, and a drawn room with no record not at all", () => {
    const at = anchors({ ...v, drawn_rooms: [
      { uid: "room", key: "R", name: "Server room", type: "Room", layer: "places", points: [[20, 20], [140, 20], [140, 100], [20, 100]] },
      { uid: null, key: null, name: "UPS room", type: "Room", layer: "places", points: [[200, 20], [260, 20], [260, 80], [200, 80]] },
    ] } as PlanSceneView);
    expect(at.get("room")![0]).toBeCloseTo(8);
    expect(at.get("room")![2]).toBeCloseTo(6);
    expect([...at.keys()]).not.toContain(null);
  });

  it("raises a record placed on an upper floor, and the units of its rack with it", () => {
    const up = { ...v, items: v.items.map((i) => (i.uid === "rk" ? { ...i, floor_m: 4 } : i)) } as PlanSceneView;
    const at = anchors(up);
    expect(at.get("rk")![1]).toBeCloseTo(anchors(v).get("rk")![1] + 4);
    expect(at.get("srv")![1]).toBeCloseTo(anchors(v).get("srv")![1] + 4);
  });

  it("draws an arc between the ends, higher when they are farther apart", () => {
    const near = arc([0, 1, 0], [1, 1, 0]);
    const far = arc([0, 1, 0], [20, 1, 0]);
    expect(near[0]).toEqual([0, 1, 0]);
    expect(far[far.length - 1]).toEqual([20, 1, 0]);
    expect(Math.max(...far.map((p) => p[1]))).toBeGreaterThan(Math.max(...near.map((p) => p[1])));
  });

  it("keeps the relation types chosen, and with a record selected only its own", () => {
    expect(drawnRelations(v, new Set(["powers"]), null, true)).toHaveLength(2);
    expect(drawnRelations(v, new Set(["powers", "monitors"]), "srv", true)).toHaveLength(2);
    expect(drawnRelations(v, new Set(["powers", "monitors"]), "srv", false)).toHaveLength(3);
    expect(relationColour("powers")).toBe(relationColour("powers"));
  });
});

describe("a workstation in 3D", () => {
  const ws = { uid: "w1", key: "LNF-1", name: "plelico001", type: "Workstation" };
  const mon = (n: number) => ({ uid: `m${n}`, key: null, name: `Monitor ${n}`, type: "IT Peripheral", kind: "monitor" });

  it("is a desk with its four monitors two by two at the back, facing the person", () => {
    const parts = deskParts({ ...ws, peripherals: [mon(1), mon(2), mon(3), mon(4)] });
    const screens = parts.filter((p) => p.part === "screen");
    expect(screens.map((s) => s.uid)).toEqual(["m1", "m2", "m3", "m4"]);
    expect(new Set(screens.map((s) => s.x)).size).toBe(2);              // two columns
    expect(new Set(screens.map((s) => s.y)).size).toBe(2);              // two rows
    expect(screens.every((s) => s.z < 0 && s.y > DESK.top)).toBe(true); // at the back, above the top
    expect(parts.find((p) => p.part === "computer")?.uid).toBe("w1");   // the computer is the workstation
  });

  it("shows one screen standing for the workstation when no monitor is said, and a printer at the end", () => {
    const parts = deskParts({ ...ws, peripherals: [{ uid: "p", key: null, name: "Printer", type: "IT Peripheral", kind: "printer" }] });
    expect(parts.filter((p) => p.part === "screen").map((s) => s.uid)).toEqual(["w1"]);
    expect(parts.find((p) => p.part === "printer")?.x).toBeLessThan(0);
  });

  it("turns clockwise on the plan as seen from above", () => {
    expect(turnOf(90)).toBeCloseTo(-Math.PI / 2);
    expect(turnOf(undefined)).toBeCloseTo(0);
  });
});

describe("the beamline in 3D", () => {
  it("draws each kind as its simple shape, its own length along the beam, at the beam's height", () => {
    const cavity = elementParts("cavity", 2.8)[0];
    expect(cavity.round && cavity.d === 2.8 && cavity.y === BEAM_Y).toBe(true);
    expect(elementParts("quadrupole", null)[0].d).toBe(0.15);           // a usual length when none is said
    expect(elementParts("screen", null).map((p) => p.part)).toEqual(["screen", "actuator"]);
    expect(elementParts("something", 0.5)[0].part).toBe("element");
  });

  it("joins the elements with the pipe in the order of s, not across a gap", () => {
    const at = (x: number): [number, number, number] => [x, BEAM_Y, 0];
    const segs = pipeSegments([{ s: 2, at: at(2) }, { s: 0, at: at(0) }, { s: 1, at: at(1) }, { s: 20, at: at(20) }]);
    expect(segs).toEqual([[at(0), at(1)], [at(1), at(2)]]);
  });
});

describe("an upper floor", () => {
  it("gets a slab under what stands on it, unless a room is drawn at that height", () => {
    const items = [{ at: [10, 5] as [number, number], floor: 4 }, { at: [14, 7] as [number, number], floor: 4 },
                   { at: [0, 0] as [number, number], floor: 0 }];
    expect(floorSlabs(items, [])).toEqual([{ floor: 4, x0: 9, x1: 15, z0: 4, z1: 8 }]);
    expect(floorSlabs(items, [4])).toEqual([]);
  });
});

describe("moving a record in 3D", () => {
  it("takes the point of the plan under the floor, kept on the plan, and turns by steps", () => {
    const v = { metres_per_px: 0.05, width_px: 400, height_px: 200 };
    expect(planPointOf(v, 5, 2.5)).toEqual({ x: 100, y: 50 });
    expect(planPointOf(v, -3, 50)).toEqual({ x: 0, y: 200 });
    expect(turned(350, 15)).toBe(5);
    expect(turned(undefined, -15)).toBe(345);
    expect(turned(90, 180)).toBe(270);
  });
});
