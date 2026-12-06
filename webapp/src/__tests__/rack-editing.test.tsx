import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RackFace } from "../components/RackElevation";
import { Typed } from "../pages/racks/RackEditor";
import type { RackElevationView } from "../api/client";

const view: RackElevationView = {
  rack: { uid: "r", key: "R-1", name: "Rack 1", units: 10, workspace_id: "ws" },
  mountings: [
    { uid: "m1", kind: "shelf", start_u: 3, height_u: 2, top_u: 4, face: "front", shelf_uid: null, label: "VPCON01 / VPCON02",
      note: null, source: "manual", evidence: null, asset: null, since: "2026-11-14T10:00:00Z" },
  ],
  free: { front: [], rear: [] },
  used_units: { front: 2, rear: 0 },
  problems: [],
};

// jsdom has no PointerEvent: without it a pointer event carries no coordinates.
if (!("PointerEvent" in window)) (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = class extends MouseEvent {};

// A row is 22px under a 2px border, U10 at the top: the middle of unit u is at y = 2 + (10 - u) * 22 + 11.
const yOf = (u: number) => 2 + (10 - u) * 22 + 11;

describe("editing a rack (what R_COR_08 showed)", () => {
  afterEach(() => vi.restoreAllMocks());

  const drag = (fromU: number, toU: number) => {
    const onDrop = vi.fn();
    const { container } = render(<RackFace view={view} face="front" onDrop={onDrop} />);
    const face = container.querySelector<HTMLElement>("[data-rack-face]")!;
    face.getBoundingClientRect = () => ({ top: 0, left: 0, right: 500, bottom: 224, width: 500, height: 224, x: 0, y: 0, toJSON: () => ({}) });
    document.elementFromPoint = () => face;
    fireEvent.pointerDown(screen.getByTitle(/VPCON01/), { clientX: 50, clientY: yOf(fromU), button: 0 });
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 50, clientY: yOf(toU) }));
    window.dispatchEvent(new MouseEvent("pointerup", { clientX: 50, clientY: yOf(toU) }));
    return onDrop;
  };

  it("lands a block as it was held: taken by its top unit and moved up one, it moves up one", () => {
    expect(drag(4, 5)).toHaveBeenCalledWith("m1", 4, "front");
  });

  it("moves a block by a single unit, and dropped where it was, does not move it", () => {
    expect(drag(3, 2)).toHaveBeenCalledWith("m1", 2, "front");
    cleanup();
    expect(drag(4, 4)).not.toHaveBeenCalled();
  });

  it("takes a number in a field only when it is done, not at each key", () => {
    const done = vi.fn();
    render(<Typed type="number" value="15" onDone={done} aria-label="First unit" />);
    const field = screen.getByLabelText("First unit");
    fireEvent.change(field, { target: { value: "1" } });
    fireEvent.change(field, { target: { value: "11" } });
    expect(done).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: "Enter" });
    expect(done).toHaveBeenCalledWith("11");
  });

  it("shows what stands on a shelf side by side, left to right, each opening on its own", async () => {
    await new Promise((r) => setTimeout(r, 0));                  // a drag just before holds clicks back for a tick
    const unit = (uid: string, name: string) => ({ uid, kind: "device" as const, start_u: null, height_u: 0, top_u: null, face: "front" as const,
      shelf_uid: "m1", label: null, note: null, source: "manual", evidence: null, since: "2026-11-14T10:00:00Z",
      asset: { uid: `a-${uid}`, key: null, name, type: "Vacuum Controller" } });
    const shelf = { ...view, mountings: [...view.mountings, unit("c1", "VPCON01"), unit("c2", "VPCON02")] };
    const pick = vi.fn();
    const { container } = render(<RackFace view={shelf} face="front" onSelect={pick} />);
    const slots = [...container.querySelectorAll("[data-on-shelf]")];
    expect(slots.map((s) => s.textContent)).toEqual(["VPCON01", "VPCON02"]);
    fireEvent.click(slots[1]);
    expect(pick).toHaveBeenCalledWith(expect.objectContaining({ uid: "c2" }));
    expect(pick).toHaveBeenCalledTimes(1);                       // not the shelf too
  });
});
