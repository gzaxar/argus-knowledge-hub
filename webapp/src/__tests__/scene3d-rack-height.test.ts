import { describe, expect, it } from "vitest";
import type { PlanLayerItem, PlanSceneView, PlanSceneUnit } from "../api/client";
import { RACK, U_M, anchors, bodyOf, rackHeight, unitBox } from "../lib/scene3d";

const item = (units: number) => ({ uid: "rack", key: "R", name: "Rack", type: "Rack",
  layer: "racks", x: 10, y: 20, floor_m: 4, tickets: 0, activities: 0,
  rack: { units, holds: 1, mounted: true } } as PlanLayerItem);
const zero = { uid: "pdu", rack_uid: "rack", start_u: null, height_u: 0, face: "rear", kind: "zero_u" } as PlanSceneUnit;

describe("rack capacities in the 3D view", () => {
  it.each([12, 24, 42, 48])("draws a %iU cabinet from its own capacity", (units) => {
    const b = bodyOf(item(units));
    expect(b.h).toBeCloseTo(units * U_M + 0.1);
    expect(b.y).toBeCloseTo(RACK.base + b.h / 2);
    expect(b.w).toBe(RACK.w);
  });
  it.each([undefined, null, 0, -1, 101, 12.5, NaN, Infinity, "12"])("keeps the previous schematic size for invalid/missing capacity %s", (units) => {
    expect(rackHeight(units as number)).toBe(RACK.h);
  });
  it("keeps units without a U position inside a short cabinet and anchors them at that height", () => {
    const rack = item(12), h = bodyOf(rack).h, pdu = unitBox(zero, h);
    expect(pdu.y - pdu.h / 2).toBeGreaterThanOrEqual(RACK.base - 1e-10);
    expect(pdu.y + pdu.h / 2).toBeLessThanOrEqual(RACK.base + h + 1e-10);
    const v = { metres_per_px: 0.1, items: [rack], units: [zero], outlines: [], routes: [] } as unknown as PlanSceneView;
    expect(anchors(v).get("rack")![1]).toBeCloseTo(rack.floor_m! + RACK.base + h / 2);
    expect(anchors(v).get("pdu")![1]).toBeCloseTo(rack.floor_m! + pdu.y);
  });
  it("keeps U12 at the same physical height regardless of total rack capacity", () => {
    const unit = { ...zero, start_u: 12, height_u: 1, kind: "device" } as PlanSceneUnit;
    expect(unitBox(unit, rackHeight(12)).y).toBeCloseTo(RACK.base + 11.5 * U_M);
    expect(unitBox(unit, rackHeight(12))).toEqual(unitBox(unit, rackHeight(42)));
  });
});
