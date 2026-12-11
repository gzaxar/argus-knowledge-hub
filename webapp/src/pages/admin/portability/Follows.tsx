import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { portabilityApi, problemText } from "../../../api/client";
import type { ImportView, PortabilityFollow } from "../../../api/portabilityTypes";
import { ActionButton, Mono, Section, when } from "./shared";

const EVERY: [number, string][] = [
  [15, "every 15 minutes"],
  [60, "every hour"],
  [360, "every 6 hours"],
  [1440, "every day"],
];

export function every(minutes: number): string {
  const preset = EVERY.find(([m]) => m === minutes);
  if (preset) return preset[1];
  if (minutes < 60) return `every ${minutes} minutes`;
  return minutes % 1440 === 0 ? `every ${minutes / 1440} days` : `every ${Math.round(minutes / 60)} hours`;
}

const OUTCOME: Record<string, [string, string]> = {
  imported: ["imported", "text-emerald-700"],
  up_to_date: ["up to date", "text-slate-500"],
  waiting: ["waiting for a person", "text-amber-800"],
  failed: ["failed", "text-rose-700"],
};

function Outcome({ f }: { f: PortabilityFollow }) {
  if (!f.last_outcome) return <span className="text-slate-400">not run yet</span>;
  const [label, style] = OUTCOME[f.last_outcome] ?? [f.last_outcome, "text-slate-600"];
  return (
    <span className={style} title={f.last_message ?? undefined}>
      {label}
      {f.last_run_at && <span className="text-slate-400"> · {when(f.last_run_at)}</span>}
    </span>
  );
}

function useFollows(enabled = true) {
  return useQuery({ queryKey: ["portability-follows"], queryFn: portabilityApi.follows, enabled });
}

/** One follow's controls: on/off, how often, run now, stop following. */
function FollowControls({ f, onError }: { f: PortabilityFollow; onError: (e: unknown) => void }) {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["portability-follows"] });
    void qc.invalidateQueries({ queryKey: ["portability-imports"] });
  };
  const change = useMutation({
    mutationFn: (body: Parameters<typeof portabilityApi.changeFollow>[1]) => portabilityApi.changeFollow(f.id, body),
    onSuccess: refresh,
    onError,
  });
  const run = useMutation({
    mutationFn: () => portabilityApi.runFollow(f.id),
    onSuccess: () => {
      refresh();
      // The run is a background job, and importing takes a while: the list shows its outcome when it ends.
      for (const ms of [4000, 15000, 45000, 120000]) window.setTimeout(refresh, ms);
    },
    onError,
  });
  const remove = useMutation({ mutationFn: () => portabilityApi.removeFollow(f.id), onSuccess: refresh, onError });
  const preset = EVERY.some(([m]) => m === f.every_minutes);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label className="flex items-center gap-1">
        <input type="checkbox" checked={f.enabled} disabled={change.isPending}
               onChange={(ev) => change.mutate({ enabled: ev.target.checked })} />
        On
      </label>
      <select value={preset ? f.every_minutes : ""} disabled={change.isPending}
              onChange={(ev) => ev.target.value && change.mutate({ every_minutes: Number(ev.target.value) })}
              className="rounded border border-slate-300 px-1.5 py-0.5 text-sm">
        {!preset && <option value="">{every(f.every_minutes)}</option>}
        {EVERY.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
      </select>
      <ActionButton label="Run now" busy={run.isPending} disabled={f.running} onClick={() => run.mutate()} />
      {f.running && <span className="text-xs text-sky-700">running…</span>}
      <ActionButton label="Stop following" danger busy={remove.isPending} onClick={() => remove.mutate()}
                    confirm="Stop importing this repository's new increments? What was imported stays." />
    </div>
  );
}

