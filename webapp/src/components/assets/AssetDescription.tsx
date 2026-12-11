import { MarkdownView } from "../MarkdownView";
/** Source HTML goes through the same sanitizer as documents; never inject it directly. */
export function AssetDescription({ value }: { value: unknown }) {
  return typeof value === "string" && value.trim()
    ? <MarkdownView markdown={value} className="mb-4" /> : null;
}
