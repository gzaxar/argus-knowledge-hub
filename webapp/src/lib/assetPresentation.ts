import type { Asset } from "../api/types";

export const DISPLAY_NAME = "argus_display_name";
/** Never turn a reference, a list or arbitrary metadata into a title. */
export function assetText(value: unknown): string {
  return typeof value === "string" && value.length <= 240 && !/[\u0000-\u001f\u007f]/.test(value)
    ? value.trim() : "";
}
export function isNetworkAddress(value: string): boolean {
  const text = value.trim();
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(text)) return text.split(".").every((n) => Number(n) <= 255);
  if (!text.includes(":")) return false;
  try { return new URL(`http://[${text.replace(/^\[|\]$/g, "")}]`).hostname.startsWith("["); }
  catch { return false; }
}
export function assetDisplayName(asset: Pick<Asset, "name" | "type" | "attributes">): string {
  // The stored name is the Jira label on Jira imports. Keep it as supplied,
  // including IP labels; local aliases remain searchable and are not erased.
  if (typeof asset.name === "string" && asset.name.trim()) return asset.name;
  return assetText(asset.attributes?.[DISPLAY_NAME]) || asset.type || "Object";
}
export function assetNeedsName(asset: Pick<Asset, "name" | "type" | "attributes">): boolean {
  return !(typeof asset.name === "string" && asset.name.trim());
}

export function assetMatches(asset: Asset, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return [assetDisplayName(asset), asset.name, asset.key, ...[DISPLAY_NAME, "hostname", "fqdn", "ip", "address", "technical_name", "device_name"]
    .map((key) => assetText(asset.attributes?.[key]))].some((value) => value.toLowerCase().includes(needle));
}
/** An invalid/filtered selection never leaves a blank inspector. */
export function selectedAsset(rows: Asset[], uid: string | null): Asset | null {
  return rows.find((a) => a.uid === uid) ?? rows[0] ?? null;
}
