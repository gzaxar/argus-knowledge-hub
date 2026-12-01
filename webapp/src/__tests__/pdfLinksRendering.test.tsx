import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, test } from "vitest";
import { MarkdownView } from "../components/MarkdownView";
import { PdfFileName } from "../components/PdfFileName";

const view = (markdown: string) => render(<MemoryRouter><MarkdownView markdown={markdown} /></MemoryRouter>);

test("a PDF attachment keeps its filename and authenticated attachment-page navigation", () => {
  const { container } = render(<MemoryRouter initialEntries={["/"]}><Routes>
    <Route path="/" element={<MarkdownView markdown="[**manual.pdf**](/v1/attachments/synthetic-file)" />} />
    <Route path="/attachments/:uid" element={<p>Attachment reader</p>} />
  </Routes></MemoryRouter>);
  const link = screen.getByRole("link", { name: "manual.pdf" });
  expect(link).toHaveAttribute("href", "/attachments/synthetic-file");
  expect(link).not.toHaveAttribute("target");
  const icon = container.querySelector(".argus-pdf-icon")!;
  expect(icon).toHaveAttribute("aria-hidden", "true");
  expect(icon).toHaveAttribute("focusable", "false");
  expect(link.querySelector("strong")).toHaveTextContent("manual.pdf");
  fireEvent.click(link);
  expect(screen.getByText("Attachment reader")).toBeInTheDocument();
});

test("external PDF URLs keep their query, fragment and external-link behavior", () => {
  const url = "https://example.invalid/manual.PDF?download=1#page=2";
  const { container } = view(`[Open manual](${url})`);
  const link = screen.getByRole("link", { name: "Open manual" });
  expect(link).toHaveAttribute("href", url);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noreferrer");
  expect(container.querySelectorAll(".argus-pdf-icon")).toHaveLength(1);
});

test("formatted and raw-HTML filenames are recognized without adding duplicate icons", () => {
  const { container } = view('[`a.pdf`](/attachments/a)\n\n<a href="/v1/attachments/b"><strong>b.PDF</strong></a>');
  expect(container.querySelectorAll(".argus-pdf-icon")).toHaveLength(2);
  expect(screen.getByRole("link", { name: "a.pdf" })).toHaveAttribute("href", "/attachments/a");
  expect(screen.getByRole("link", { name: "b.PDF" })).toHaveAttribute("href", "/attachments/b");
});

test("ordinary links, page anchors and unknown attachment types remain ordinary", () => {
  const { container } = view('[Web](https://example.invalid/)\n\n[image.png](/v1/attachments/image)\n\n[Open](/v1/attachments/unknown)\n\n[manual.pdf](#manual.pdf)');
  expect(container.querySelectorAll(".argus-pdf-icon")).toHaveLength(0);
  expect(screen.getByRole("link", { name: "image.png" })).toHaveAttribute("href", "/attachments/image");
  expect(screen.getByRole("link", { name: "manual.pdf" })).toHaveAttribute("href", "#manual.pdf");
});

test("PDF detection does not weaken raw-HTML sanitization", () => {
  const { container } = view('<a href="/v1/attachments/file" onclick="alert(1)">file.pdf</a><script>alert(1)</script><iframe src="https://example.invalid"></iframe>');
  const link = screen.getByRole("link", { name: "file.pdf" });
  expect(link).not.toHaveAttribute("onclick");
  expect(container.querySelector("script, iframe")).toBeNull();
  expect(container.querySelectorAll("svg")).toHaveLength(1);
});

test("manual entries retain one bullet per device with the PDF inside its own list item", () => {
  const md = '### Manuals\n\n' + Array.from({ length: 4 }, (_, i) => `- **Device ${i + 1}**\n\n  [manual-${i + 1}.pdf](/v1/attachments/file-${i + 1})`).join('\n\n');
  const { container } = view(md);
  const items = container.querySelectorAll("li");
  expect(items).toHaveLength(4);
  items.forEach((item, i) => {
    expect(item.querySelector("strong")).toHaveTextContent(`Device ${i + 1}`);
    expect(item.querySelector("a")).toHaveAttribute("href", `/attachments/file-${i + 1}`);
    expect(item.querySelectorAll(".argus-pdf-icon")).toHaveLength(1);
  });
});

test("shared file labels use available MIME metadata without changing their accessible name", () => {
  const { container } = render(<><button><PdfFileName filename="Download layout" mimeType="application/pdf" /></button><PdfFileName filename="notes.txt" mimeType="text/plain" /></>);
  expect(screen.getByRole("button", { name: "Download layout" })).toBeInTheDocument();
  expect(container.querySelectorAll(".argus-pdf-icon")).toHaveLength(1);
  expect(container).toHaveTextContent("notes.txt");
});
