import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { AppSchema } from "../api/types";
import { SchemaForm } from "../pages/schemas/Form";
import { renderWith } from "../test/render";

const schema = (uid: string, name: string, parent: string | null, attributes: AppSchema["attributes"]) =>
  ({ uid, name, parent_schema_uid: parent, attributes, applies_to: "objects", is_concrete: true, is_global: false,
     workspace_id: "w" }) as unknown as AppSchema;
const SCHEMAS = [
  schema("asset", "Asset", null, [{ name: "Serial number", key: "serial", type: "string" }]),
  schema("net", "Network Device", "asset", [{ name: "IP address", key: "ip", type: "string", required: true }]),
  schema("sw", "Switch", "net", [{ name: "Number of ports", key: "ports", type: "integer" },
                                 { name: "Serial number", key: "serial", type: "string" },
                                 { name: "PBS code", key: "pbs", type: "string", hidden: true }]),
];
const cache = { '["schemas"]': SCHEMAS, '["me"]': { workspace_id: "w" }, '["attribute-checks"]': [] };

describe("a new type under Switch", () => {
  it("shows what it inherits, from which type, before anything is added", () => {
    renderWith(<SchemaForm />, { path: "/schemas/new?parent=sw", cache });
    const box = screen.getByRole("region", { name: "Inherited attributes" });
    expect(box).toHaveTextContent("Inherited from Switch (3)");
    expect(box).toHaveTextContent(/from Switch.*Number of ports.*Serial number.*from Network Device.*IP address.*required/);
    expect(within(box).queryByText(/PBS code/)).toBeNull();               // not asked of a switch
    expect(within(box).queryByText(/from Asset/)).toBeNull();             // Switch's serial number wins
  });

  it("says when an attribute added replaces an inherited one", () => {
    renderWith(<SchemaForm />, { path: "/schemas/new?parent=sw", cache });
    fireEvent.click(screen.getByRole("button", { name: "+ Add attribute" }));
    fireEvent.change(screen.getByPlaceholderText("Name"), { target: { value: "ip address" } });
    expect(screen.getByRole("note")).toHaveTextContent("Network Device already gives this type “IP address”");
  });

  it("shows nothing inherited for a root type", () => {
    renderWith(<SchemaForm />, { path: "/schemas/new", cache });
    expect(screen.queryByRole("region", { name: "Inherited attributes" })).toBeNull();
  });
});
