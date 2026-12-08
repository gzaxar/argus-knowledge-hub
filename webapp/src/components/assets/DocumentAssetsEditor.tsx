import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Asset } from "../../api/types";
import { documentsApi } from "../../api/client";
import { isLive } from "../../lib/liveRecords";
import { AssetMultiPicker } from "../AssetMultiPicker";

export function DocumentAssetsEditor({ documentUid, assets, linked }: {
  documentUid: string; assets: Asset[]; linked: string[];
}) {
  const client = useQueryClient();
  const [chosen, setChosen] = useState<string[]>([]);
  const [failures, setFailures] = useState<string[]>([]);
  const link = useMutation({
    mutationFn: async () => {
      const existing = await documentsApi.listRelations(documentUid);
      const present = new Set(existing.filter((r) => r.to_type === "asset" && r.relation_type === "describes").map((r) => r.to_uid));
      const failed: string[] = [];
      for (const uid of chosen) {
        if (present.has(uid)) continue;
        try { await documentsApi.addRelation(documentUid, { to_type: "asset", to_uid: uid, relation_type: "describes" }); }
        catch { failed.push(uid); }
      }
      return failed;
    },
    onSuccess: async (failed) => {
      setFailures(failed); setChosen(failed);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["document-relations", documentUid] }),
        client.invalidateQueries({ queryKey: ["hub-document", documentUid] }),
        client.invalidateQueries({ queryKey: ["hub-asset"] }),
      ]);
    },
  });
  return <section aria-label="Link assets" className="mt-4 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3">
    <h3 className="text-sm font-semibold text-slate-800">Link assets</h3>
    <p className="my-2 text-xs text-slate-600">Select the devices this document describes. One document can apply to several assets.</p>
    <fieldset disabled={link.isPending} className="space-y-2">
      <AssetMultiPicker subjectFirst={false} options={assets.filter((a) => isLive(a) && !linked.includes(a.uid))} value={chosen} onChange={(v) => { setChosen(v); setFailures([]); }} />
      <button type="button" disabled={!chosen.length || link.isPending} onClick={() => link.mutate()}
        className="rounded bg-indigo-700 px-3 py-1.5 text-sm text-white disabled:opacity-50">
        {link.isPending ? "Linking…" : `Link selected assets (${chosen.length})`}
      </button>
    </fieldset>
    {link.isSuccess && !failures.length && <p role="status" className="mt-2 text-sm text-emerald-700">Assets linked.</p>}
    {failures.length > 0 && <p role="alert" className="mt-2 text-sm text-red-700">Some links failed. Successful links were saved; retry the remaining selection.</p>}
    {link.isError && <p role="alert" className="mt-2 text-sm text-red-700">Could not load document links. Please try again.</p>}
  </section>;
}
