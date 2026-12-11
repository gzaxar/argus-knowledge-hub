import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { documentsApi } from "../../api/client";
import { useCurrentWorkspaceId } from "../../api/useCurrentWorkspaceId";
import { useRights } from "../../lib/permissions";
import { RecordPicker } from "../RecordPicker";

/** Uses existing document relations: a document's UID, never its title or an IP. */
export function AssetDocumentLinker({ assetUid, linked = [] }: { assetUid: string; linked?: string[] }) {
  const ws = useCurrentWorkspaceId();
  const rights = useRights();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const docs = useQuery({ queryKey: ["documents"], queryFn: () => documentsApi.list(),
    enabled: open && rights.can_modify_documents });
  const link = useMutation({
    mutationFn: async (documentUid: string) => {
      // Re-read before writing: an inherited document may already have a direct relation too.
      const existing = await documentsApi.listRelations(documentUid);
      if (!existing.some((r) => r.to_type === "asset" && r.to_uid === assetUid && r.relation_type === "describes")) {
        await documentsApi.addRelation(documentUid, { to_type: "asset", to_uid: assetUid, relation_type: "describes" });
      }
      return documentUid;
    },
    onSuccess: async (documentUid) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["hub-asset", assetUid] }),
        client.invalidateQueries({ queryKey: ["hub-document", documentUid] }),
        client.invalidateQueries({ queryKey: ["document-relations", documentUid] }),
      ]);
    },
  });
  if (!rights.can_modify_documents) return null;
  return <div className="space-y-2 border-t border-slate-100 pt-3">
    <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}
      className="rounded border border-indigo-200 px-3 py-1.5 text-sm text-indigo-700">Link existing document</button>
    {open && <div className="space-y-2">
      <p className="text-xs text-slate-500">Choose a document owned by this workspace. The same document can describe several assets.</p>
      {docs.isLoading && <p role="status">Loading documents…</p>}
      {docs.isError && <p role="alert" className="text-sm text-red-700">Documents could not be loaded.</p>}
      <RecordPicker key={assetUid} disabled={link.isPending || docs.isLoading || docs.isError}
        placeholder="Search existing documents…"
        options={(docs.data ?? []).filter((d) => d.workspace_id === ws && !d.retired_at && !linked.includes(d.uid))
          .map((d) => ({ uid: d.uid, label: d.title, sub: d.code }))}
        onPick={(uid) => link.mutate(uid)} />
      {link.isSuccess && <p role="status" className="text-sm text-emerald-700">Document linked. <Link className="underline" to={`/documents/${link.data}`}>Open document</Link></p>}
      {link.isError && <p role="alert" className="text-sm text-red-700">Could not link the document: {(link.error as Error).message}</p>}
    </div>}
  </div>;
}
