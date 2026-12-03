import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { censusApi, intakeApi } from "../api/client";
import { GuidedEntry } from "../components/GuidedEntry";
import { takeRackPhoto } from "../lib/rackPhoto";
import { renderWith } from "../test/render";

afterEach(() => vi.restoreAllMocks());

const cache = { '["ai-status"]': { validated: true, enabled: true, has_vision: true }, '["intake-status"]': {} };
const reading = { run_id: "r1", dropped: [], hypotheses: [], message: null };
const guide = { kind: "asset", checks: [], steps: [], next: null, ready: false };

function setup() {
  vi.spyOn(intakeApi, "guide").mockResolvedValue(guide as never);
  globalThis.URL.createObjectURL = () => "blob:photo";
  return renderWith(<GuidedEntry kind="asset" draft={{}} onApply={() => undefined} />, { path: "/assets/new", cache });
}

const rackJpg = () => new File([new Uint8Array([255, 216, 255])], "rackpopolato.jpg", { type: "image/jpeg" });

describe("a photo with a description, on a new asset", () => {
  it("waits beside the description and is read together with it", async () => {
    const assist = vi.spyOn(intakeApi, "assistFile").mockResolvedValue({ ...reading, fields: {} } as never);
    setup();
    const photo = rackJpg();
    await userEvent.upload(screen.getByTestId("guided-file"), photo);
    expect(assist).not.toHaveBeenCalled();                              // not sent on its own
    expect(screen.getByTestId("guided-staged")).toHaveTextContent("rackpopolato.jpg");
    await userEvent.type(screen.getByTestId("guided-describe"), "the nameplate of the gun ion pump");
    await userEvent.click(screen.getByTestId("guided-fill"));
    expect(assist).toHaveBeenCalledWith("asset", photo, "the nameplate of the gun ion pump", {});
    expect(screen.queryByTestId("guided-rack")).toBeNull();             // no rack spoken of, none suggested
  });

  it("opens the rack builder with the photo and what was said, when it is a rack", async () => {
    const start = vi.spyOn(censusApi, "start").mockResolvedValue({ uid: "cs1" } as never);
    const r = setup();
    const photo = rackJpg();
    await userEvent.upload(screen.getByTestId("guided-file"), photo);
    await userEvent.type(screen.getByTestId("guided-describe"), "a rack with 11 network switches");
    await userEvent.click(await screen.findByTestId("guided-rack-open"));
    expect(start).toHaveBeenCalledWith({});
    await waitFor(() => expect(r.location()).toBe("/racks/census/cs1"));
    expect(takeRackPhoto("cs1")).toEqual({ file: photo, hint: "a rack with 11 network switches" });
    expect(takeRackPhoto("cs1")).toBeUndefined();                       // handed once
  });

  it("offers the rack builder when the reading says it is a rack", async () => {
    vi.spyOn(intakeApi, "assistFile").mockResolvedValue({
      ...reading, fields: { schema_uid: { value: "ws:ledger:rack", label: "Rack", confidence: 0.8 } } } as never);
    setup();
    await userEvent.upload(screen.getByTestId("guided-file"), rackJpg());
    expect(screen.queryByTestId("guided-rack")).toBeNull();
    await userEvent.click(screen.getByTestId("guided-fill"));
    expect(await screen.findByTestId("guided-rack")).toBeInTheDocument();
  });
});
