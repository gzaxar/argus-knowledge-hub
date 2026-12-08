import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { JiraObjectTypeFilter, parseObjectTypes } from "../components/imports/JiraObjectTypeFilter";
import { requireJiraTypeFilter } from "../api/client";
import { addProfile, clearSession } from "../api/session";

describe("Jira type allowlist", () => {
  it("parses explicit names and IDs without introducing a query language", () => {
    expect(parseObjectTypes("Camera, Chiller; Camera\n#12")).toEqual(["Camera", "Chiller", "#12"]);
  });
  it("clearly distinguishes an unrestricted import from Camera only", () => {
    const change = vi.fn(); const { rerender } = render(<JiraObjectTypeFilter value="" onChange={change} />);
    expect(screen.getByRole("status")).toHaveTextContent("No filter");
    fireEvent.change(screen.getByLabelText("Object types to import (optional)"), {target:{value:"Camera"}});
    expect(change).toHaveBeenCalledWith("Camera");
    rerender(<JiraObjectTypeFilter value="Camera" onChange={change} />);
    expect(screen.getByRole("status")).toHaveTextContent("only from: Camera");
  });
  it("blocks an older backend instead of silently ignoring the filter", async () => {
    addProfile("local-filter-test", {baseUrl:"http://localhost:8000",token:"test"});
    const mock=vi.fn().mockResolvedValue(new Response("{}",{status:200})); vi.stubGlobal("fetch",mock);
    try { await expect(requireJiraTypeFilter()).rejects.toThrow("does not confirm"); }
    finally { vi.unstubAllGlobals(); clearSession(); }
  });
});
