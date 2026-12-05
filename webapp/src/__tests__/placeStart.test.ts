import { describe, expect, it } from "vitest";
import type { AssetLocationView } from "../api/client";
import { placeStart } from "../components/IndoorCard";

const base = { uid: "b", locatable: true, map_layer: "places", hidden: false, location: null, route: null, outline: null,
               derived: null, history: [], observations: [] };

describe("where a plan's map starts", () => {
  it("is the plan's place: its position (a building in Măgurele, not the lab the map used to open on)", () => {
    const l = { ...base, location: { geometry: { type: "Point", coordinates: [26.050534, 44.349731] } } } as unknown as AssetLocationView;
    expect(placeStart(l)).toEqual([[44.349731, 26.050534]]);
  });
  it("is the place it is in when it has no position of its own", () => {
    const l = { ...base, derived: { from: "place", latitude: 44.35, longitude: 26.05, accuracy_m: null, plan: null, via: null,
                                    outline: null } } as unknown as AssetLocationView;
    expect(placeStart(l)).toEqual([[44.35, 26.05]]);
  });
  it("is nowhere in particular when nothing is known", () => {
    expect(placeStart({ ...base } as unknown as AssetLocationView)).toEqual([]);
    expect(placeStart(undefined)).toEqual([]);
  });
});
