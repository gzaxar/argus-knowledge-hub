import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assetsApi, intakeApi, schemasApi } from "../api/client";
import type { AppSchema, Asset } from "../api/types";
import { AssetForm } from "../pages/assets/Form";
import { renderWith } from "../test/render";

afterEach(() => vi.restoreAllMocks());

const SWITCH = {
  uid: "ws:switch", name: "Switch", workspace_id: "ws", applies_to: "objects", is_concrete: true, is_global: false,
  parent_schema_uid: null, metadata: {}, version: 1, icon_uid: null, description: null, created_at: "", updated_at: "",
  attributes: [
    { key: "serial", name: "Serial number", type: "string" },
    { key: "n_ports", name: "Number of ports", type: "integer" },
    { key: "is_managed", name: "Managed", type: "boolean" },
    { key: "product_model", name: "Product model", type: "reference", referenceType: "Product Model", referenceSchemaUid: "pm" },
  ],
} as unknown as AppSchema;
const MODEL = {
  uid: "m1", key: "PM-0132", name: "Cisco 8011-12G12X4Y-A", type: "Product Model", workspace_id: "acc", schema_uid: "pm",
  is_global: true, created_at: "", updated_at: "",
  attributes: { vendor: "Cisco", components: JSON.stringify({ console_ports: [{ name: "con0", type: "rj-45" }],
    interfaces: [...Array.from({ length: 40 }, (_, i) => ({ name: `Gi${i}`, type: "1000base-x-sfp" })),
                 { name: "Mgmt", type: "1000base-t", mgmt_only: true }] }) },
} as unknown as Asset;
const cache = { '["me"]': { auth_type: "oidc", is_admin: true }, '["ai-status"]': { validated: true, has_vision: true },
                '["intake-status"]': {} };

describe("a unit of a Product model", () => {
  it("shows the Product model first and, once the model is chosen, takes its number of ports and managed", async () => {
    vi.spyOn(schemasApi, "list").mockResolvedValue([SWITCH]);
    vi.spyOn(intakeApi, "guide").mockResolvedValue({ kind: "asset", ready: false, checks: [], steps: [], next: null });
    vi.spyOn(assetsApi, "get").mockResolvedValue(MODEL);
    vi.spyOn(intakeApi, "assist").mockResolvedValue({
      run_id: "r", dropped: [], hypotheses: [], message: null, guide: {} as never,
      fields: { "attributes.product_model": { value: "m1", label: "Cisco 8011-12G12X4Y-A", confidence: 0.9 } },
    } as never);
    renderWith(<Routes><Route path="/assets/new" element={<AssetForm />} /></Routes>,
               { path: "/assets/new?schema_uid=ws:switch", cache });
    const labels = await screen.findAllByText(/^(Serial number|Number of ports|Managed|Product model)$/);
    expect(labels[0]).toHaveTextContent("Product model");                                  // first of its fields
    fireEvent.change(screen.getByTestId("guided-describe"), { target: { value: "a Cisco 8011 router" } });
    fireEvent.click(screen.getByTestId("guided-fill"));
    fireEvent.click(await screen.findByText("Use all in empty fields"));
    expect(await screen.findByTestId("from-model")).toHaveTextContent("From Cisco 8011-12G12X4Y-A: Number of ports, Managed");
    await waitFor(() => expect(screen.getByDisplayValue("40")).toBeInTheDocument());
  });
});
