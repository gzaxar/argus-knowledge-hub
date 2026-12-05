import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hubApi } from "../api/client";
import { CommandPalette } from "../components/hub/CommandPalette";
import { resolveTarget } from "../pages/assets/Detail";
import { renderWith } from "../test/render";

afterEach(() => vi.restoreAllMocks());

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

describe("the search box", () => {
  it("opens the record found when Enter came before the results, not the first quick action", async () => {
    let answer: (v: unknown) => void = () => {};
    vi.spyOn(hubApi, "search").mockImplementation(() => new Promise((r) => { answer = r; }) as never);
    renderWith(<><CommandPalette open onClose={() => {}} /><Routes><Route path="*" element={<Where />} /></Routes></>);
    const box = screen.getByLabelText("Search");
    fireEvent.change(box, { target: { value: "SPSU01" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(hubApi.search).toHaveBeenCalled());
    expect(screen.getByTestId("where").textContent).toBe("/");          // not /tickets/new
    answer({ assets: [{ uid: "a1", key: "SPSU01", name: "SOL01:COIL01 Power Supply", type: "Power Supply" }],
             tickets: [], documents: [] });
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/assets/a1"));
  });
});

describe("a relation's target", () => {
  const records = [{ uid: "1", name: "IOC with timing EVR (for modulators)", key: "ELI-CN-0001" },
                   { uid: "2", name: "IOC with Event Generator for timing", key: "ELI-CN-0003" },
                   { uid: "3", name: "R_COR_10", key: "R_COR_10" }];
  it("is found by its label, its key, its name, or the one label holding the text", () => {
    expect(resolveTarget("IOC with timing EVR (for modulators) (ELI-CN-0001)", records)).toEqual(["1"]);
    expect(resolveTarget("eli-cn-0003", records)).toEqual(["2"]);
    expect(resolveTarget("r_cor_10", records)).toEqual(["3"]);
    expect(resolveTarget("Event Generator", records)).toEqual(["2"]);
  });
  it("is several, or none, when the text does not tell which: the person is told", () => {
    expect(resolveTarget("IOC with", records)).toEqual(["1", "2"]);
    expect(resolveTarget("nothing like it", records)).toEqual([]);
  });
});
