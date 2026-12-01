/** Display hints only: identifying a PDF never changes its URL or how it is opened. */
export function isPdfFile({ filename, mimeType, href }: {
  filename?: string | null;
  mimeType?: string | null;
  href?: string | null;
}): boolean {
  // In-page navigation is not a file, even when its heading ends in .pdf.
  if (href?.startsWith("#")) return false;
  if (mimeType?.split(";", 1)[0].trim().toLowerCase() === "application/pdf") return true;
  if (filename && /\.pdf$/i.test(filename.trim())) return true;
  if (!href) return false;
  try {
    const url = new URL(href, "https://argus.invalid");
    if (!/^https?:$/.test(url.protocol)) return false;
    return /\.pdf$/i.test(decodeURIComponent(url.pathname));
  } catch {
    return false;
  }
}
