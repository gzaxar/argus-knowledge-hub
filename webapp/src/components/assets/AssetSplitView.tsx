import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { schemasApi } from "../../api/client";
import type { Asset } from "../../api/types";
import { assetDisplayName, assetNeedsName, assetText, selectedAsset } from "../../lib/assetPresentation";
import { AssetContextPanel } from "../hub/ContextPanels";
import { AssetPicture, AssetPreviewPicture } from "./AssetPicture";
import { AssetDescription } from "./AssetDescription";
import { AssetActivity } from "./AssetActivity";
import { AssetPreviewActions } from "./AssetPreviewActions";

function Summary({ asset, all }: { asset: Asset; all: Asset[] }) {
  const attrs = asset.attributes ?? {};
  const resolve = (value: unknown) => {
    const raw = assetText(value);
    const target = all.find((a) => a.uid === raw);
    return target ? <Link className="text-indigo-700 hover:underline" to={`/assets/${target.uid}`}>{assetDisplayName(target)}</Link> : raw;
  };
  const fields: [string, unknown][] = [["Record status", asset.record_status ?? "Active"], ["Status", attrs.status], ["Type", asset.type],
    ["Location", attrs.location ?? attrs.area], ["Rack", attrs.rack], ["Model", attrs.model],
    ["Serial", attrs.serial_number ?? attrs.serial], ["MAC", attrs.mac ?? attrs.mac_address], ["Hostname", attrs.hostname ?? attrs.fqdn],
    ["Network address", attrs.ip ?? attrs.address], ["Source name", asset.name], ["Key", asset.key]];
  return <div className="flex flex-col gap-5 p-4 sm:flex-row">
    <div className="min-w-0 flex-1">
      <AssetDescription value={attrs.description}/>
      <dl className="space-y-3 text-sm">{fields.filter(([, value]) => assetText(value)).map(([label, value]) =>
        <div key={label} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
          <dt className="text-slate-500">{label}</dt><dd className="min-w-0 break-words">{resolve(value)}</dd>
        </div>)}</dl>
    </div>
    <div className="empty:hidden sm:w-2/5 sm:shrink-0"><AssetPreviewPicture asset={asset} /></div>
  </div>;
}

export function AssetSplitView({ rows, allAssets, scope, canModify, canComment = canModify, workspaceId }: {
  rows: Asset[]; allAssets: Asset[]; scope: string; canModify: boolean; canComment?: boolean; workspaceId?: string | null;
}) {
  const schemas = useQuery({ queryKey: ["schemas"], queryFn: schemasApi.list, staleTime: 60_000 });
  const icons = useMemo(() => new Map((schemas.data ?? []).map((s) => [s.uid, s.icon_uid])), [schemas.data]);
  const [selection, setSelection] = useState<{ scope: string; uid: string } | null>(null);
  const asset = selectedAsset(rows, selection?.scope === scope ? selection.uid : null);
  const [tab, setTab] = useState("details");
  const [activityStart, setActivityStart] = useState<"comments" | "history">("comments");
  const [activityKey, setActivityKey] = useState(0);
  if (!asset) return <p className="rounded border border-slate-200 p-6 text-sm text-slate-500">No objects match.</p>;
  const title = assetDisplayName(asset);
  const owned = !workspaceId || asset.workspace_id === workspaceId;
  const editable = canModify && owned;
  const commentable = canComment && owned;
  const tabs = [{ id: "details", label: "Details" }, { id: "knowledge", label: "Documents" },
    { id: "connections", label: "Connections" }, { id: "activity", label: "Comments & history" }, { id: "provenance", label: "Provenance" }] as const;
  return <div className="grid items-start gap-3 xl:grid-cols-[minmax(200px,28%)_minmax(0,1fr)]">
    <nav aria-label="Asset results" className="max-h-[65vh] overflow-y-auto rounded-lg border border-slate-200 bg-white xl:sticky xl:top-2">
      {rows.map((row) => <button key={row.uid} type="button" aria-current={row.uid === asset.uid ? "true" : undefined}
        onClick={() => setSelection({ scope, uid: row.uid })}
        className={`flex w-full items-center gap-3 border-b border-slate-100 px-3 py-3 text-left hover:bg-sky-50 ${row.uid === asset.uid ? "bg-sky-50 ring-1 ring-inset ring-sky-300" : ""}`}>
        <AssetPicture asset={row} typeIcon={icons.get(row.schema_uid)} /><span className="min-w-0">
          <span className="block break-words text-sm font-semibold text-slate-900">{assetDisplayName(row)}</span>
          <span className="block truncate text-xs text-slate-500">{row.type} · {row.name}</span>
          <span className="block truncate font-mono text-[11px] text-slate-400">{row.key}</span>
        </span>
      </button>)}
    </nav>
    <section aria-label="Asset preview" className="min-w-0 rounded-lg border border-slate-200 bg-white">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-4">
        <div className="min-w-0"><p className="text-xs text-slate-500">{asset.type}</p>
          <h2 className="break-words text-xl font-semibold text-slate-900">{title}</h2>
          {assetNeedsName(asset) && <p className="mt-1 text-xs text-amber-800">This object has no original name. Check its source or add a local alias.</p>}
        </div>
        <div className="flex gap-2 text-xs">
          <Link className="rounded border border-slate-300 px-3 py-2" to={`/assets/${asset.uid}`}>Full record</Link>
          {editable && <Link className="rounded bg-slate-900 px-3 py-2 text-white" to={`/assets/${asset.uid}/edit`}>Edit</Link>}
        </div>
      </header>
      <AssetPreviewActions key={asset.uid} asset={asset} canModify={editable} canComment={commentable} onComment={()=>{
        setActivityStart("comments");setActivityKey((v)=>v+1);setTab("activity");
      }}/>
      <div role="group" aria-label="Preview sections" className="flex flex-wrap gap-1 border-b border-slate-100 p-2">
        {tabs.map((item) => <button key={item.id} type="button" aria-pressed={tab === item.id}
          className={`rounded px-3 py-2 text-sm ${tab === item.id ? "bg-indigo-50 font-medium text-indigo-800" : "text-slate-600 hover:bg-slate-50"}`}
          onClick={() => setTab(item.id)}>{item.label}</button>)}
      </div>
      {tab === "details" ? <Summary asset={asset} all={allAssets} />
        : tab === "activity" ? <AssetActivity key={`${asset.uid}:${activityKey}`} assetUid={asset.uid} canModify={commentable} initial={activityStart}/>
        : <div className="px-3 pb-3"><AssetContextPanel key={`${asset.uid}:${tab}`} assetUid={asset.uid}
            initialTab={tab as "knowledge" | "connections" | "provenance"} /></div>}
    </section>
  </div>;
}
