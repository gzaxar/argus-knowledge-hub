// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MarkdownView } from "../components/MarkdownView";
afterEach(cleanup);
const view = (body: string) => render(<MemoryRouter><MarkdownView markdown={body} /></MemoryRouter>);

test("imported details retains summary and formatted body", () => {
  const { container } = view('<details class="argus-confluence-expand"><summary>Resources</summary>\n\n- `signal:one`\n\n</details>');
  const details = container.querySelector("details.argus-confluence-expand")!;
  expect(details).not.toBeNull();
  expect(details.querySelector(":scope > summary")?.textContent).toBe("Resources");
  expect(details.querySelector("code")?.textContent).toBe("signal:one");
  expect(details.hasAttribute("open")).toBe(false);
});

test("imported and ordinary Markdown checkboxes remain disabled document content", () => {
  const { container } = view('- <input type="checkbox" disabled /> First.\n- <input type="checkbox" disabled checked /> Second.\n\n- [x] Third.');
  const boxes = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
  expect(boxes).toHaveLength(3);
  expect(boxes.map(box => box.checked)).toEqual([false, true, true]);
  expect(boxes.every(box => box.disabled)).toBe(true);
  expect(boxes[0].getAttribute("aria-label")).toBe("Incomplete task");
});

test("details support does not retain source events, CSS or active inputs", () => {
  const { container } = view('<details class="argus-confluence-expand" onclick="bad()" style="position:fixed"><summary>Safe</summary><script>bad()</script><input type="text" value="bad" /></details>');
  expect(container.querySelector("script")).toBeNull();
  expect(container.querySelector("[onclick]")).toBeNull();
  expect(container.querySelector("input[type=text]")).toBeNull();
  expect(container.querySelector<HTMLElement>("details")?.style.position ?? "").toBe("");
});
