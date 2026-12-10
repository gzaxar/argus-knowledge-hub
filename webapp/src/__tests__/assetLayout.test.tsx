import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assetsApi, schemasApi, workspacesApi } from "../api/client";
import type { Asset } from "../api/types";
import { AssetSearch, picturesMatter } from "../pages/assets/Search";
import { renderWith } from "../test/render";

const schema = (uid: string, name: string, parent: string | null = null) =>
  ({ uid, name, parent_schema_uid: parent, applies_to: "objects", attributes: [] });
const SCHEMAS = [schema("item", "Item"), schema("loc", "Location", "item"), schema("rack", "Rack", "loc"),
                 schema("eq", "Asset", "item"), schema("srv", "Server", "eq"), schema("cam", "Camera", "eq")];
const record = (name: string, schema_uid: string, type: string) => ({
  uid: name, workspace_id: "w", schema_uid, key: `W-${name}`, name, type, avatar_icon_uid: null, attributes: {},
  inbound_relations: [], outbound_relations: [], is_global: false, record_status: "Active", deleted_at: null,
  created_at: "2026-12-10T00:00:00Z", updated_at: "2026-12-10T00:00:00Z",
}) as Asset;

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(assetsApi, "list").mockResolvedValue([record("srv-web-01", "srv", "Server"), record("Armadio A1", "rack", "Rack")]);
  vi.spyOn(schemasApi, "list").mockResolvedValue(SCHEMAS as never);
  vi.spyOn(workspacesApi, "listMine").mockResolvedValue([]);
});
afterEach(() => vi.restoreAllMocks());

const pressed = async () => {
  const group = await screen.findByRole("group", { name: "Asset presentation" });
  await screen.findAllByText(/srv-web-01|Armadio A1/);
  return [...group.querySelectorAll("button")].find((b) => b.getAttribute("aria-pressed") === "true")?.textContent;
};

describe("Table or Details on the Assets page", () => {
  it("starts in Details for types where pictures matter, in Table for the others", async () => {
    expect(picturesMatter(SCHEMAS[2], SCHEMAS)).toBe(true);        // a rack is a place
    expect(picturesMatter(SCHEMAS[5], SCHEMAS)).toBe(true);        // a camera
    expect(picturesMatter(SCHEMAS[4], SCHEMAS)).toBe(false);       // a server
    expect(picturesMatter(undefined, SCHEMAS)).toBe(false);        // every type at once
    renderWith(<AssetSearch />, { path: "/assets?type=rack" });
    expect(await pressed()).toBe("Details");
  });

  it("starts in Table for a server, and for the whole list", async () => {
    renderWith(<AssetSearch />, { path: "/assets?type=srv" });
    expect(await pressed()).toBe("Table");
  });

  it("remembers the person's last choice for that type", async () => {
    const first = renderWith(<AssetSearch />, { path: "/assets?type=srv" });
    expect(await pressed()).toBe("Table");
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(await pressed()).toBe("Details");
    expect(localStorage.getItem("argus.layout.assets.srv")).toBe("details");
    first.unmount();
    renderWith(<AssetSearch />, { path: "/assets?type=srv" });           // another visit, no layout in the address
    expect(await pressed()).toBe("Details");
  });

  it("the address wins over the remembered choice", async () => {
    localStorage.setItem("argus.layout.assets.rack", "details");
    renderWith(<AssetSearch />, { path: "/assets?type=rack&layout=table" });
    expect(await pressed()).toBe("Table");
  });
});
