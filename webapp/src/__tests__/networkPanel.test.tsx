import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assetsApi, intakeApi, schemasApi } from "../api/client";
import type { AppSchema, Asset } from "../api/types";
import { AssetForm } from "../pages/assets/Form";
import { renderWith } from "../test/render";

afterEach(() => vi.restoreAllMocks());

const attr = (key: string, name: string, extra = {}) => ({ key, name, type: "string", ...extra });
const SWITCH = {
  uid: "ws:switch", name: "Switch", workspace_id: "ws", applies_to: "objects", is_concrete: true, is_global: false,
  parent_schema_uid: null, metadata: {}, version: 1, icon_uid: null, description: null, created_at: "", updated_at: "",
  attributes: [attr("product_model", "Product model", { type: "reference", referenceType: "Product Model" }),
               attr("hostname", "Hostname"), attr("fqdn", "FQDN"), attr("ip", "IP address (primary)"), attr("mac", "MAC address"),
               attr("management_url", "Management URL"), attr("is_managed", "Managed", { type: "boolean" })],
} as unknown as AppSchema;
const MODEL = { uid: "m1", name: "Cisco C9200", type: "Product Model", attributes: { components: JSON.stringify({
  interfaces: [{ name: "Gi1/0/1", type: "1000base-t" }, { name: "Mgmt0", type: "1000base-t", mgmt_only: true }] }) } } as unknown as Asset;
const cache = { '["me"]': { auth_type: "oidc", is_admin: true }, '["ai-status"]': { validated: false } };

function setup() {
  vi.spyOn(schemasApi, "list").mockResolvedValue([SWITCH]);
  vi.spyOn(intakeApi, "guide").mockResolvedValue({ kind: "asset", ready: true, checks: [], steps: [], next: null,
    network_port: { offered: true, port_type_uid: "ws:port", address_type_uid: "ws:address" } } as never);
  vi.spyOn(assetsApi, "get").mockResolvedValue(MODEL);
  const create = vi.spyOn(assetsApi, "create").mockResolvedValue({ uid: "new" } as never);
  renderWith(<Routes><Route path="/assets/new" element={<AssetForm />} /></Routes>,
             { path: "/assets/new?schema_uid=ws:switch", cache });
  return create;
}

describe("a switch's network, asked once", () => {
  it("keeps the MAC and the address as its own fields and records the port and the address from them", async () => {
    const create = setup();
    const panel = await screen.findByTestId("network-panel");
    expect(screen.getAllByText("MAC address")).toHaveLength(1);                    // not twice
    fireEvent.change(screen.getByPlaceholderText("aa:bb:cc:dd:ee:ff"), { target: { value: "00:30:53:37:86:28" } });
    fireEvent.change(screen.getByPlaceholderText("10.1.2.3"), { target: { value: "10.1.2.3" } });
    fireEvent.change(screen.getByPlaceholderText("srv-web-01"), { target: { value: "sw-core-01" } });
    expect(panel).toHaveTextContent("the MAC on its port eth0");
    expect(panel).toHaveTextContent("the address 10.1.2.3 · sw-core-01 in the network registry");
    fireEvent.change(screen.getAllByRole("textbox")[1], { target: { value: "sw-core-01" } });           // the name
    fireEvent.click(screen.getByRole("button", { name: /Save asset/ }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    const body = create.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(body.attributes).toMatchObject({ mac: "00:30:53:37:86:28", ip: "10.1.2.3", hostname: "sw-core-01" });
    expect(body.ports).toEqual([expect.objectContaining({ port_label: "eth0", mac: "00:30:53:37:86:28", port_role: "management" })]);
    expect(body.addresses).toEqual([{ ip: "10.1.2.3", hostname: "sw-core-01" }]);
  });

  it("asks an unmanaged switch only its MAC", async () => {
    setup();
    await screen.findByTestId("network-panel");
    const box = screen.getByText("Managed").closest("div")!.querySelector("input")!;
    fireEvent.click(box);                                                        // ticked, then unticked
    fireEvent.click(box);
    await waitFor(() => expect(screen.queryByPlaceholderText("10.1.2.3")).toBeNull());
    expect(screen.getByPlaceholderText("aa:bb:cc:dd:ee:ff")).toBeInTheDocument();
  });
});