/** On a finalized import from Git: import the chain's next increments as they are published. */
export function FollowPanel({ i, isAdmin }: { i: ImportView; isAdmin: boolean }) {
  const qc = useQueryClient();
  const show = isAdmin && i.state === "finalized" && !!i.source.repository && !!i.verification.git?.tag;
  const list = useFollows(show);
  const [minutes, setMinutes] = useState(60);
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => portabilityApi.createFollow({ import_id: i.id, every_minutes: minutes }),
    onSuccess: () => {
      setError(null);
      void qc.invalidateQueries({ queryKey: ["portability-follows"] });
    },
    onError: (x) => setError(problemText(x)),
  });
  if (!show) return null;
  const origin = i.manifest?.argus?.instance_id;
  const mine = (list.data ?? []).find((f) => f.repository === i.source.repository && f.origin === origin);
  const followable = i.mode === "clone" || i.mode === "selective";

  return (
    <Section title="Keep up with the repository">
      {mine ? (
        <div className="space-y-2 text-sm">
          <p className="text-slate-700">
            The increments published to <b>{mine.repository}</b> under <Mono>{mine.tag_prefix}</Mono> are imported
            here <b>{every(mine.every_minutes)}</b>, in order.
            {mine.enabled && mine.next_run_at ? <> Next run {when(mine.next_run_at)}.</> : <> Switched off.</>}
          </p>
          <p>Last run: <Outcome f={mine} />{mine.last_applied_tag && <> · last imported <Mono>{mine.last_applied_tag}</Mono></>}</p>
          {mine.last_message && mine.last_outcome !== "up_to_date" && (
            <p className="text-xs text-slate-500">
              {mine.last_message}
              {mine.last_import_id && mine.last_import_id !== i.id && (
                <> — <Link className="text-indigo-700 hover:underline" to={`/admin/portability/imports/${mine.last_import_id}`}>open {mine.last_import_id}</Link></>
              )}
            </p>
          )}
          <FollowControls f={mine} onError={(x) => setError(problemText(x))} />
        </div>
      ) : !followable ? (
        <p className="text-sm text-slate-500">
          A {i.mode} import is not repeated automatically: it needs a second person each time.
        </p>
      ) : (
        <div className="space-y-3 text-sm">
          <p className="text-slate-600">
            Each run looks in <b>{i.source.repository}</b> for the increments published after the last export
            applied here from this origin, and imports each one in order — fetched, verified, dry-run, loaded,
            reconciled and finalized as this one was. Following it is the standing approval of those imports,
            uninspected files included. A run whose dry run finds what stops it (a record changed here, a reference
            missing) leaves that import waiting for you on this page; the next run carries on from it.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2">
              Look
              <select value={minutes} onChange={(ev) => setMinutes(Number(ev.target.value))}
                      className="rounded border border-slate-300 px-2 py-1">
                {EVERY.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
              </select>
            </label>
          </div>
          <ActionButton label="Follow this repository" busy={create.isPending} onClick={() => create.mutate()}
                        confirm={`Import every new increment from ${i.source.repository} ${every(minutes)}, approving each one (uninspected files included)?`} />
        </div>
      )}
      {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
    </Section>
  );
}

/** Every followed repository, on the Imports tab. */
export function FollowsList() {
  const list = useFollows();
  const [error, setError] = useState<string | null>(null);
  if (!list.data || list.data.length === 0) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <p className="border-b border-slate-100 px-3 py-2 text-sm font-semibold text-slate-900">Followed repositories</p>
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr><th className="px-3 py-2">Follows</th><th className="px-3 py-2">Last run</th>
            <th className="px-3 py-2">Next run</th><th className="px-3 py-2"></th></tr>
        </thead>
        <tbody>
          {list.data.map((f) => (
            <tr key={f.id} className="border-t border-slate-100 align-top">
              <td className="px-3 py-2">
                <div><b>{f.repository}</b> <Mono>{f.tag_prefix}</Mono></div>
                <div className="text-xs text-slate-500">
                  {f.mode} · {every(f.every_minutes)} · {f.imported} imported
                  {f.last_applied_tag && <> · last <Mono>{f.last_applied_tag}</Mono></>}
                </div>
              </td>
              <td className="px-3 py-2 text-xs"><Outcome f={f} />
                {(f.last_outcome === "failed" || f.last_outcome === "waiting") && f.last_message && (
                  <span role="status" className={`mt-0.5 block max-w-md ${f.last_outcome === "failed" ? "text-rose-700" : "text-amber-800"}`}>
                    {f.last_message}</span>
                )}
                {f.last_outcome === "waiting" && f.last_import_id && (
                  <div><Link className="text-indigo-700 hover:underline" to={`/admin/portability/imports/${f.last_import_id}`}>
                    open {f.last_import_id}</Link></div>
                )}</td>
              <td className="px-3 py-2 text-xs text-slate-500">{f.enabled ? when(f.next_run_at) : "off"}</td>
              <td className="px-3 py-2"><FollowControls f={f} onError={(x) => setError(problemText(x))} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {error && <p className="px-3 py-2 text-sm text-rose-700">{error}</p>}
    </div>
  );
}
