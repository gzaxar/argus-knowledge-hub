import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { AppSchema, SchemaAttribute } from "../api/types";
import { AttributeInput } from "../components/AttributeInput";
import { effectiveAttributes } from "../lib/schemaAttributes";

const CRIT: SchemaAttribute = {
  key: "argus_criticality", name: "Criticality", type: "enumeration",
  options: [
    { id: "safety", value: "Safety-critical", not_for: ["IT Equipment"] },
    { id: "mission_critical", value: "Mission-critical", not_for: ["IT Equipment"] },
    { id: "degrades_service", value: "Degrades service" },
    { id: "service_critical", value: "Service-critical", for: ["IT Equipment"] },
    { id: "beam_critical", value: "Beam-critical" },
  ],
} as SchemaAttribute;
const s = (uid: string, name: string, parent: string | null, attributes: SchemaAttribute[] = []) =>
  ({ uid, name, parent_schema_uid: parent, attributes }) as unknown as AppSchema;
const ALL = [s("item", "Item", null, [CRIT]), s("ite", "IT Equipment", "item"), s("nd", "Network Device", "ite"),
             s("sw", "Switch", "nd"), s("pump", "Vacuum Pump", "item")];
const crit = (uid: string) => effectiveAttributes(ALL.find((x) => x.uid === uid), ALL).find((a) => a.key === "argus_criticality")!;
const offered = () => screen.getAllByRole("option").map((o) => o.textContent);

describe("a Criticality in the words of the type's domain", () => {
  it("offers a switch IT's words and a pump the plant's, beam-critical to both", () => {
    const { unmount } = render(<AttributeInput attribute={crit("sw")} value="" onChange={() => {}} />);
    expect(offered()).toEqual(["—", "Degrades service", "Service-critical", "Beam-critical"]);
    unmount();
    render(<AttributeInput attribute={crit("pump")} value="" onChange={() => {}} />);
    expect(offered()).toEqual(["—", "Safety-critical", "Mission-critical", "Degrades service", "Beam-critical"]);
  });

  it("still shows what a switch was recorded as before", () => {
    render(<AttributeInput attribute={crit("sw")} value="Mission-critical" onChange={() => {}} />);
    expect(screen.getByRole("combobox")).toHaveValue("Mission-critical");
    expect(offered()).toContain("Mission-critical");
    expect(offered()).not.toContain("Safety-critical");
  });
});
