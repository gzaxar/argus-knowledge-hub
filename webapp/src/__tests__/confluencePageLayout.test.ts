import { expect, test } from "vitest";
import { confluencePageLayoutStyle } from "../lib/confluencePageLayout";

test("explicit layout types use bounded columns", () => {
  for (const kind of ["two_equal", "three_equal", "two_left_sidebar", "two_right_sidebar", "three_with_sidebars"]) {
    const style = confluencePageLayoutStyle(`argus-confluence-layout argus-confluence-layout-${kind}`);
    expect(style?.display).toBe("grid");
    expect(style?.gridTemplateColumns).toContain("minmax(0,");
  }
  expect(confluencePageLayoutStyle("argus-confluence-layout argus-confluence-layout-unknown")).toBeUndefined();
});
test("image dimensions and centering stay within the parent", () => {
  expect(confluencePageLayoutStyle("argus-confluence-image argus-rich-w-496px argus-rich-align-center")).toEqual({
    width: "496px", maxWidth: "100%", minWidth: 0, marginLeft: "auto", marginRight: "auto",
  });
});
test("invalid width tokens cannot set styles", () => {
  for (const width of ["0px", "4097px", "9000px", "50pct", "1;position:fixed"]) {
    expect(confluencePageLayoutStyle(`argus-confluence-image argus-rich-w-${width}`)?.width).toBe("fit-content");
  }
});
test("image alignment and cell minimum width", () => {
  expect(confluencePageLayoutStyle("argus-confluence-image argus-rich-align-right")?.marginLeft).toBe("auto");
  expect(confluencePageLayoutStyle("argus-confluence-image argus-rich-align-left")?.marginLeft).toBe(0);
  expect(confluencePageLayoutStyle("argus-confluence-layout-cell")?.minWidth).toBe(0);
});
test("ordinary panels and rich tables retain their existing handling", () => {
  expect(confluencePageLayoutStyle("argus-confluence-panel argus-confluence-panel-bg-deebff")).toBeUndefined();
  expect(confluencePageLayoutStyle("argus-confluence-rich-table")).toBeUndefined();
});
