import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { indoorApi, placesApi } from "../api/client";
import { IndoorCard } from "../components/IndoorCard";
import { renderWith } from "../test/render";

// The maps are Leaflet: here each shape says what it would draw.
vi.mock("react-leaflet", () => {
  const Box = ({ children }: { children?: React.ReactNode }) => <div data-testid="map">{children}</div>;
  const Nothing = () => null;
  const Polygon = ({ positions, ...rest }: { positions: unknown[]; "data-testid"?: string }) =>
    <span data-testid={rest["data-testid"] ?? "polygon"}>{positions.length} corners</span>;
  return { MapContainer: Box, TileLayer: Nothing, CircleMarker: Nothing, Polygon, Polyline: Nothing, GeoJSON: Nothing,
           Tooltip: Nothing, ImageOverlay: Nothing,
           useMap: () => ({ fitBounds: () => undefined, setView: () => undefined, getContainer: () => document.body }),
           useMapEvents: () => null };
});
vi.mock("../components/PlanView", () => ({
  PlanView: () => <div data-testid="plan" />, usePlanImage: () => ({ data: null }), NorthArrow: () => null,
}));

afterEach(() => vi.restoreAllMocks());

const outline = { type: "Polygon", coordinates: [[[12.6963, 41.8227], [12.6974, 41.8227], [12.6974, 41.8221],
                                                    [12.6963, 41.8221], [12.6963, 41.8227]]] };

describe("placing a building's plan on the map", () => {
  it("draws the building's outline, whose corners are the points to click", async () => {
    vi.spyOn(placesApi, "location").mockResolvedValue(
      { uid: "ced", locatable: true, hidden: false, map_layer: "places", location: null, route: null,
        outline: { geometry: outline } } as never);
    vi.spyOn(indoorApi, "indoors").mockResolvedValue(
      { uid: "ced", placement: null, in: [], contents: [], history: [], spot: null } as never);
    vi.spyOn(indoorApi, "levels").mockResolvedValue({ levels: [], plans: [
      { uid: "pl", name: "CED — piano terra", place: { uid: "ced", name: "Edificio CED" }, level: null, width_px: 600,
        height_px: 500, mime_type: "image/svg+xml", source_kind: "drawn", source_filename: null, control_points: [],
        transform: null, residual_m: null, corners: null }] } as never);
    renderWith(<IndoorCard uid="ced" editable />);
    fireEvent.click(await screen.findByRole("button", { name: "place on the map" }));
    expect(await screen.findByTestId("plan-placer-outline")).toHaveTextContent("5 corners");
  });
});
