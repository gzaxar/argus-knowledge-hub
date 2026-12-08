import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AssetDescription } from "../components/assets/AssetDescription";
describe("imported Jira descriptions",()=>{
  it("renders HTML as formatted content instead of literal markup",()=>{
    const {container}=render(<AssetDescription value={'<div class="created-with-ak-editor content-wrapper"><p>Camera <strong>setup</strong></p></div>'}/>);
    expect(screen.getByText("setup").tagName).toBe("STRONG");expect(container.textContent).not.toContain("<div");
  });
  it("keeps long and multiline descriptions while sanitizing active markup",()=>{
    const body='<p>'+"Long description ".repeat(40)+'</p>\n<script>alert(1)</script><img src="x" onerror="alert(1)"><a href="javascript:alert(1)">unsafe</a>';
    const {container}=render(<AssetDescription value={body}/>);
    expect(container.textContent).toContain("Long description");expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("[onerror]")).toBeNull();expect(screen.getByText("unsafe")).not.toHaveAttribute("href","javascript:alert(1)");
  });
});
