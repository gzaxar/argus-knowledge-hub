import L from "leaflet";
import { describe, expect, it, vi } from "vitest";
import "../lib/leafletFocus";

describe("a map pressed in a panel that scrolls", () => {
  it("takes the keyboard without scrolling the panel (the plan moved under the click: points saved ~90 px off)", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const map = L.map(el, { crs: L.CRS.Simple, center: [0, 0], zoom: 0 });
    const focus = vi.spyOn(el, "focus");
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    map.remove();
  });
});
