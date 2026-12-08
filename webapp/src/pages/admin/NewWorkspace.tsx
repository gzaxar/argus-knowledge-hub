import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, sitesApi, workspacesApi } from "../../api/client";
import { PackagePicker } from "../../components/PackagePicker";
import { openInWorkspace } from "../../api/session";
import { useCurrentWorkspaceId } from "../../api/useCurrentWorkspaceId";

/** What a new workspace is for, in one click: the packages that make it. The full list stays below to adjust. */
const STARTING_POINTS: { label: string; packages: string[]; hint: string }[] = [
  { label: "IT services", packages: ["it"], hint: "Servers, network, storage, printers, software and licences; incidents, requests, problems and changes; runbooks, service descriptions, SLAs." },
  { label: "Accelerator", packages: ["accelerator"], hint: "The machine, its equipment, control system and engineering records." },
  { label: "Technical plant", packages: ["plant"], hint: "Electrical distribution, hydraulic networks and HVAC." },
  { label: "Safety", packages: ["safety"], hint: "Fire protection, radiation protection, inspections and permits to work." },
  { label: "Administration", packages: ["administration"], hint: "Procurement, contracts, purchase orders and invoices." },
  { label: "Start empty", packages: [], hint: "Tickets and documents only; add packages later from the workspace's settings." },
];

/** The id rule's case, as words: "lower" → lowercase, "keep" → the case as typed. */
function caseRule(c: string): string {
  return c === "keep" ? "case as typed" : `${c}case`;
}

/** Creating a workspace.
 *
 * The identifier is derived from the name rather than typed. It goes into
 * URLs, into PAT scopes and into every object key the imports derive, and
 * it cannot be changed afterwards — so the one place it is decided should
 * follow one rule, not whatever each admin types that day.
 *
 * Still editable, because a convention should be a default and not a cage:
 * an admin recreating a workspace that already exists elsewhere needs the
 * exact identifier they already have.
 */
export function NewWorkspace() {
  const navigate = useNavigate();
  const current = useCurrentWorkspaceId();
  const [name, setName] = useState("");
  const [customId, setCustomId] = useState<string | null>(null);
  const [packages, setPackages] = useState<string[]>([]);
  const [catalogue, setCatalogue] = useState("");
  const [start, setStart] = useState<string | null>(null);
  const [siteId, setSiteId] = useState("");
  const mine = useQuery({ queryKey: ["my-workspaces"], queryFn: workspacesApi.listMine });
  const sites = (mine.data ?? []).filter((w) => w.role === "site");

  const rule = useQuery({ queryKey: ["workspace-id-rule"], queryFn: workspacesApi.idRule });

  const trimmed = name.trim();
  const suggestion = useQuery({
    queryKey: ["workspace-id-suggestion", trimmed],
    queryFn: () => workspacesApi.suggestId(trimmed),
    enabled: trimmed.length > 0 && customId === null,
  });

  const id = customId ?? suggestion.data?.id ?? "";

  const createMutation = useMutation({
    // Sent only when overridden: otherwise the server derives it, so a form
    // left open since the rule changed cannot produce a stale identifier.
    mutationFn: () => workspacesApi.create(trimmed, customId?.trim() || undefined, packages,
                                           packages.length ? catalogue || undefined : undefined),
    // Into the new workspace, on its cockpit: *Start here* says what to do first (places, equipment, people…).
    // A token profile cannot switch: it goes to the new workspace's access page instead.
    onSuccess: async (ws) => {
      // At its site from the start: its people can then be offered its services through the site's help centre.
      if (siteId) {
        try { await sitesApi.setSite(ws.id, siteId, true); } catch { /* it is made; the site is set later from Workspaces */ }
      }
      if (!openInWorkspace(ws.id, "/", current)) {
        navigate(`/workspaces/${ws.id}/access`);
        window.scrollTo(0, 0);
      }
    },
  });

  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-semibold text-slate-900">New workspace</h1>
      <p className="mt-1 text-sm text-slate-500">
        Admin only. You'll automatically get full rights on the new workspace.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
        className="mt-6 space-y-5"
      >
        <div>
          <label className="block text-sm font-medium text-slate-700">Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Divisione Acceleratori"
            required
            autoFocus
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <label className="block text-sm font-medium text-slate-700">Workspace id</label>
            {customId === null ? (
              <button
                type="button"
                onClick={() => setCustomId(id)}
                className="text-xs text-slate-500 underline hover:text-slate-700"
              >
                Set it myself
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCustomId(null)}
                className="text-xs text-slate-500 underline hover:text-slate-700"
              >
                Use the name
              </button>
            )}
          </div>

          {customId === null ? (
            <div className="mt-1 rounded border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-700">
              {trimmed ? id || "…" : <span className="text-slate-400">from the name</span>}
            </div>
          ) : (
            <input
              value={customId}
              onChange={(e) => setCustomId(e.target.value)}
              required
              className="mt-1 w-full rounded border border-slate-300 px-3 py-2 font-mono text-sm"
            />
          )}

          <p className="mt-1 text-xs text-slate-400">
            Used in URLs and PAT tokens — it can't be changed later.
            {suggestion.data?.taken && customId === null && (
              <>
                {" "}
                <span className="text-amber-700">
                  “{suggestion.data.base}” is taken, so this one is numbered.
                </span>
              </>
            )}
            {rule.data && (
              <>
                {" "}
                <Link className="underline" to="/admin/settings">
                  {rule.data.prefix
                    ? `Rule: “${rule.data.prefix}” prefix, ${caseRule(rule.data.case)}, “${rule.data.separator}” between words.`
                    : `Rule: ${caseRule(rule.data.case)}, “${rule.data.separator}” between words.`}
                </Link>
              </>
            )}
          </p>
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-700">What is it for?</span>
          <div className="mt-2 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="What the workspace is for">
            {STARTING_POINTS.map((p) => (
              <button key={p.label} type="button" role="radio" aria-checked={start === p.label}
                      onClick={() => { setStart(p.label); setPackages(p.packages); }}
                      className={`rounded border px-3 py-2 text-left text-sm ${start === p.label
                        ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500" : "border-slate-300 bg-white hover:bg-slate-50"}`}>
                <span className="font-medium text-slate-900">{p.label}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{p.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <details className="rounded border border-slate-200 bg-white p-2">
          <summary className="cursor-pointer text-sm text-slate-700">
            Packages{packages.length ? `: ${packages.join(", ")}` : ""} <span className="text-slate-400">— choose them yourself</span>
          </summary>
          <div className="mt-2">
            <PackagePicker chosen={packages} onChange={setPackages} catalogue={catalogue} onCatalogue={setCatalogue} />
          </div>
        </details>

        {sites.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-slate-700" htmlFor="new-ws-site">Site</label>
            <select id="new-ws-site" value={siteId} onChange={(e) => setSiteId(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm">
              <option value="">None for now</option>
              {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-400">
              The site it belongs to: its people share the site's places, and its team can offer services in the
              site's help centre.
            </p>
          </div>
        )}

        {createMutation.isError && (
          <p className="text-sm text-red-600">
            {createMutation.error instanceof ApiError
              ? String(
                  ((createMutation.error.body as { detail?: string | { error?: string } })?.detail as { error?: string })?.error ??
                    (createMutation.error.body as { detail?: string })?.detail ??
                    JSON.stringify(createMutation.error.body),
                )
              : "Failed to create workspace"}
          </p>
        )}

        <button
          type="submit"
          disabled={createMutation.isPending || !trimmed || !id}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {createMutation.isPending ? "Creating…" : "Create workspace"}
        </button>
      </form>
    </div>
  );
}
