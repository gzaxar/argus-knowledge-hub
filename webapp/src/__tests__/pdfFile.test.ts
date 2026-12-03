import { describe, expect, it } from "vitest";
import { isPdfFile } from "../lib/pdfFile";

describe("PDF file display hints", () => {
  it.each([
    { filename: "manual.pdf" },
    { filename: "MANUAL.PDF " },
    { mimeType: "application/pdf", filename: "download" },
    { mimeType: "Application/PDF; charset=binary" },
    { href: "https://example.invalid/manual.pdf?download=1#page=2" },
    { href: "/files/manual.PDF" },
    { href: "https://example.invalid/files/manual%2Epdf" },
    { filename: "4UHV_Controller_User_Manual.pdf", href: "/v1/attachments/synthetic-file" },
  ])("recognizes %j", (hints) => expect(isPdfFile(hints)).toBe(true));

  it.each([
    {},
    { filename: "drawing.png", mimeType: "image/png" },
    { filename: "manual.pdf.txt" },
    { href: "/documents/pdf-reference" },
    { href: "https://example.invalid/?name=manual.pdf" },
    { href: "https://manual.pdf/" },
    { href: "https://example.invalid/not%ZZ.pdf" },
    { href: "javascript:manual.pdf" },
    { href: "mailto:manual.pdf" },
    { href: "#manual.pdf", filename: "manual.pdf" },
    { filename: "Open manual", href: "/v1/attachments/synthetic-file" },
  ])("does not invent a PDF type for %j", (hints) => expect(isPdfFile(hints)).toBe(false));
});
