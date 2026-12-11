import { useState } from "react";
import type { Asset } from "../../api/types";
import { assetDisplayName } from "../../lib/assetPresentation";
import { RelationGraph } from "../RelationGraph";
import { FollowButton } from "../FollowButton";
import { ExportMenu } from "../ExportMenu";
import { FullPage } from "../FullPage";
import { LabelCode, printLabel } from "../LabelCode";
import { IndoorCard } from "../IndoorCard";

export function AssetPreviewActions({ asset, canModify, canComment = canModify, onComment }: {asset:Asset;canModify:boolean;canComment?:boolean;onComment:()=>void}) {
  const [graph,setGraph]=useState(false);
  const [qr,setQr]=useState(false);
  const [placement,setPlacement]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const url=`${window.location.origin}/assets/${encodeURIComponent(asset.uid)}`;
  return <>
    {graph&&<RelationGraph assetUid={asset.uid} onClose={()=>setGraph(false)}/>}
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2 text-xs">
      {canComment&&<button type="button" onClick={onComment} className="rounded border border-slate-300 px-3 py-1.5">Add comment</button>}
      <button type="button" onClick={()=>setGraph(true)} className="rounded border border-slate-300 px-3 py-1.5">Object graph</button>
      <button type="button" onClick={()=>setQr(true)} className="rounded border border-slate-300 px-3 py-1.5">QR code</button>
      <button type="button" onClick={()=>setPlacement(true)} className="rounded border border-slate-300 px-3 py-1.5">Place / show on plan</button>
      <FollowButton subject="asset" uid={asset.uid}/>
      <ExportMenu kind="asset" uid={asset.uid} className="rounded border border-slate-300 px-3 py-1.5"/>
    </div>
    {qr&&<FullPage open title={`ARGUS QR · ${assetDisplayName(asset)}`} onClose={()=>setQr(false)}>
      <div className="space-y-4 p-6"><LabelCode type="qrcode" value={url} size={220}/>
        <p className="break-all text-sm">{url}</p>
        <p className="text-xs text-slate-500">Opens this asset in ARGUS. A localhost URL is only suitable for a local test.</p>
        <button type="button" onClick={()=>{setError(null);void printLabel({type:"qrcode",value:url},{name:assetDisplayName(asset),key:asset.key}).catch(()=>setError("Could not prepare the print view."));}}
          className="rounded bg-slate-900 px-3 py-2 text-sm text-white">Print QR label</button>
        {error&&<p role="alert" className="text-red-700">{error}</p>}
      </div>
    </FullPage>}
    {placement&&<FullPage open title={`Placement · ${assetDisplayName(asset)}`} onClose={()=>setPlacement(false)}>
      <div className="p-4"><IndoorCard uid={asset.uid} editable={canModify}/></div>
    </FullPage>}
  </>;
}
