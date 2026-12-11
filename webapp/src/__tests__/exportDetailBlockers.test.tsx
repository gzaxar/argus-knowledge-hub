import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { portabilityApi, workspacesApi } from "../api/client";
import type { ExportView } from "../api/portabilityTypes";
import { ExportDetailPage } from "../pages/admin/portability/ExportDetail";
import { renderWith } from "../test/render";

vi.mock("react-router-dom", async (actual) => ({
  ...(await actual<typeof import("react-router-dom")>()),
  useParams: () => ({ id: "exp-1" }),
}));
afterEach(() => vi.restoreAllMocks());

const waiting = {
  id: "exp-1", mode: "incremental", state: "awaiting_approval", risk: "normal", workspaces: ["lnf"], classifications: [],
  base_export_id: "exp-0", destination: { repository: "git" }, decisions: {}, requested_by: "schedule", approved_by: null,
  analysis: {
    ready: false, warnings: [],
    policy: { profile: "trusted", retention_days: 1, blob_readers: ["text"], relaxations: [] },
    closure: { dependencies: [{ id: "claim_subject:missing", rule: "claim_subject", count: 54, examples: [], outcome: "external_reference", options: ["block", "external_reference"] }],
               automatic: [], unresolved: [], blocked: [] },
    blobs: { inspected: 3, secrets: [], needs_decision: [], excluded: [], ready: false, missing_count: 5541,
             missing: [{ family: "icons", key: "0049fa96", file: "0049fa96" }] },
  },
  watermark: null, manifest_sha256: null, git: {}, error: null, labels: { complete: false, selective: false, full: false, incremental: true, signed: false,
  encrypted: false, artifact_complete: false, evidence_only: false, git_published: false, verified: false, restorable: false },
  created_at: null, legal_hold: false,
  legal_hold_reason: null, purged_at: null,
} as unknown as ExportView;

describe("an export that is not ready", () => {
  it("says it is the missing files, not the settled dependencies, and analyses again on request", async () => {
    vi.spyOn(workspacesApi, "me").mockResolvedValue({ auth_type: "oidc", is_admin: true } as never);
    vi.spyOn(portabilityApi, "getExport").mockResolvedValue(waiting);
    vi.spyOn(portabilityApi, "config").mockResolvedValue({ policy: { profile: "trusted", retention_days: 1, blob_readers: [],
      relaxations: [] } } as never);
    vi.spyOn(portabilityApi, "manifest").mockResolvedValue(null as never);
    // Analysing again is a job of its own now (with its progress shown), not a decision.
    const again = vi.spyOn(portabilityApi, "exportJob").mockResolvedValue({ id: "job-1", action: "analyse", state: "running" } as never);
    renderWith(<ExportDetailPage />);
    expect(await screen.findByText(/5541 attachment file\(s\) are missing from storage \(listed/)).toBeInTheDocument();
    expect(screen.queryByText(/need an outcome/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Analyse again" }));
    await waitFor(() => expect(again).toHaveBeenCalledWith("exp-1", "analyse"));
  });
});

describe("a secret found in a record's text", () => {
  const withSecret = {
    ...waiting, base_export_id: null, mode: "workspace",
    analysis: { ...waiting.analysis, closure: { ...waiting.analysis.closure!, dependencies: [] },
      blobs: { inspected: 3, secrets: [], needs_decision: [], excluded: [], ready: false, missing: [], missing_count: 0,
        row_secrets_pending: 1,
        row_secrets: [{ id: "secret:document_revisions[r2].body_markdown", where: "document_revisions[r2].body_markdown",
                        kind: "JSON web token", outcome: null, options: ["redact", "keep"],
                        record: { label: "Beamline access howto — revision 2", path: "/documents/d1" } }] } },
  } as unknown as ExportView;

  it("links the record it is in and lets the approver redact it or export it as it is", async () => {
    vi.spyOn(workspacesApi, "me").mockResolvedValue({ auth_type: "oidc", is_admin: true } as never);
    vi.spyOn(portabilityApi, "getExport").mockResolvedValue(withSecret);
    vi.spyOn(portabilityApi, "config").mockResolvedValue({ policy: { profile: "trusted", retention_days: 1, blob_readers: [],
      relaxations: [] } } as never);
    vi.spyOn(portabilityApi, "manifest").mockResolvedValue(null as never);
    const decide = vi.spyOn(portabilityApi, "decideExportJob").mockResolvedValue({ job: { id: "j", action: "analyse", state: "running" } } as never);
    renderWith(<ExportDetailPage />);
    const link = await screen.findByRole("link", { name: "Beamline access howto — revision 2" });
    expect(link).toHaveAttribute("href", "/documents/d1");
    expect(screen.getByText(/1 secret\(s\) found in records' text: open each record/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Decision for document_revisions[r2].body_markdown"), { target: { value: "redact" } });
    fireEvent.click(screen.getByRole("button", { name: "Save decisions and inspect again" }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith("exp-1", { "secret:document_revisions[r2].body_markdown": "redact" }));
  });
});
