import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { censusApi, type Census } from "../api/client";
import { CensusSurvey } from "../pages/racks/Census";
import { renderWith } from "../test/render";

afterEach(() => vi.restoreAllMocks());

const server = (n: number, start: number) => ({
  asset_uid: `cn${n}`, key: `LNF-CN-${n}`, name: `Server CN D03-0${n}`, type: "Server", kind: "device",
  start_u: start, height_u: 2, face: "front", on_shelf: false,
});

function survey(items: Census["items"] = []): Census {
  return {
    uid: "cs1", state: "open", created_by: "a", updated_at: "",
    rack: { existing: "d03", photos: [], proposals: {}, values: {}, candidates: [],
            record: { uid: "d03", key: "LNF-RAC-0004", name: "D03", units: 42 },
            mounted: [server(1, 3), server(2, 1)] },
    items,
  };
}

function show(s: Census) {
  vi.spyOn(censusApi, "get").mockResolvedValue(s);
  vi.spyOn(censusApi, "review").mockResolvedValue(
    { ok: true, missing: [], problems: [], changes: [], new_records: 0, new_rack: false, units: 42, free: {} } as never);
  return renderWith(<CensusSurvey />, { path: "/racks/census/cs1" });
}

describe("a survey of a rack that already has units", () => {
  it("starts from them instead of an empty rack", async () => {
    show(survey());
    const list = await screen.findByTestId("census-mounted");
    expect(list).toHaveTextContent("Already in ARGUS");
    expect(list).toHaveTextContent("Server CN D03-01 · U3–U4 front · Server");
    expect(list).toHaveTextContent("Server CN D03-02 · U1–U2 front");
    expect(screen.queryByText("No unit yet.")).toBeNull();
    expect(screen.getAllByTestId("census-mini-mounted")).toHaveLength(4);       // two units of 2 U each
  });

  it("no longer lists a unit the survey checks", async () => {
    show(survey([{ id: "i1", photos: [], proposals: {}, values: { name: { value: "Server CN D03-01", source: "ARGUS" },
      start_u: { value: 3, source: "ARGUS" }, height_u: { value: 2, source: "ARGUS" } },
      decision: "link", asset_uid: "cn1" }]));
    const list = await screen.findByTestId("census-mounted");
    expect(list).toHaveTextContent("not checked in this survey");
    expect(list).not.toHaveTextContent("Server CN D03-01");
    expect(list).toHaveTextContent("Server CN D03-02");
  });
});

describe("a new rack read from its photo", () => {
  it("shows the name and height taken from the photo in its fields", async () => {
    const empty: Census = { uid: "cs2", state: "open", created_by: "a", updated_at: "",
      rack: { photos: [], proposals: {}, values: {}, candidates: [], record: null }, items: [] };
    vi.spyOn(censusApi, "get").mockResolvedValue(empty);
    vi.spyOn(censusApi, "review").mockResolvedValue(
      { ok: false, missing: [], problems: [], changes: [], new_records: 0, new_rack: true, units: 42, free: {} } as never);
    const r = renderWith(<CensusSurvey />, { path: "/racks/census/cs2" });
    expect(await screen.findByTestId("census-rack-name")).toHaveValue("");
    // "Record the rack itself too": the survey now holds the rack's name and height, read on the photo.
    act(() => r.client.setQueryData(["census", ""], { ...empty, rack: { ...empty.rack, values: { name: "Armadio A1", units: 42 } } }));
    await waitFor(() => expect(screen.getByTestId("census-rack-name")).toHaveValue("Armadio A1"));
    expect(screen.getByTestId("census-rack-units")).toHaveValue("42");
  });
});
