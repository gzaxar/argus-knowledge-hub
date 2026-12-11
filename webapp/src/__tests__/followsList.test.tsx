import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { portabilityApi } from "../api/client";
import type { PortabilityFollow } from "../api/portabilityTypes";
import { FollowsList } from "../pages/admin/portability/Follows";
import { renderWith } from "../test/render";

afterEach(() => vi.restoreAllMocks());

const follow: PortabilityFollow = {
  id: "fol-1", source_import_id: "imp-20261210-aa754325", repository: "eli-baltig", tag_prefix: "export/increment/eli/",
  origin: "f1493549", mode: "clone", every_minutes: 60, enabled: true, next_run_at: "2026-12-10T16:00:00Z",
  running: false, last_run_at: "2026-12-10T15:00:00Z", last_outcome: "waiting",
  last_message: "imp-20261210-d5ec79a6: its dry run found what stops it - assets b664: same key, different content",
  last_import_id: "imp-20261210-d5ec79a6", last_applied_tag: "export/increment/eli/2026-12-08@cp27-0ccf929828c2",
  failures: 0, runs: 3, imported: 4, created_by: "a", updated_by: null, created_at: null,
};

describe("followed repositories", () => {
  it("say what an import waits for, and link to it", async () => {
    vi.spyOn(portabilityApi, "follows").mockResolvedValue([follow]);
    renderWith(<FollowsList />);
    expect(await screen.findByRole("status")).toHaveTextContent("same key, different content");
    expect(screen.getByRole("link", { name: "open imp-20261210-d5ec79a6" }))
      .toHaveAttribute("href", "/admin/portability/imports/imp-20261210-d5ec79a6");
    expect(screen.getByText(/4 imported/)).toBeInTheDocument();
  });
});
