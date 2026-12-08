import { PdfFileIcon } from "../../components/PdfFileName";
import { isPdfFile } from "../../lib/pdfFile";
import { ask, notify } from "../../lib/dialogs";
import { OwnerBadge } from "../../components/OwnerBadge";
import { SuggestFromFile } from "../../components/SuggestFromFile";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ApiError,
  assetSubresourcesApi,
  assetsApi,
  attachmentsApi,
  graphApi,
  linksApi,
  membersApi,
  relationsApi,
  schemasApi,
} from "../../api/client";
import { LABEL_ISSUERS, LABEL_TYPES } from "../../api/types";
import { AttributeValue } from "../../components/AttributeValue";
import { AuthenticatedImage } from "../../components/AuthenticatedImage";
import { ImageSlot } from "../../components/ImageSlot";
import { isScannableType, LabelCode, printLabel } from "../../components/LabelCode";
import { LabelScanner } from "../../components/LabelScanner";
import { RelationGraph } from "../../components/RelationGraph";
import { TransferItemAction } from "../../components/TransferItemAction";
import { effectiveAttributes, inheritedKeys, oneVendorField } from "../../lib/schemaAttributes";
import { empty } from "../../components/AttributeFields";
import { ModelComponents } from "../../components/ModelComponents";
import { assetDisplayName } from "../../lib/assetPresentation";
import { AssetContextPanel } from "../../components/hub/ContextPanels";
import { SemanticRelated } from "../../components/SemanticRelated";
import { LocationCard } from "../../components/LocationCard";
import { IndoorCard } from "../../components/IndoorCard";
import { RackCard } from "../../components/RackCard";
import { useCurrentWorkspaceId } from "../../api/useCurrentWorkspaceId";
import { openInWorkspace } from "../../api/session";
import { ExportMenu } from "../../components/ExportMenu";
import { FollowButton } from "../../components/FollowButton";
import { useShowKeys } from "../../api/displayPrefs";

/** The records a relation's target text names: the list's label exactly, else a key or a name exactly (any case),
 *  else the one whose label holds the text. Several or none: the person picks from the list. */
export function resolveTarget(text: string, records: { uid: string; name: string; key?: string | null }[]): string[] {
  const t = text.trim().toLowerCase();
  if (!t) return [];
  const label = (x: { name: string; key?: string | null }) => (x.key ? `${x.name} (${x.key})` : x.name).toLowerCase();
  for (const match of [(x: typeof records[number]) => label(x) === t,
                       (x: typeof records[number]) => (x.key ?? "").toLowerCase() === t,
                       (x: typeof records[number]) => x.name.toLowerCase() === t]) {
    const hits = records.filter(match);
    if (hits.length) return hits.map((x) => x.uid);
  }
  return records.filter((x) => label(x).includes(t)).map((x) => x.uid);
}

function SectionCard({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </div>
  );
}

