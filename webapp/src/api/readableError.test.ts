import { describe, expect, it } from "vitest";
import { ApiError, readableError } from "./client";

describe("a refused request says why, never its JSON", () => {
  it("shows the API's own message", () => {
    expect(new ApiError(422, { detail: "Outlets is required" }).message).toBe("Outlets is required");
    expect(readableError(422, { detail: { error: "this workspace is not a site", code: "site" } }))
      .toBe("this workspace is not a site");
  });
  it("lists a validation's fields and reasons", () => {
    expect(readableError(422, { detail: [{ loc: ["body", "name"], msg: "Field required" }] }))
      .toBe("name: Field required");
  });
  it("falls back to words for the status", () => {
    const m = readableError(500, { weird: [1, 2] });
    expect(m).not.toContain("{");
    expect(m).toContain("500");
    expect(readableError(403, null)).toBe("You are not allowed to do this here.");
  });
});
