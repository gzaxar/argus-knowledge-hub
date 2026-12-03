import { describe, expect, it } from "vitest";
import { valuesFromModel } from "../lib/modelPorts";

const cisco = {
  vendor: "Cisco", model_code: "8011-12G12X4Y-A", rack_units: 1, airflow: "right-to-left", firmware_version: "7.9",
  datasheet_url: "https://example", eol_date: "2030-01-01",
  components: JSON.stringify({
    console_ports: [{ name: "con0", type: "rj-45" }],
    interfaces: [
      ...Array.from({ length: 40 }, (_, i) => ({ name: `Gi0/0/0/${i}`, type: "1000base-x-sfp" })),
      { name: "MgmtEth0/RP0/CPU0/0", type: "1000base-t", mgmt_only: true },
      { name: "Bundle-Ether1", type: "lag" },
    ],
  }),
};

describe("what a unit takes from its Product model", () => {
  it("counts its data ports, says it is managed, and copies what every unit of the model shares", () => {
    const keys = new Set(["n_ports", "is_managed", "supports_poe", "rack_units", "airflow", "firmware_version", "serial"]);
    expect(valuesFromModel(cisco, keys)).toEqual({ n_ports: 40, is_managed: true, rack_units: 1, airflow: "right-to-left" });
  });

  it("says it supplies PoE only when a port powers others, and gives nothing for fields the type does not have", () => {
    const poe = { components: { interfaces: [{ name: "ge1", type: "1000base-t", poe_mode: "pse", poe_type: "type2-ieee802.3at" },
                                             { name: "ge2", type: "1000base-t" }] } };
    expect(valuesFromModel(poe, new Set(["n_ports", "supports_poe", "is_managed"]))).toEqual({ n_ports: 2, supports_poe: true });
    expect(valuesFromModel(cisco, new Set(["name", "flow_rate"]))).toEqual({});
    expect(valuesFromModel({ components: "not json" }, new Set(["n_ports"]))).toEqual({});
  });
});
