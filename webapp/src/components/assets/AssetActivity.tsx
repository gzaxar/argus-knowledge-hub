import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { assetSubresourcesApi } from "../../api/client";
import { AssetDescription } from "./AssetDescription";

function when(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}
export function AssetActivity({ assetUid, canModify, initial = "comments" }: {
  assetUid: string; canModify: boolean; initial?: "comments" | "history";
}) {
  const [tab, setTab] = useState(initial);
  const [text, setText] = useState("");
  const [author, setAuthor] = useState("");
  const client = useQueryClient();
  const comments = useQuery({queryKey:["asset-comments",assetUid],queryFn:()=>assetSubresourcesApi.comments(assetUid),enabled:tab==="comments"});
  const history = useQuery({queryKey:["asset-history",assetUid],queryFn:()=>assetSubresourcesApi.history(assetUid),enabled:tab==="history"});
  const add = useMutation({
    mutationFn:()=>assetSubresourcesApi.addComment(assetUid,author.trim(),text.trim()),
    onSuccess:async()=>{setText("");await client.invalidateQueries({queryKey:["asset-comments",assetUid]});},
  });
  return <section aria-label="Asset activity" className="p-4">
    <div role="group" aria-label="Activity sections" className="mb-3 flex gap-2">
      {(["comments","history"] as const).map((id)=><button type="button" key={id} aria-pressed={tab===id}
        onClick={()=>setTab(id)} className={`rounded px-3 py-1.5 text-sm ${tab===id?"bg-indigo-50 font-medium text-indigo-800":"text-slate-600"}`}>
        {id==="comments"?"Comments":"Imported & local history"}</button>)}
    </div>
    {tab==="comments"?<>
      {comments.isLoading&&<p role="status">Loading comments…</p>}
      {comments.isError&&<p role="alert" className="text-red-700">Comments could not be loaded.</p>}
      <ul className="divide-y divide-slate-100">{(comments.data??[]).map((c)=><li key={c.uid} className="py-3">
        <p className="mb-1 text-xs text-slate-500">{c.author} · {when(c.created)}{c.backend_id?" · Imported from Jira":""}</p>
        <AssetDescription value={c.text}/>
      </li>)}</ul>
      {comments.data?.length===0&&<p className="text-sm text-slate-500">No comments yet.</p>}
      {canModify&&<form className="mt-4 space-y-2 border-t border-slate-100 pt-3" onSubmit={(e)=>{e.preventDefault();if(author.trim()&&text.trim())add.mutate();}}>
        <label className="block text-xs font-medium text-slate-600">Comment author
          <input required maxLength={160} value={author} onChange={(e)=>setAuthor(e.target.value)} className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"/>
        </label>
        <label className="block text-xs font-medium text-slate-600">Comment
          <textarea required value={text} onChange={(e)=>setText(e.target.value)} rows={3} className="mt-1 block w-full rounded border border-slate-300 px-2 py-1.5 text-sm"/>
        </label>
        <button disabled={add.isPending||!author.trim()||!text.trim()} className="rounded bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50">{add.isPending?"Saving…":"Add comment"}</button>
        {add.isError&&<p role="alert" className="text-sm text-red-700">Comment was not saved: {(add.error as Error).message}</p>}
        {add.isSuccess&&<p role="status" className="text-sm text-emerald-700">Comment saved in ARGUS.</p>}
      </form>}
    </>:<>
      {history.isLoading&&<p role="status">Loading history…</p>}
      {history.isError&&<p role="alert" className="text-red-700">History could not be loaded.</p>}
      <p className="mb-3 text-xs text-slate-500">Events retained by the existing importer and local asset history. Missing old/new values are not reconstructed.</p>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500"><tr><th className="p-2">Date</th><th className="p-2">Type</th><th className="p-2">Actor</th><th className="p-2">Details</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{(history.data??[]).map((h)=><tr key={h.uid}>
          <td className="p-2 align-top">{when(h.timestamp)}</td><td className="p-2 align-top">{h.type}</td>
          <td className="p-2 align-top">{h.author}</td><td className="max-w-md whitespace-pre-wrap break-words p-2 align-top">{h.details||"—"}</td>
        </tr>)}</tbody>
      </table></div>
      {history.data?.length===0&&<p className="text-sm text-slate-500">No history available.</p>}
    </>}
  </section>;
}
