import { describe, expect, it } from "vitest";
import type { Asset } from "../api/types";
import { assetDisplayName, assetMatches, assetNeedsName, isNetworkAddress, selectedAsset } from "../lib/assetPresentation";
const asset = (extra: Partial<Asset> = {}) => ({ uid: "a", name: "10.16.4.21", key: "NET:eli:10.16.4.21",
  type: "Access Point", attributes: {}, ...extra } as Asset);

describe("asset presentation without changing identity", () => {
  it("uses the source label before a local alias without changing identity", () => {
    const a = asset({ attributes: { argus_display_name: "M1 camera", hostname: "cam1" } });
    const before = JSON.stringify(a);
    expect(assetDisplayName(a)).toBe("10.16.4.21"); expect(JSON.stringify(a)).toBe(before);
  });
  it("retains existing technical names", () => expect(assetDisplayName(asset({ name: "SCN01:CAM01 Camera" }))).toBe("SCN01:CAM01 Camera"));
  it("preserves an IP-only label exactly as in the source", () => expect(assetDisplayName(asset({ attributes: { hostname: "cam1" } }))).toBe("10.16.4.21"));
  it("does not invent a device name from addresses or unstructured metadata", () => {
    const a = asset({ attributes: { hostname: { name: "hidden" }, device_name: ["wrong"], fqdn: "10.0.0.1" } });
    expect(assetNeedsName(a)).toBe(false); expect(assetDisplayName(a)).toBe("10.16.4.21");
    expect(assetNeedsName(asset({ name: "" }))).toBe(true);
    expect(assetDisplayName(asset({ name: "", attributes: { argus_display_name: "Local title" } }))).toBe("Local title");
  });
  it("recognizes IPv4 and IPv6 but does not mistake technical tags for IPs", () => {
    for (const v of ["10.16.4.21", "2001:db8::1", "[2001:db8::1]"]) expect(isNetworkAddress(v)).toBe(true);
    for (const v of ["SCN01:CAM01", "cam.example", "999.0.0.1"]) expect(isNetworkAddress(v)).toBe(false);
  });
  it("searches the display title, source label, address and key", () => {
    const a = asset({ attributes: { argus_display_name: "M1 camera", hostname: "cam-one" } });
    for (const v of ["camera", "10.16.4.21", "NET:eli", "cam-one"]) expect(assetMatches(a, v)).toBe(true);
  });
  it("falls back to the first result after a filter removes the selection", () => {
    const a = asset(), b = asset({ uid: "b" });
    expect(selectedAsset([a, b], "b")).toBe(b);
    expect(selectedAsset([a], "b")).toBe(a);
    expect(selectedAsset([], "b")).toBeNull();
  });
});
