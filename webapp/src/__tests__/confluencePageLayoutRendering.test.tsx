// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MarkdownView } from "../components/MarkdownView";

vi.mock("../components/AuthenticatedImage", () => ({
  AuthenticatedImage: ({ uid, alt, className }: { uid: string; alt: string; className?: string }) =>
    <img data-attachment={uid} alt={alt} className={className} />,
}));
afterEach(cleanup);
const view = (body: string) => render(<MemoryRouter><MarkdownView markdown={body} /></MemoryRouter>);

test("imported layout preserves image-caption association and Markdown in columns", () => {
  const body = '<div class="argus-confluence-layout argus-confluence-layout-two_equal">\n\n'
    + '<div class="argus-confluence-layout-cell">\n\n'
    + '<div class="argus-confluence-image argus-rich-w-496px argus-rich-align-center"><img src="/v1/attachments/existing-image" alt="Virtual cathode" /></div>\n\n'
    + '<p class="argus-confluence-rich-node argus-rich-align-center">VIRTUAL CATHODE</p>\n\n</div>\n\n'
    + '<div class="argus-confluence-layout-cell">\n\n## Details\n\n**Important** context.\n\n</div>\n\n</div>';
  const { container } = view(body);
  const grid = container.querySelector<HTMLElement>(".argus-confluence-layout")!;
  expect(grid.style.display).toBe("grid");
  expect(grid.children).toHaveLength(2);
  const image = grid.children[0].querySelector<HTMLElement>(".argus-confluence-image")!;
  expect(image.style.width).toBe("496px");
  expect(image.style.maxWidth).toBe("100%");
  expect(image.style.marginLeft).toBe("auto");
  expect(image.querySelector("img")).toHaveAttribute("data-attachment", "existing-image");
  expect(grid.children[0].textContent).toContain("VIRTUAL CATHODE");
  expect(grid.children[1].querySelector("h2")?.textContent).toBe("Details");
  expect(grid.children[1].querySelector("strong")?.textContent).toBe("Important");
});

test("layout classes do not enable source CSS or active content", () => {
  const { container } = view('<div class="argus-confluence-image argus-rich-w-9999px" style="position:fixed" onclick="bad()"><script>bad()</script><img src="javascript:bad()" /></div>');
  expect(container.querySelector("script")).toBeNull();
  expect(container.querySelector("[onclick]")).toBeNull();
  expect(container.querySelector<HTMLElement>("div.argus-confluence-image")?.style.position).toBe("");
  expect(container.querySelector("img")?.getAttribute("src") ?? "").not.toContain("javascript:");
});
