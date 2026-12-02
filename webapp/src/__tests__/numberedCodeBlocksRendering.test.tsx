// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MarkdownView } from "../components/MarkdownView";

afterEach(cleanup);
const view = (markdown: string) => render(<MemoryRouter><MarkdownView markdown={markdown} /></MemoryRouter>);

test.each(["", "bash", "text"])("fenced code (%s) keeps executable text separate from its gutter", (language) => {
  const command = 'export KUBECONFIG=/example/admin.conf\n\necho "$KUBECONFIG"\n';
  const { container } = view("```" + language + "\n" + command + "```");
  const pre = container.querySelector("pre")!;
  const gutter = container.querySelector<HTMLElement>(".argus-code-line-numbers")!;
  expect(pre.textContent).toBe(command);
  expect(pre.querySelector("code")?.textContent).toBe(command);
  expect(gutter.textContent).toBe("1\n2\n3");
  expect(gutter).toHaveAttribute("aria-hidden", "true");
  expect(gutter.style.userSelect).toBe("none");
  expect(gutter.style.pointerEvents).toBe("none");
  expect(pre.contains(gutter)).toBe(false);
  expect(pre.style.lineHeight).toBe(gutter.style.lineHeight);
  expect(pre.style.whiteSpace).toBe("pre");
  expect(pre.classList.contains("overflow-x-auto")).toBe(true);
});

test("each block restarts at one and inline code has no gutter", () => {
  const { container } = view('Inline `kubectl`.\n\n```bash\nfirst\nsecond\n```\n\n```\nthird\n```');
  const gutters = container.querySelectorAll(".argus-code-line-numbers");
  expect(Array.from(gutters, (node) => node.textContent)).toEqual(["1\n2", "1"]);
  expect(container.querySelector("p code")?.textContent).toBe("kubectl");
});

test("unlabelled block code never triggers inline asset linking", () => {
  const codeLink = vi.fn(() => "/assets/example");
  const { container } = render(<MemoryRouter><MarkdownView markdown={'```\nDEVICE\n```'} codeLink={codeLink} /></MemoryRouter>);
  expect(codeLink).not.toHaveBeenCalled();
  expect(container.querySelector("pre a")).toBeNull();
  expect(container.querySelector("pre code")?.textContent).toBe("DEVICE\n");
});

test("raw HTML code inside a rich cell keeps its text, numbering and cell colour", () => {
  const node = "argus-confluence-rich-node";
  const { container } = view(`<table class="${node} argus-confluence-rich-table"><tr><td class="${node} argus-rich-bg-deebff"><pre><code>first\nsecond\n</code></pre></td></tr></table>`);
  expect(container.querySelector("pre code")?.textContent).toBe("first\nsecond\n");
  expect(container.querySelector(".argus-code-line-numbers")?.textContent).toBe("1\n2");
  expect(container.querySelector("td")?.style.backgroundColor).toBe("rgb(222, 235, 255)");
});

test("numbering does not enable active HTML or unsafe links", () => {
  const { container } = view('<script>alert(1)</script><pre onclick="bad()"><code>&lt;script&gt;literal&lt;/script&gt;\n</code></pre>');
  expect(container.querySelector("script")).toBeNull();
  expect(container.querySelector("[onclick]")).toBeNull();
  expect(container.querySelector("pre code")?.textContent).toBe("<script>literal</script>\n");
});