async function downloadAttachment(uid: string, filename: string) {
  const url = await attachmentsApi.fetchBlobUrl(uid);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function AssetDetail() {
  const currentWorkspaceForLocation = useCurrentWorkspaceId();
  const showKeys = useShowKeys();
  const { uid } = useParams<{ uid: string }>();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [commentText, setCommentText] = useState("");
  const [commentAuthor, setCommentAuthor] = useState("web-user");
  const [showEmpty, setShowEmpty] = useState(false);
  const [relationTarget, setRelationTarget] = useState("");
  const [relationType, setRelationType] = useState("");
  const [relationTargetText, setRelationTargetText] = useState("");
  // Why Add did nothing: the text names no record, or several (it used to do nothing, silently).
  const [relationProblem, setRelationProblem] = useState<string | null>(null);
  const targetLabel = (x: { name: string; key?: string | null }) => (x.key ? `${x.name} (${x.key})` : x.name);
  const [showGraph, setShowGraph] = useState(false);
  const [labelType, setLabelType] = useState<string>(LABEL_TYPES[0]);
  const [labelValue, setLabelValue] = useState("");
  const [labelIssuer, setLabelIssuer] = useState<string>(LABEL_ISSUERS[0]);
  const [scanning, setScanning] = useState(false);

  const asset = useQuery({
    queryKey: ["assets", uid],
    queryFn: () => assetsApi.get(uid!),
    enabled: !!uid,
  });
  const schema = useQuery({
    queryKey: ["schemas", asset.data?.schema_uid],
    queryFn: () => schemasApi.get(asset.data!.schema_uid),
    enabled: !!asset.data,
  });
  const allSchemas = useQuery({ queryKey: ["schemas"], queryFn: schemasApi.list });
  const allAssets = useQuery({ queryKey: ["assets"], queryFn: () => assetsApi.list() });
  const members = useQuery({ queryKey: ["members"], queryFn: membersApi.directory });
  // A person's name where we know them; otherwise what was recorded (an e-mail, an import's name).
  const who = (id: string | null | undefined) => {
    const m = id ? members.data?.find((x) => x.user_id === id) : undefined;
    return m ? m.name || m.email : id;
  };
  const relations = useQuery({ queryKey: ["relations"], queryFn: relationsApi.list });
  const attachments = useQuery({
    queryKey: ["attachments", uid],
    queryFn: () => attachmentsApi.list(uid!),
    enabled: !!uid,
  });
  const history = useQuery({
    queryKey: ["asset-history", uid],
    queryFn: () => assetSubresourcesApi.history(uid!),
    enabled: !!uid,
  });
  const comments = useQuery({
    queryKey: ["asset-comments", uid],
    queryFn: () => assetSubresourcesApi.comments(uid!),
    enabled: !!uid,
  });
  const labels = useQuery({
    queryKey: ["asset-labels", uid],
    queryFn: () => assetSubresourcesApi.labels(uid!),
    enabled: !!uid,
  });

  const deleteMutation = useMutation({
    mutationFn: () => assetsApi.delete(uid!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assets"] });
      navigate("/assets/search");
    },
    onError: () => notify("Delete failed."),
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => attachmentsApi.upload(uid!, file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["attachments", uid] }),
  });
  const deleteAttachmentMutation = useMutation({
    mutationFn: attachmentsApi.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["attachments", uid] }),
  });
  // Avatar changes touch both the object and its attachment list: an
  // uploaded avatar is stored as an attachment, and clearing one puts that
  // picture back among them.
  const invalidateAvatar = () => {
    queryClient.invalidateQueries({ queryKey: ["assets", uid] });
    queryClient.invalidateQueries({ queryKey: ["attachments", uid] });
    queryClient.invalidateQueries({ queryKey: ["assets"] });
  };
  const uploadAvatarMutation = useMutation({
    mutationFn: (file: File) => assetsApi.uploadAvatar(uid!, file),
    onSuccess: invalidateAvatar,
  });
  const setAvatarMutation = useMutation({
    mutationFn: (attachmentUid: string) => assetsApi.setAvatarFromAttachment(uid!, attachmentUid),
    onSuccess: invalidateAvatar,
  });
  const clearAvatarMutation = useMutation({
    mutationFn: () => assetsApi.clearAvatar(uid!),
    onSuccess: invalidateAvatar,
  });
  const addCommentMutation = useMutation({
    mutationFn: () => assetSubresourcesApi.addComment(uid!, commentAuthor, commentText),
    onSuccess: () => {
      setCommentText("");
      queryClient.invalidateQueries({ queryKey: ["asset-comments", uid] });
    },
  });
  // The relations the hub knows the meaning of: one of these counts in impact and root-cause analysis.
  const knownRelations = useQuery({ queryKey: ["relation-semantics"], queryFn: graphApi.relationSemantics, staleTime: 3600_000 });
  const addRelationMutation = useMutation({
    mutationFn: (target: string) => relationsApi.create(uid!, target, relationType.trim()),
    onSuccess: () => {
      setRelationTarget("");
      setRelationTargetText("");
      queryClient.invalidateQueries({ queryKey: ["relations"] });
      queryClient.invalidateQueries({ queryKey: ["assets", uid] });
    },
  });
  const deleteRelationMutation = useMutation({
    mutationFn: relationsApi.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["relations"] }),
  });
  const addLabelMutation = useMutation({
    mutationFn: () =>
      assetSubresourcesApi.addLabel(uid!, {
        type: labelType,
        value: labelValue,
        issuer: labelIssuer,
      }),
    onSuccess: () => {
      setLabelValue("");
      queryClient.invalidateQueries({ queryKey: ["asset-labels", uid] });
    },
  });
  const deleteLabelMutation = useMutation({
    mutationFn: (labelUid: string) => assetSubresourcesApi.deleteLabel(uid!, labelUid),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["asset-labels", uid] }),
  });

  if (asset.isLoading) return <p className="text-sm text-slate-500">Loading…</p>;
  if (!asset.data) return <NotHere uid={uid!} />;

  const a = asset.data;
  const allAttrDefs = effectiveAttributes(schema.data, allSchemas.data);
  const attrDefs = oneVendorField(allAttrDefs, a.attributes, "page");
  const inherited = inheritedKeys(schema.data, allAttrDefs);
  // Only what has a value; the type's other fields one click away (a Switch need not list PBS segments).
  const filledDefs = attrDefs.filter((d) => !empty(a.attributes[d.key ?? d.name]));
  const assetName = (id: string) => allAssets.data?.find((x) => x.uid === id)?.name ?? id;
  const outbound = relations.data?.filter((r) => r.from_asset_uid === a.uid) ?? [];
  const inbound = relations.data?.filter((r) => r.to_asset_uid === a.uid) ?? [];
  const visibleAttachments = attachments.data?.filter((att) => att.uid !== a.avatar_icon_uid) ?? [];

  return (
    <div>
      {showGraph && <RelationGraph assetUid={a.uid} onClose={() => setShowGraph(false)} />}
      {scanning && (
        <LabelScanner
          title="Scan a code for this object"
          onClose={() => setScanning(false)}
          onScan={(value) => {
            // Filling the field rather than saving straight away: the type
            // and issuer still need picking, and a misread should be
            // correctable before it becomes a label.
            setLabelValue(value);
            setLabelType(value.startsWith("http") ? "qrcode" : "barcode");
            setScanning(false);
          }}
        />
      )}

      {/* On a phone the actions go under the title instead of squeezing it to a word per line. */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <ImageSlot
            attachmentUid={a.avatar_icon_uid}
            fallbackText={a.name}
            alt={a.name}
            size={64}
            busy={uploadAvatarMutation.isPending}
            onPick={(file) => uploadAvatarMutation.mutate(file)}
            onClear={() => clearAvatarMutation.mutate()}
          />
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 break-words text-xl font-semibold text-slate-900 sm:text-2xl">
              {assetDisplayName(a)}
              {a.is_global && (
                <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-700">
                  Global
                </span>
              )}
              <OwnerBadge workspaceId={a.workspace_id} />
              {(a.record_status === "Retired" || a.record_status === "Merged") && (
                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-xs font-medium text-slate-700"
                      title="No longer in use: its history and links stay, but search, lists and Ask do not offer it.">
                  {a.record_status}
                </span>
              )}
            </h1>
            {assetDisplayName(a) !== a.name && <p className="text-xs text-slate-500">Source name: {a.name}</p>}
            <p className="break-all text-sm text-slate-500 sm:break-normal">
              {showKeys && <>{a.key} · </>}
              {/* The type, once, opening its definition: "Ion Pump · schema: Ion Pump" said it twice. */}
              <Link to={`/schemas/${a.schema_uid}`} className="hover:underline" title="Open the type">
                {schema.data?.name ?? a.type}
              </Link>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FollowButton subject="asset" uid={a.uid} />
          <Link
            to={`/assets/${a.uid}/edit`}
            className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Edit
          </Link>
          <ExportMenu kind="asset" uid={a.uid}
                      className="rounded border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50" />
          <TransferItemAction kind="asset" uid={a.uid} />
          <button
            onClick={async () => {
              // Say what hangs on it first: a ticket loses its subject, a procedure the thing it describes.
              let hangs = "";
              try {
                const d = await assetsApi.dependents(a.uid);
                const parts = [
                  d.tickets ? `${d.tickets} ticket${d.tickets === 1 ? "" : "s"} (${d.open_tickets} open) will lose their object` : "",
                  d.documents ? `${d.documents} document link${d.documents === 1 ? "" : "s"} will be removed` : "",
                  d.relations ? `${d.relations} relation${d.relations === 1 ? "" : "s"} will go with it` : "",
                ].filter(Boolean);
                if (parts.length) hangs = `\n\n${parts.join("; ")}.`;
              } catch { /* the question is still asked, without the counts */ }
              if (await ask(`Delete object "${a.name}"? This cannot be undone.${hangs}`)) deleteMutation.mutate();
            }}
            disabled={deleteMutation.isPending}
            className="rounded border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            Delete
          </button>
        </div>
      </div>

      <AssetContextPanel assetUid={a.uid} />

      {/* Closed until wanted: open, it pushed the record's own attributes below the fold. */}
      <details className="group mt-6 rounded-lg border border-slate-200 bg-white" data-testid="complete-from-file">
        <summary className="cursor-pointer list-none px-4 py-3 text-sm">
          <span className="font-medium text-slate-900">Complete from a file</span>
          <span className="ml-2 text-slate-500">a datasheet, a nameplate photo or a note</span>
          <span className="float-right text-slate-400 group-open:rotate-90">›</span>
        </summary>
        <div className="border-t border-slate-100 p-2">
          <SuggestFromFile assetUid={a.uid} />
        </div>
      </details>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard title="Attributes">
          {attrDefs.length === 0 ? (
            <p className="text-sm text-slate-400">This schema has no attributes defined.</p>
          ) : (
            <>
            {filledDefs.length === 0 && <p className="text-sm text-slate-400">No field filled in yet.</p>}
            <dl className="space-y-1.5 text-sm">
              {(showEmpty ? attrDefs : filledDefs).map((attr) => {
                const long = attr.type === "text" || attr.key === "components";
                return (
                <div key={attr.id ?? attr.name} className={long ? "space-y-1" : "flex justify-between gap-4"}>
                  <dt className="text-slate-500">
                    {attr.name}
                    {inherited.has(attr.key ?? attr.name) && (
                      <span className="ml-1 text-[10px] uppercase tracking-wide text-slate-400">
                        inherited
                      </span>
                    )}
                  </dt>
                  <dd className={long ? "text-slate-900" : "text-right text-slate-900"}>
                    {attr.key === "components" ? (
                      <ModelComponents value={a.attributes.components} />
                    ) : (
                    <AttributeValue
                      attribute={attr}
                      value={a.attributes[attr.key ?? attr.name]}
                      assets={allAssets.data}
                      members={members.data}
                    />
                    )}
                  </dd>
                </div>
                );
              })}
            </dl>
            {filledDefs.length < attrDefs.length && (
              <button type="button" onClick={() => setShowEmpty((v) => !v)}
                      className="mt-3 text-xs text-indigo-600 hover:text-indigo-800">
                {showEmpty ? "Hide the empty fields" : `Show ${attrDefs.length - filledDefs.length} empty fields`}
              </button>
            )}
            </>
          )}
        </SectionCard>

        <SectionCard
          title="Relations"
          action={
            (outbound.length > 0 || inbound.length > 0) && (
              <button
                onClick={() => setShowGraph(true)}
                className="text-xs text-indigo-600 hover:text-indigo-800"
              >
                View graph
              </button>
            )
          }
        >
          <div className="space-y-3 text-sm">
            <RelationList title="Outbound" relations={outbound}
                          other={(r) => r.to_asset_uid} name={assetName} outbound
                          onRemove={(id) => deleteRelationMutation.mutate(id)} />
            <RelationList title="Inbound" relations={inbound}
                          other={(r) => r.from_asset_uid} name={assetName} outbound={false}
                          onRemove={(id) => deleteRelationMutation.mutate(id)} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!relationType.trim()) { setRelationProblem("Say which relation (e.g. part of, powers, located in)."); return; }
              const found = relationTarget ? [relationTarget] : resolveTarget(relationTargetText, (allAssets.data ?? []).filter((x) => x.uid !== a.uid));
              if (found.length === 1) { setRelationProblem(null); addRelationMutation.mutate(found[0]); return; }
              setRelationProblem(found.length === 0
                ? `No record is called “${relationTargetText.trim()}”: type part of its name or key and pick it from the list.`
                : `${found.length} records match “${relationTargetText.trim()}”: pick one from the list.`);
            }}
            className="mt-3 flex gap-2"
          >
            <input
              list="relation-targets" placeholder="Target: type its name or key…"
              value={relationTargetText}
              onChange={(e) => {
                setRelationTargetText(e.target.value);
                setRelationProblem(null);
                const hit = allAssets.data?.find((x) => x.uid !== a.uid && targetLabel(x) === e.target.value);
                setRelationTarget(hit ? hit.uid : "");
              }}
              className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <datalist id="relation-targets">
              {(allAssets.data ?? []).filter((x) => x.uid !== a.uid).map((x) => <option key={x.uid} value={targetLabel(x)} />)}
            </datalist>
            <input
              value={relationType}
              onChange={(e) => setRelationType(e.target.value)}
              list="relation-types"
              placeholder="relation…"
              title={knownRelations.data?.relations[relationType]?.note || undefined}
              className="w-36 rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <datalist id="relation-types">
              {Object.keys(knownRelations.data?.relations ?? {}).sort().map((name) => <option key={name} value={name} />)}
            </datalist>
            <button
              type="submit"
              className="rounded bg-slate-900 px-3 py-1 text-xs text-white hover:bg-slate-800"
            >
              Add
            </button>
          </form>
          {relationProblem && <p role="alert" className="mt-1 text-[11px] text-rose-700">{relationProblem}</p>}
          {knownRelations.data && relationType.trim() && !knownRelations.data.relations[relationType.trim()] && (
            <p className="mt-1 text-[11px] text-amber-700">
              “{relationType.trim()}” is not a relation ARGUS knows the meaning of: it is kept as a plain link and does
              not count in impact or root-cause analysis. Pick one from the list for that.
            </p>
          )}
        </SectionCard>

        <SectionCard
          title="Attachments"
          action={
            <button
              onClick={() => fileInputRef.current?.click()}
              className="text-xs text-slate-600 hover:text-slate-900"
            >
              + Upload
            </button>
          }
        >
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadMutation.mutate(file);
              e.target.value = "";
            }}
          />
          <ul className="space-y-2 text-sm">
            {visibleAttachments.map((att) => {
              const isImage = (att.mime_type ?? "").startsWith("image/");
              return (
                <li key={att.uid} className="flex items-center gap-3">
                  {isImage ? (
                    <AuthenticatedImage
                      uid={att.uid}
                      alt={att.filename}
                      className="h-10 w-10 shrink-0 rounded border border-slate-200 bg-white object-contain"
                    />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50 text-[10px] uppercase text-slate-400">
                      {isPdfFile({ filename: att.filename, mimeType: att.mime_type })
                        ? <PdfFileIcon className="h-7 w-6" />
                        : (att.filename.split(".").pop() ?? "file").slice(0, 4)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate">
                    {att.filename}{" "}
                    <span className="text-xs text-slate-400">
                      ({att.file_size ? `${Math.round(att.file_size / 1024)} KB` : "?"})
                    </span>
                  </span>
                  <span className="flex shrink-0 gap-3">
                    {isImage && (
                      <button
                        onClick={() => setAvatarMutation.mutate(att.uid)}
                        className="text-xs text-slate-600 hover:text-slate-900"
                      >
                        Set as avatar
                      </button>
                    )}
                    <button
                      onClick={() => downloadAttachment(att.uid, att.filename)}
                      className="text-xs text-indigo-600 hover:text-indigo-800"
                    >
                      Download
                    </button>
                    <button
                      onClick={() => deleteAttachmentMutation.mutate(att.uid)}
                      className="text-xs text-red-500 hover:text-red-700"
                    >
                      Delete
                    </button>
                  </span>
                </li>
              );
            })}
            {visibleAttachments.length === 0 && (
              <p className="text-slate-400">No attachments.</p>
            )}
          </ul>
        </SectionCard>

        <SectionCard title="Labels">
          <ul className="space-y-3 text-sm">
            {labels.data?.map((l) => (
              <li key={l.uid} className="flex items-start gap-3">
                {isScannableType(l.type) && (
                  <LabelCode type={l.type} value={l.value} size={64} />
                )}
                <div className="min-w-0 flex-1">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                    {l.type}
                  </span>{" "}
                  <span className="break-all">{l.value}</span>
                  <div className="mt-0.5 text-xs text-slate-400">
                    issued by {l.issuer}
                    {l.verified && <span className="ml-1 text-green-600">· verified</span>}
                  </div>
                </div>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <button
                    onClick={() => printLabel(l, { name: a.name, key: a.key })}
                    className="text-xs text-indigo-600 hover:text-indigo-800"
                  >
                    Print
                  </button>
                  <button
                    onClick={() => deleteLabelMutation.mutate(l.uid)}
                    className="text-xs text-red-500 hover:text-red-700"
                  >
                    Remove
                  </button>
                </span>
              </li>
            ))}
            {labels.data?.length === 0 && <p className="text-slate-400">No labels yet.</p>}
          </ul>
          {addLabelMutation.isError && (
            <p className="mt-2 text-xs text-red-600">
              {(addLabelMutation.error as ApiError)?.detail ?? "Could not add this label."}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (labelValue.trim()) addLabelMutation.mutate();
            }}
            className="mt-3 flex gap-2"
          >
            <select
              aria-label="Label kind"
              value={labelType}
              onChange={(e) => setLabelType(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            >
              {LABEL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <input
              value={labelValue}
              onChange={(e) => setLabelValue(e.target.value)}
              placeholder="Value"
              className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() => setScanning(true)}
              className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
              title="Scan a code with the camera"
            >
              Scan
            </button>
            <select
              aria-label="Who issued the label"
              value={labelIssuer}
              onChange={(e) => setLabelIssuer(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            >
              {LABEL_ISSUERS.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded bg-slate-900 px-3 py-1 text-xs text-white hover:bg-slate-800"
            >
              Add
            </button>
          </form>
        </SectionCard>

        <LocationCard uid={a.uid} editable={a.workspace_id === currentWorkspaceForLocation} />
        <IndoorCard uid={a.uid} editable={a.workspace_id === currentWorkspaceForLocation} />
        <RackCard uid={a.uid} type={a.type} />

        <SectionCard title="Related by meaning">
          <SemanticRelated kind="asset" uid={a.uid} />
        </SectionCard>

        <SectionCard title="History">
          <ul className="space-y-2 text-sm">
            {history.data?.map((h) => (
              <li key={h.uid} className="border-l-2 border-slate-200 pl-2">
                <p className="text-slate-900">
                  {h.type} — <span className="text-slate-500">{who(h.author)}</span>
                </p>
                <p className="text-xs text-slate-400">
                  {new Date(h.timestamp).toLocaleString()}
                </p>
              </li>
            ))}
            {history.data?.length === 0 && <p className="text-slate-400">No history yet.</p>}
          </ul>
        </SectionCard>

        <SectionCard title="Comments">
          <ul className="space-y-2 text-sm">
            {comments.data?.map((c) => (
              <li key={c.uid}>
                <p className="text-slate-900">{c.text}</p>
                <p className="text-xs text-slate-400">
                  {who(c.author)} · {new Date(c.created).toLocaleString()}
                </p>
              </li>
            ))}
            {comments.data?.length === 0 && <p className="text-slate-400">No comments yet.</p>}
          </ul>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (commentText.trim()) addCommentMutation.mutate();
            }}
            className="mt-3 space-y-2"
          >
            <input
              value={commentAuthor}
              onChange={(e) => setCommentAuthor(e.target.value)}
              className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
              placeholder="Your name"
            />
            <textarea
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              rows={2}
              className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
              placeholder="Add a comment…"
            />
            <button
              type="submit"
              className="rounded bg-slate-900 px-3 py-1 text-xs text-white hover:bg-slate-800"
            >
              Comment
            </button>
          </form>
        </SectionCard>
      </div>
    </div>
  );
}


/** A record not found in this workspace: if it is in another one the person may read (a link from elsewhere, or a
 *  tab whose workspace was changed), say which and open it there. */
function NotHere({ uid }: { uid: string }) {
  const here = useCurrentWorkspaceId();
  const where = useQuery({ queryKey: ["asset-where", uid], queryFn: () => linksApi.resolve(`/asset/${uid}`), retry: false });
  const ws = where.data?.workspace_id;
  if (where.isLoading) return <p className="text-sm text-slate-500">Looking for it…</p>;
  if (ws && ws !== here) {
    return (
      <div className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950" role="status">
        <p><b>{where.data?.name ?? uid}</b> is in the workspace <b>{ws}</b>, not in this one.</p>
        <button type="button" onClick={() => openInWorkspace(ws, `/assets/${uid}`, here)}
                className="mt-2 rounded bg-amber-700 px-3 py-1 text-white hover:bg-amber-800">Open it there</button>
      </div>
    );
  }
  return <p className="text-sm text-red-600">Asset not found.</p>;
}

/** How many of one kind of relation are shown before "show all": a place with forty records in it, or a switch with
 *  every port connected, made Relations longer than the rest of the page. */
export const RELATIONS_SHOWN = 5;

type RelationRow = { id: number; relation_type: string; from_asset_uid: string; to_asset_uid: string; derivation?: string | null };

/** One direction's relations, by kind, each kind with its count and its first few; the rest on request. */
export function RelationList({ title, relations, other, name, outbound, onRemove }: {
  title: string; relations: RelationRow[]; other: (r: RelationRow) => string; name: (uid: string) => string;
  outbound: boolean; onRemove: (id: RelationRow["id"]) => void;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const kinds = new Map<string, RelationRow[]>();
  for (const r of relations) kinds.set(r.relation_type, [...(kinds.get(r.relation_type) ?? []), r]);
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        {title} {relations.length > 0 && `(${relations.length})`}
      </p>
      {relations.length === 0 && <p className="text-slate-400">None</p>}
      {[...kinds.entries()].map(([kind, rows]) => {
        const all = open[kind] || rows.length <= RELATIONS_SHOWN + 1;
        const shown = all ? rows : rows.slice(0, RELATIONS_SHOWN);
        return (
          <div key={kind} data-relation-kind={kind}>
            {rows.length > 1 && <p className="mt-1 text-[11px] text-slate-500">{kind} ({rows.length})</p>}
            {shown.map((r) => (
              <div key={r.id} className="flex items-center justify-between">
                <span>
                  {outbound ? <>{r.relation_type} → <Link to={`/assets/${other(r)}`} className="hover:underline">{name(other(r))}</Link></>
                    : <><Link to={`/assets/${other(r)}`} className="hover:underline">{name(other(r))}</Link> → {r.relation_type}</>}
                </span>
                {r.derivation && r.derivation !== "ledger" ? (
                  <span className="text-[11px] text-slate-400"
                        title="Follows from other facts (a location, an installation, a port): change those, not this">derived</span>
                ) : (
                  <button onClick={() => onRemove(r.id)} className="text-xs text-red-500 hover:text-red-700">Remove</button>
                )}
              </div>
            ))}
            {rows.length > shown.length && (
              <button type="button" onClick={() => setOpen({ ...open, [kind]: true })} className="text-xs text-indigo-600 hover:underline">
                show all {rows.length} “{kind}”
              </button>
            )}
            {open[kind] && rows.length > RELATIONS_SHOWN + 1 && (
              <button type="button" onClick={() => setOpen({ ...open, [kind]: false })} className="ml-2 text-xs text-slate-500 hover:underline">
                show fewer
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

