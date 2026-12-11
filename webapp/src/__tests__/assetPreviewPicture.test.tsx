import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { attachmentsApi, indoorApi, racksApi } from "../api/client";
import type { RackElevationView } from "../api/client";
import type { Asset } from "../api/types";
import { AssetPreviewPicture } from "../components/assets/AssetPicture";
import { renderWith } from "../test/render";

vi.mock("../components/AuthenticatedImage", () => ({ AuthenticatedImage: ({ alt }: { alt: string }) => <img alt={alt} /> }));
vi.mock("../components/PlanView", () => ({ usePlanImage: (uid: string) => ({ data: `blob:${uid}`, isError: false }) }));
vi.mock("../components/RackElevation", () => ({ RackElevation: ({ view }: { view: RackElevationView }) =>
  <p>{view.mountings.length} mounted</p> }));

afterEach(() => vi.restoreAllMocks());

const asset = (over: Partial<Asset>) => ({ uid: "u1", key: "K-1", name: "Thing", type: "Device", schema_uid: "s",
  attributes: {}, avatar_icon_uid: null, ...over }) as unknown as Asset;
const noPlans = () => vi.spyOn(indoorApi, "levels").mockResolvedValue({ levels: [], plans: [] });

describe("the picture in an object's preview", () => {
  it("is the object's own picture first, without asking for anything else", () => {
    const levels = noPlans();
    renderWith(<AssetPreviewPicture asset={asset({ avatar_icon_uid: "pic" })} />);
    expect(screen.getByRole("img", { name: "Thing" })).toBeInTheDocument();
    expect(levels).not.toHaveBeenCalled();
  });

  it("is a place's floor plan", async () => {
    vi.spyOn(indoorApi, "levels").mockResolvedValue({ levels: [], plans: [
      { uid: "p1", name: "ELI-NP areas", place: { uid: "u1", name: "AB1" } } as never] });
    const files = vi.spyOn(attachmentsApi, "list").mockResolvedValue([]);
    renderWith(<AssetPreviewPicture asset={asset({ name: "AB1", type: "Area" })} />);
    expect(await screen.findByRole("img", { name: "Floor plan ELI-NP areas" })).toHaveAttribute("src", "blob:p1");
    expect(files).not.toHaveBeenCalled();
  });

  it("is, for a room with no plan of its own, its building's plan with its point marked", async () => {
    noPlans();
    vi.spyOn(indoorApi, "indoors").mockResolvedValue({ uid: "u1", placement: null, contents: [], history: [],
      in: [{ uid: "b1", key: "B-1", name: "Edificio CED", type: "Building" }],
      spot: { plan: { uid: "p9", name: "CED — piano terra", width_px: 400, height_px: 200 }, x: 100, y: 50,
              level: null, via: null, path: [] } });
    const files = vi.spyOn(attachmentsApi, "list").mockResolvedValue([]);
    renderWith(<AssetPreviewPicture asset={asset({ name: "Sala server", type: "Area" })} />);
    expect(await screen.findByRole("img", { name: "Floor plan CED — piano terra" })).toHaveAttribute("src", "blob:p9");
    const dot = screen.getByRole("img", { name: "Sala server on the plan" });
    expect(dot).toHaveStyle({ left: "25%", top: "25%" });
    expect(screen.getByRole("link", { name: "Edificio CED" })).toHaveAttribute("href", "/assets/b1");
    expect(files).not.toHaveBeenCalled();
  });

  it("is what a rack holds", async () => {
    vi.spyOn(racksApi, "get").mockResolvedValue({ mountings: [{ uid: "m" }, { uid: "n" }], problems: [] } as never);
    renderWith(<AssetPreviewPicture asset={asset({ type: "Rack" })} />);
    expect(await screen.findByText("2 mounted")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "open the rack" })).toHaveAttribute("href", "/racks/u1");
  });

  it("is otherwise the first picture among its attachments, not a manual", async () => {
    noPlans();
    vi.spyOn(attachmentsApi, "list").mockResolvedValue([
      { uid: "a1", filename: "manual.pdf", mime_type: "application/pdf" },
      { uid: "a2", filename: "front.jpg", mime_type: "image/jpeg" }] as never);
    renderWith(<AssetPreviewPicture asset={asset({})} />);
    expect(await screen.findByRole("img", { name: "front.jpg" })).toBeInTheDocument();
  });

  it("is nothing at all when there is none, not an empty box", async () => {
    noPlans();
    const files = vi.spyOn(attachmentsApi, "list").mockResolvedValue([]);
    const { container } = renderWith(<AssetPreviewPicture asset={asset({})} />);
    await waitFor(() => expect(files).toHaveBeenCalled());
    await waitFor(() => expect(container.querySelector("figure, img, [aria-label]")).toBeNull());
  });
});
