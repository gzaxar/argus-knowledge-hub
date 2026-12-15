import { loadSession } from "./session";
import type {
  AdminService, PortalAssistResult, MyRequestDetail, MyRequestSummary, PortalCatalogue, PortalForm, PortalSite,
  RequestTypeInput, RoutePreview, ServiceDesk, ServiceDeskOptions, ServiceInput, ServiceDeskSettings, SubmitPayload,
  SubmitReceipt, TicketServiceRequest, WorkspaceQueues,
} from "./portalTypes";
import type {
  ArchiveManifest,
  ExportView,
  ImportView,
  OriginChainCheck,
  PortabilityConfig, PortabilityFollow, PortabilityJob, PortabilitySchedule, PortabilitySetup, SetupRepository,
  ProvenanceView,
  ReconciliationReport,
} from "./portabilityTypes";
import type {
  AppSchema,
  StorageCleanupPreview,
  StorageCleanupResult,
  GroupDomainsResult,
  UserRemovalPreview,
  Asset,
  AssetComment,
  AssetHistory,
  AssetInput,
  AssetLabel,
  AssetLabelInput,
  AssetLabelSearchResult,
  AssetTicket,
  Attachment,
  AppDocument,
  BulkDeleteResult,
  DocumentInput,
  DocumentUpdateInput,
  DocumentRevision,
  DocumentRevisionInput,
  DocumentRelation,
  DocumentFolder, DocumentNavigationSnapshot, DocumentNavigationPreview,
  GlobalValue,
  GlobalValueInput,
  Icon,
  IconUpdate,
  ImportConfig,
  ImportConfigInput,
  ImportConfigUpdateInput,
  ImportInput,
  ImportJob,
  Issue,
  IssueComment,
  IssueInput,
  AdminUser,
  CleanupOptions,
  CleanupResult,
  DefaultAccess,
  IntegrityReport,
  Me,
  Member,
  MemberCandidate,
  MemberDirectoryEntry,
  MemberInput,
  MyWorkspace,
  RelinkResult,
  AISuggestion,
  AIStatus,
  DraftDocumentResult,
  DraftTicketResult,
  PhotoIdentification,
  ReviewDocumentResult,
  SuggestRunResult,
  LLMCheckResult,
  LLMConfig,
  LLMConfigInput,
  ModelSetting,
  ModelTestResult,
  MarkdownImportResult,
  Relation,
  RetypeResult,
  TransferJob,
  TransferRequest,
  Workspace,
  WorkspaceUpdateInput,
  SchemaInput,
  WorkspaceDetail,
  IssueHistoryEntry,
  IssueLinks,
  IssueAssetLink,
  IssueDocumentLink,
  IssueTicketLink,
  Role,
  RoleBinding,
  RoleBindingInput,
  InvitationResult,
  SiteGroupGrant,
  SiteGroupGrantPreview,
  AccessEvent,
  WhoHasAccess,
  SiteMoveAccess,
  GroupMovePreview,
  DirectoryGroup,
  DirectoryGroupMember,
  ScopedAdministrator,
  DirectoryStatus,
  EffectivePermissions,
  Graph,
  GraphSummary,
  AskResult,
  AskConversation,
  AskAction,
  HelpHit,
  HelpTopic,
  HelpTopicSummary,
  AskConversationDetail,
  AskFeedbackResult,
  Statistics,
  Activity,
  ActivityPage,
  TemplateListing,
  TemplateChoice,
  TemplateVariant,
  OfficialTemplate,
  TemplateComparison,
  TemplateProblem,
  TemplateDescription,
  ReshapeSource,
  ReshapeResult,
  ReshapeSaved,
  ReshapeGeneration,
  ChatEvent,
  KnowledgeStatus,
  SemanticGraph,
  ImpactResult,
  RootCauseResult,
  BeamSystem,
  BeamPathGraph,
  BeamElementContext, BeamModelV2, BeamVocabulary, AssetSyncStatus, AssetSyncApply, AssetSyncApplied, AssetBinding,
  BeamRecord,
  BeamModelSummary,
  BeamModelCheck,
  BeamConversionReport,
  BeamImportReport,
  CanonicalBeamModel,
  WorkspaceIdRule,
  AssetKeyRule,
  CatalogueMapping,
  MappingItem,
  MappingVocabulary,
  PlanEntry,
  MappingSourceType,
  WorkspaceIdSuggestion,
  StorageAdminReport, StoragePlanned, WorkspaceStorage, QuotasOverview, QuotaDefinition, QuotaStatus,
} from "./types";
import type {
  AssetContext,
  DocumentContext,
  HubOverview,
  HubSearchResult,
  TicketContext,
} from "./hubTypes";
import type {
  AccessPointView,
  AddressUse,
  NotificationView,
  EmailPreferences,
  WorkspaceSubscription,
  AccessReviewView,
  AttachmentCheck,
  RetentionClass,
  RetentionView,
  RetirementStatus,
  MigrationPlanView,
  QueueDashboard,
  GoldenIncident,
  GoldenRun,
  EquipmentClassView,
  EquipmentClassReport,
  ClassReview,
  MigrationRow,
  RoleTemplate,
  Rehearsal,
  TicketTransitions,
  WorkflowDef,
  AuditDigestView,
  AuditEntry,
  BulkChangeView,
  EquipmentState,
  SpareView,
  ValueHistory,
  Decision as LedgerDecision,
  DomainDetail,
  DomainView,
  InstallationView,
  LookupHit,
  ReconciliationBody,
  RecordFacts,
  RecordTickets,
  ReviewQueue,
  RuleEntry,
  SegmentPort,
  TemporalValue,
  TicketLinkView,
  FollowState,
} from "./ledgerTypes";

/** What a refused request says to a person: the API's own message (`detail`, or its `error`/`message`), a
 *  validation's fields and reasons, else the status — never the JSON body itself. */
export function readableError(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const parts = detail.map((d) => {
      const x = d as { loc?: unknown[]; msg?: string };
      const field = Array.isArray(x.loc) ? x.loc.filter((l) => l !== "body").join(".") : "";
      return x.msg ? (field ? `${field}: ${x.msg}` : x.msg) : null;
    }).filter(Boolean);
    if (parts.length) return parts.join("; ");
  }
  if (detail && typeof detail === "object") {
    const o = detail as { error?: unknown; message?: unknown };
    if (typeof o.error === "string" && o.error) return o.error;
    if (typeof o.message === "string" && o.message) return o.message;
  }
  if (status === 401) return "You are not signed in any more: sign in again.";
  if (status === 403) return "You are not allowed to do this here.";
  if (status === 404) return "Not found: it may have been removed.";
  if (status >= 500) return `The server failed (${status}): try again in a moment.`;
  return `The request was refused (${status}).`;
}

export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown) {
    super(readableError(status, body));
    this.status = status;
    this.body = body;
  }

  /** The message the API meant for a person — FastAPI puts it in `detail`.
   * Null when the body carries no readable message, so callers can fall back
   * to their own wording rather than showing a JSON dump. */
  get detail(): string | null {
    const detail = (this.body as { detail?: unknown } | null)?.detail;
    return typeof detail === "string" ? detail : null;
  }
}

/** The workspace's name a person typed to confirm a dangerous action (docs/dangerous-actions.md). */
export const confirmHeader = (name: string) => ({ "X-Confirm-Workspace": encodeURIComponent(name.trim()) });

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const session = await loadSession();
  if (!session) throw new Error("Not signed in");

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${session.token}`);
  // A call about a named workspace (a page under /workspaces/:id) says so itself; the rest act in the current one.
  if (session.workspaceId && !headers.has("X-Workspace-Id")) headers.set("X-Workspace-Id", session.workspaceId);
  if (!(init.body instanceof FormData) && init.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  const resp = await fetch(`${session.baseUrl}${path}`, { ...init, headers });
  if (resp.status === 204) return undefined as T;

  const text = await resp.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!resp.ok) throw new ApiError(resp.status, data);
  return data as T;
}

export async function checkHealth(baseUrl: string): Promise<boolean> {
  try {
    const resp = await fetch(`${baseUrl}/health`);
    return resp.ok;
  } catch {
    return false;
  }
}

export async function checkToken(): Promise<boolean> {
  try {
    // Who the token is, not what it reads: a personal token with no workspace (a help-centre requester's) is valid
    // too, and /v1/schemas would refuse it for want of a workspace.
    await request("/v1/me");
    return true;
  } catch {
    return false;
  }
}

const json = (body: unknown) => JSON.stringify(body);

function authHeaders(session: { token: string; workspaceId?: string }): HeadersInit {
  const headers: Record<string, string> = { Authorization: `Bearer ${session.token}` };
  if (session.workspaceId) headers["X-Workspace-Id"] = session.workspaceId;
  return headers;
}

export const schemasApi = {
  list: () => request<AppSchema[]>("/v1/schemas"),
  /** The checks a field may be given (MAC, IP address, web address…). */
  attributeChecks: () => request<{ id: string; checks: string; normalizes: boolean }[]>("/v1/schemas/attribute-checks"),
  get: (uid: string) => request<AppSchema>(`/v1/schemas/${uid}`),
  create: (input: SchemaInput) =>
    request<AppSchema>("/v1/schemas", { method: "POST", body: json(input) }),
  update: (uid: string, input: Partial<SchemaInput>) =>
    request<AppSchema>(`/v1/schemas/${uid}`, { method: "PUT", body: json(input) }),
  delete: (uid: string, confirmName: string) =>
    request<void>(`/v1/schemas/${uid}`, { method: "DELETE", headers: confirmHeader(confirmName) }),
  uploadIcon: async (uid: string, file: File): Promise<AppSchema> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const form = new FormData();
    form.append("file", file);
    const resp = await fetch(`${session.baseUrl}/v1/schemas/${uid}/icon`, {
      method: "POST",
      headers: authHeaders(session),
      body: form,
    });
    const data = await resp.json();
    if (!resp.ok) throw new ApiError(resp.status, data);
    return data as AppSchema;
  },
  setIconFromLibrary: (uid: string, iconUid: string) =>
    request<AppSchema>(`/v1/schemas/${uid}/icon/${iconUid}`, { method: "PUT" }),
  clearIcon: (uid: string) => request<AppSchema>(`/v1/schemas/${uid}/icon`, { method: "DELETE" }),
};

export const assetsApi = {
  list: (schemaUid?: string) =>
    request<Asset[]>(`/v1/assets${schemaUid ? `?schema_uid=${schemaUid}` : ""}`),
  /** The uids of the records whose key, name, a label (QR code, barcode, former key, alias), serial,
   *  inventory number or MAC contains this. */
  matching: (q: string, includeRetired = false) =>
    request<{ uid: string }[]>(`/v1/assets?q=${encodeURIComponent(q)}&sort=key&limit=500${includeRetired ? "&include_retired=true" : ""}`).then(
      (rows) => new Set(rows.map((r) => r.uid)),
    ),
  get: (uid: string) => request<Asset>(`/v1/assets/${uid}`),
  create: (input: AssetInput) =>
    request<Asset>("/v1/assets", { method: "POST", body: json(input) }),
  /** `workspaceId`: the record's own workspace, when it is not the current one (a shared record, such as the
   *  catalogue's models): the edit is made, and its permission checked, there. */
  update: (uid: string, input: Partial<AssetInput>, workspaceId?: string) =>
    request<Asset>(`/v1/assets/${uid}`, { method: "PUT", body: json(input),
                                          ...(workspaceId ? { headers: { "X-Workspace-Id": workspaceId } } : {}) }),
  /** The key a new record of this type would get; nothing is reserved. */
  nextKey: (schemaUid?: string) =>
    request<{ key: string; pattern: string }>(
      `/v1/assets/next-key${schemaUid ? `?schema_uid=${encodeURIComponent(schemaUid)}` : ""}`,
    ),
  delete: (uid: string) => request<void>(`/v1/assets/${uid}`, { method: "DELETE" }),
  /** What points at a record: its tickets, the documents about it, its relations. Asked before deleting it. */
  dependents: (uid: string) =>
    request<{ tickets: number; open_tickets: number; documents: number; relations: number }>(`/v1/assets/${uid}/dependents`),
  bulkDelete: (uids: string[]) =>
    request<BulkDeleteResult>("/v1/assets/bulk-delete", { method: "POST", body: json({ uids }) }),
  uploadAvatar: async (uid: string, file: File): Promise<Asset> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const form = new FormData();
    form.append("file", file);
    const resp = await fetch(`${session.baseUrl}/v1/assets/${uid}/avatar`, {
      method: "POST",
      headers: authHeaders(session),
      body: form,
    });
    const data = await resp.json();
    if (!resp.ok) throw new ApiError(resp.status, data);
    return data as Asset;
  },
  setAvatarFromAttachment: (uid: string, attachmentUid: string) =>
    request<Asset>(`/v1/assets/${uid}/avatar/${attachmentUid}`, { method: "PUT" }),
  clearAvatar: (uid: string) => request<Asset>(`/v1/assets/${uid}/avatar`, { method: "DELETE" }),
};

export const relationsApi = {
  list: () => request<Relation[]>("/v1/relations"),
  create: (fromAssetUid: string, toAssetUid: string, relationType: string) =>
    request<Relation>("/v1/relations", {
      method: "POST",
      body: json({
        from_asset_uid: fromAssetUid,
        to_asset_uid: toAssetUid,
        relation_type: relationType,
      }),
    }),
  delete: (id: number) => request<void>(`/v1/relations/${id}`, { method: "DELETE" }),
};

export const issuesApi = {
  list: (schemaUid?: string) =>
    request<Issue[]>(`/v1/issues${schemaUid ? `?schema_uid=${schemaUid}` : ""}`),
  get: (uid: string) => request<Issue>(`/v1/issues/${uid}`),
  create: (input: IssueInput) =>
    request<Issue>("/v1/issues", { method: "POST", body: json(input) }),
  update: (uid: string, input: Partial<IssueInput>) =>
    request<Issue>(`/v1/issues/${uid}`, { method: "PUT", body: json(input) }),
  delete: (uid: string) => request<void>(`/v1/issues/${uid}`, { method: "DELETE" }),
  bulkDelete: (uids: string[]) =>
    request<BulkDeleteResult>("/v1/issues/bulk-delete", { method: "POST", body: json({ uids }) }),
  labels: () => request<string[]>("/v1/issues/labels"),
  listComments: (uid: string) =>
    request<IssueComment[]>(`/v1/issues/${uid}/comments`),
  /** `audience`: "internal" (a note for staff, the default) or "requester" (a public reply on a portal request). */
  addComment: (uid: string, author: string, body: string, audience: "internal" | "requester" = "internal") =>
    request<IssueComment>(`/v1/issues/${uid}/comments`, {
      method: "POST",
      body: json({ uid: crypto.randomUUID(), author, body, audience }),
    }),
  /** The portal request behind a ticket, for its staff; 404 when it did not come from the portal. */
  serviceRequest: (uid: string) => request<TicketServiceRequest>(`/v1/issues/${uid}/service-request`),
  setAttachmentAudience: (uid: string, attachmentUid: string, audience: "internal" | "requester") =>
    request<Attachment>(`/v1/issues/${uid}/attachments/${attachmentUid}/audience`, {
      method: "PUT", body: json({ audience }),
    }),
};

export const assetSubresourcesApi = {
  history: (assetUid: string) =>
    request<AssetHistory[]>(`/v1/assets/${assetUid}/history`),
  comments: (assetUid: string) =>
    request<AssetComment[]>(`/v1/assets/${assetUid}/comments`),
  addComment: (assetUid: string, author: string, text: string) => {
    const now = new Date().toISOString();
    return request<AssetComment>(`/v1/assets/${assetUid}/comments`, {
      method: "POST",
      body: json({ uid: crypto.randomUUID(), author, text, created: now, updated: now }),
    });
  },
  tickets: (assetUid: string) =>
    request<AssetTicket[]>(`/v1/assets/${assetUid}/tickets`),
  labels: (assetUid: string) => request<AssetLabel[]>(`/v1/assets/${assetUid}/labels`),
  addLabel: (assetUid: string, input: AssetLabelInput) => {
    const now = new Date().toISOString();
    return request<AssetLabel>(`/v1/assets/${assetUid}/labels`, {
      method: "POST",
      body: json({
        uid: crypto.randomUUID(),
        created_at: now,
        updated_at: now,
        ...input,
      }),
    });
  },
  deleteLabel: (assetUid: string, labelUid: string) =>
    request<void>(`/v1/assets/${assetUid}/labels/${labelUid}`, { method: "DELETE" }),
};

export const labelsApi = {
  search: (query?: { search?: string; type?: string }) => {
    const params = new URLSearchParams();
    if (query?.search) params.set("search", query.search);
    if (query?.type) params.set("type", query.type);
    const qs = params.toString();
    return request<AssetLabelSearchResult[]>(`/v1/labels${qs ? `?${qs}` : ""}`);
  },
};

export type ExportKind = "document" | "asset" | "ticket";

const EXPORT_PATHS: Record<ExportKind, string> = { document: "documents", asset: "assets", ticket: "issues" };

/** A document, asset or ticket as Markdown — the download, and the text the
 * print view (and so the PDF) is made from. */
export const exportApi = {
  markdown: async (kind: ExportKind, uid: string, revisionUid?: string | null) => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const query = revisionUid ? `?revision_uid=${encodeURIComponent(revisionUid)}` : "";
    const resp = await fetch(`${session.baseUrl}/v1/${EXPORT_PATHS[kind]}/${encodeURIComponent(uid)}/markdown${query}`, {
      headers: authHeaders(session),
    });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    const name = /filename="([^"]+)"/.exec(resp.headers.get("Content-Disposition") ?? "")?.[1] ?? `${uid}.md`;
    return { text: await resp.text(), filename: name, baseUrl: session.baseUrl };
  },

  /** Save the record as a PDF the server lays out (A4, its pictures included): one click, no print dialog. */
  downloadPdf: async (kind: ExportKind, uid: string, revisionUid?: string | null) => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const query = revisionUid ? `?revision_uid=${encodeURIComponent(revisionUid)}` : "";
    const resp = await fetch(`${session.baseUrl}/v1/${EXPORT_PATHS[kind]}/${encodeURIComponent(uid)}/pdf${query}`, {
      headers: authHeaders(session),
    });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    const name = /filename="([^"]+)"/.exec(resp.headers.get("Content-Disposition") ?? "")?.[1] ?? `${uid}.pdf`;
    const url = URL.createObjectURL(await resp.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    a.click();
    URL.revokeObjectURL(url);
  },

  /** Save the Markdown file. Its links to attachments are made absolute, so
   * outside ARGUS they still say where each file is. */
  downloadMarkdown: async (kind: ExportKind, uid: string, revisionUid?: string | null) => {
    const { text, filename, baseUrl } = await exportApi.markdown(kind, uid, revisionUid);
    const absolute = text.replace(/\]\(\/v1\/attachments\//g, `](${baseUrl}/v1/attachments/`);
    const url = URL.createObjectURL(new Blob([absolute], { type: "text/markdown;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: filename });
    a.click();
    URL.revokeObjectURL(url);
  },
};

export interface AttachmentAbout {
  uid: string; filename: string; mime_type: string | null; size_bytes: number | null; workspace_id: string;
  asset_uid: string | null; document_uid: string | null;
}

export const attachmentsApi = {
  list: (assetUid: string) =>
    request<Attachment[]>(`/v1/attachments?asset_uid=${assetUid}`),
  upload: async (assetUid: string, file: File): Promise<Attachment> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const form = new FormData();
    form.append("file", file);
    const resp = await fetch(
      `${session.baseUrl}/v1/attachments?asset_uid=${assetUid}`,
      { method: "POST", headers: authHeaders(session), body: form },
    );
    const data = await resp.json();
    if (!resp.ok) throw new ApiError(resp.status, data);
    return data as Attachment;
  },
  // The download endpoint requires the Bearer header, so a plain <img src=""> /
  // <a href=""> can't hit it directly — fetch as a blob and hand back an object
  // URL the caller is responsible for revoking (URL.revokeObjectURL) when done.
  /** An attachment's content as text — for the SVG sheets of a drawing,
   * which are rendered inline rather than shown through an <img>. */
  fetchText: async (uid: string): Promise<string> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}/v1/attachments/${uid}`, {
      headers: authHeaders(session),
    });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    return resp.text();
  },

  /** `workspaceId`: read it in that workspace (a link's file, of a workspace other than the current one). */
  fetchBlobUrl: async (uid: string, workspaceId?: string): Promise<string> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}/v1/attachments/${uid}`, {
      headers: authHeaders(workspaceId ? { ...session, workspaceId } : session),
    });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    const blob = await resp.blob();
    return URL.createObjectURL(blob);
  },
  delete: (uid: string) => request<void>(`/v1/attachments/${uid}`, { method: "DELETE" }),
  /** What a link to a file opens: its name and kind, and the workspace to read it in. */
  about: (uid: string) => request<AttachmentAbout>(`/v1/attachments/${uid}/about`),
};

/** The shared icon library types are chosen from — upload once, reuse
 * anywhere, unlike an object's avatar or a one-off attachment. */
export const iconsApi = {
  list: () => request<Icon[]>("/v1/icons"),
  upload: async (file: File, name?: string): Promise<Icon> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const form = new FormData();
    form.append("file", file);
    if (name) form.append("name", name);
    const resp = await fetch(`${session.baseUrl}/v1/icons`, {
      method: "POST",
      headers: authHeaders(session),
      body: form,
    });
    const data = await resp.json();
    if (!resp.ok) throw new ApiError(resp.status, data);
    return data as Icon;
  },
  update: (uid: string, input: IconUpdate) =>
    request<Icon>(`/v1/icons/${uid}`, { method: "PUT", body: json(input) }),
  delete: (uid: string) => request<void>(`/v1/icons/${uid}`, { method: "DELETE" }),
  fetchBlobUrl: async (uid: string): Promise<string> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}/v1/icons/${uid}`, {
      headers: authHeaders(session),
    });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    const blob = await resp.blob();
    return URL.createObjectURL(blob);
  },
};

export const globalValuesApi = {
  list: () => request<GlobalValue[]>("/v1/global-values"),
  get: (uid: string) => request<GlobalValue>(`/v1/global-values/${uid}`),
  create: (input: GlobalValueInput) =>
    request<GlobalValue>("/v1/global-values", { method: "POST", body: json(input) }),
  update: (uid: string, input: Partial<GlobalValueInput>) =>
    request<GlobalValue>(`/v1/global-values/${uid}`, { method: "PUT", body: json(input) }),
  delete: (uid: string) => request<void>(`/v1/global-values/${uid}`, { method: "DELETE" }),
};

export const importsApi = {
  list: () => request<ImportJob[]>("/v1/imports"),
  get: (uid: string) => request<ImportJob>(`/v1/imports/${uid}`),
  create: (input: ImportInput) =>
    request<ImportJob>("/v1/imports", { method: "POST", body: json(input) }),
};

export const catalogueMappingApi = {
  sources: (workspaceId: string, kind: "catalogue" | "records" = "catalogue", target?: string) =>
    request<MappingSourceType[]>(
      `/v1/catalogue-mappings/sources?workspace_id=${encodeURIComponent(workspaceId)}&kind=${kind}` +
        (target ? `&target_workspace_id=${encodeURIComponent(target)}` : ""),
    ),
  vocabulary: (id: string) => request<MappingVocabulary>(`/v1/catalogue-mappings/${id}/vocabulary`),
  setPlan: (
    id: string,
    typeUid: string,
    input: {
      target_type_uid?: string;
      share?: boolean;
      fixed?: Record<string, string>;
      companions?: Record<
        string,
        {
          type_uid?: string;
          verb?: string;
          from_companion?: boolean;
          label?: string;
          suffix?: string;
          fixed?: Record<string, string>;
          share?: boolean;
        } | null
      >;
      fields?: Record<
        string,
        {
          kind: string;
          target?: string | null;
          values?: Record<string, string>;
          verb?: string | null;
          reverse?: boolean;
          text_to?: string;
          create_type?: string | null;
          companion?: string;
          create_missing?: boolean;
        }
      >;
      relations?: Record<string, { verb: string | null; reverse: boolean }>;
    },
  ) => request<PlanEntry>(`/v1/catalogue-mappings/${id}/plan/${typeUid}`, { method: "PUT", body: json(input) }),
  recheck: (id: string) =>
    request<{ rows: number; warnings: number }>(`/v1/catalogue-mappings/${id}/recheck`, { method: "POST" }),
  share: (id: string) => request<{ shared: number }>(`/v1/catalogue-mappings/${id}/share`, { method: "POST" }),
  list: () => request<CatalogueMapping[]>("/v1/catalogue-mappings"),
  get: (id: string) => request<CatalogueMapping>(`/v1/catalogue-mappings/${id}`),
  start: (input: {
    kind?: "catalogue" | "records";
    source_workspace_id: string;
    target_workspace_id: string;
    type_uids: string[];
    use_ai: boolean;
  }) => request<CatalogueMapping>("/v1/catalogue-mappings", { method: "POST", body: json(input) }),
  decide: (
    id: string,
    itemId: string,
    input: {
      status?: string;
      fields?: Record<string, string>;
      vendor?: string;
      action?: string;
      merge_into_uid?: string;
      attributes?: Record<string, unknown>;
    },
  ) => request<MappingItem>(`/v1/catalogue-mappings/${id}/items/${itemId}`, { method: "PATCH", body: json(input) }),
  decideMany: (id: string, input: { item_ids?: string[]; status?: string; min_confidence?: number; type_uid?: string }) =>
    request<{ changed: number; errors: { item: string; error: string }[] }>(`/v1/catalogue-mappings/${id}/items`, {
      method: "POST",
      body: json(input),
    }),
  apply: (id: string, keepText = false) =>
    request<{
      applied: number;
      failed: { source_key: string; error: string }[];
      carried: Record<string, number>;
      relations?: number;
      relations_failed?: { verb: string; error: string }[];
    }>(
      `/v1/catalogue-mappings/${id}/apply${keepText ? "?keep_text=true" : ""}`,
      { method: "POST" },
    ),
  shareReferences: (id: string) =>
    request<{ shared: number }>(`/v1/catalogue-mappings/${id}/share-references`, { method: "POST" }),
  fillReferences: (id: string) =>
    request<{ records: number; filled: number; still_hidden: number }>(
      `/v1/catalogue-mappings/${id}/fill-references`,
      { method: "POST" },
    ),
  carry: (id: string) =>
    request<{ rows: number; failed: { source_key: string; error: string }[]; carried: Record<string, number> }>(
      `/v1/catalogue-mappings/${id}/carry`,
      { method: "POST" },
    ),
  undo: (id: string) =>
    request<{ retired: number; relations_removed?: number }>(`/v1/catalogue-mappings/${id}/undo`, { method: "POST" }),
};

export const transfersApi = {
  list: () => request<TransferJob[]>("/v1/transfers"),
  get: (uid: string) => request<TransferJob>(`/v1/transfers/${uid}`),
  create: (input: TransferRequest) =>
    request<TransferJob>("/v1/transfers", { method: "POST", body: json(input) }),
  /** The reconciliation report of a transfer, before it runs: nothing changes (docs/sites.md, rule 5). */
  preview: (input: TransferRequest) =>
    request<TransferPreview>("/v1/transfers/preview", { method: "POST", body: json(input) }),
};

export interface TransferPreview {
  source: string;
  target: string;
  mode: "copy" | "move";
  records: { uid: string; key: string; name: string; type: string; is_global: boolean; site_shared_after: boolean }[];
  indoors: {
    levels: { uid: string; place_uid: string; name: string }[];
    plans: { uid: string; place_uid: string; name: string; files_present: boolean; placed_on_map: boolean; residual_m: number | null }[];
  };
  placements: { record: string; name: string; place_uid: string | null; plan_uid: string | null; eligible: boolean; why: string | null }[];
  placed_inside: { record: { uid: string; key: string; name: string; workspace_id: string }; keeps_placement: boolean; why: string | null }[];
  references: {
    kind: "relation" | "attribute"; relation_type?: string; attributes?: string[]; to?: string;
    from: { uid: string; key: string; name: string; workspace_id: string } | null;
    resolves_after: boolean; resolves_if_not_global?: boolean; why: string | null;
  }[];
  labels_carried: number;
  problems: string[];
  clean: boolean;
}

export const importConfigsApi = {
  list: () => request<ImportConfig[]>("/v1/import-configs"),
  get: (uid: string) => request<ImportConfig>(`/v1/import-configs/${uid}`),
  create: (input: ImportConfigInput) =>
    request<ImportConfig>("/v1/import-configs", { method: "POST", body: json(input) }),
  update: (uid: string, input: ImportConfigUpdateInput) =>
    request<ImportConfig>(`/v1/import-configs/${uid}`, { method: "PUT", body: json(input) }),
  delete: (uid: string) => request<void>(`/v1/import-configs/${uid}`, { method: "DELETE" }),
  run: (uid: string) =>
    request<ImportConfig>(`/v1/import-configs/${uid}/run`, { method: "POST" }),
};

/** The user guide (backend/app/help/guide). */
export const helpApi = {
  topics: () => request<HelpTopicSummary[]>("/v1/help"),
  topic: (slug: string) => request<HelpTopic>(`/v1/help/${encodeURIComponent(slug)}`),
  search: (q: string) => request<HelpHit[]>(`/v1/help/search?q=${encodeURIComponent(q)}`),
};

export const workspacesApi = {
  me: () => request<Me>("/v1/me"),
  listMine: () => request<MyWorkspace[]>("/v1/me/workspaces"),
  /** `id` omitted: the server derives it from the name by the
   * installation's rule, so a stale form cannot make one that breaks it. */
  create: (name: string, id?: string, packages: string[] = [], catalogueWorkspaceId?: string) =>
    request<MyWorkspace>("/v1/workspaces", {
      method: "POST",
      body: json({ name, ...(id ? { id } : {}), packages,
                   ...(catalogueWorkspaceId ? { catalogue_workspace_id: catalogueWorkspaceId } : {}) }),
    }),
  suggestId: (name: string) =>
    request<WorkspaceIdSuggestion>(
      `/v1/workspaces/suggest-id?name=${encodeURIComponent(name)}`,
    ),
  idRule: () => request<WorkspaceIdRule>("/v1/workspaces/id-rule"),
  saveIdRule: (input: WorkspaceIdRule) =>
    request<WorkspaceIdRule>("/v1/workspaces/id-rule", {
      method: "PUT",
      body: json(input),
    }),
  keyRule: (workspaceId: string) => request<AssetKeyRule>(`/v1/workspaces/${workspaceId}/key-rule`),
  saveKeyRule: (workspaceId: string, pattern: string) =>
    request<AssetKeyRule>(`/v1/workspaces/${workspaceId}/key-rule`, {
      method: "PUT",
      body: json({ pattern }),
    }),
  get: (workspaceId: string) => request<WorkspaceDetail>(`/v1/workspaces/${workspaceId}`),
  update: (workspaceId: string, input: WorkspaceUpdateInput, confirmName?: string) =>
    request<Workspace>(`/v1/workspaces/${workspaceId}`, {
      method: "PUT", body: json(input), headers: confirmName ? confirmHeader(confirmName) : undefined }),
  delete: (workspaceId: string, confirmName: string) =>
    request<void>(`/v1/workspaces/${workspaceId}`, { method: "DELETE", headers: confirmHeader(confirmName) }),
  integrityReport: (workspaceId: string) =>
    request<IntegrityReport>(`/v1/workspaces/${workspaceId}/integrity-report`),
  relink: (workspaceId: string) =>
    request<{ relink: RelinkResult; report: IntegrityReport }>(
      `/v1/workspaces/${workspaceId}/relink`,
      { method: "POST" },
    ),
  cleanup: (workspaceId: string, options: CleanupOptions, confirmName?: string) =>
    request<{ cleanup: CleanupResult; report: IntegrityReport }>(
      `/v1/workspaces/${workspaceId}/cleanup`,
      { method: "POST", body: json(options), headers: confirmName ? confirmHeader(confirmName) : undefined },
    ),
  setDefaultAccess: (workspaceId: string, input: DefaultAccess) =>
    request<WorkspaceDetail>(`/v1/workspaces/${workspaceId}/default-access`, {
      method: "PUT",
      body: json(input),
    }),
  listMembers: (workspaceId: string) =>
    request<Member[]>(`/v1/workspaces/${workspaceId}/members`),
  /** People who have signed in, matching `q` by e-mail or name: whom one can add as a member. */
  memberCandidates: (workspaceId: string, q: string) =>
    request<MemberCandidate[]>(`/v1/workspaces/${workspaceId}/member-candidates?${new URLSearchParams({ q })}`),
  upsertMember: (workspaceId: string, input: MemberInput) =>
    request<Member>(`/v1/workspaces/${workspaceId}/members`, { method: "PUT", body: json(input) }),
  removeMember: (workspaceId: string, userId: string) =>
    request<void>(`/v1/workspaces/${workspaceId}/members/${userId}`, { method: "DELETE" }),
  listUsers: () => request<AdminUser[]>("/v1/admin/users"),
  /** What removing a person from ARGUS would change; nothing changes. */
  userRemoval: (userId: string) => request<UserRemovalPreview>(`/v1/admin/users/${userId}/removal`),
  /** Remove a person from ARGUS: their e-mail address, typed to confirm, goes with it for the server to check. */
  removeUser: (userId: string, typedEmail: string) =>
    request<UserRemovalPreview>(`/v1/admin/users/${userId}`, {
      method: "DELETE", headers: { "X-Confirm-User": encodeURIComponent(typedEmail.trim()) } }),
  setUserAdmin: (userId: string, isAdmin: boolean) =>
    request<AdminUser>(`/v1/admin/users/${userId}`, {
      method: "PUT",
      body: json({ is_admin: isAdmin }),
    }),
};

export const issueSubresourcesApi = {
  history: (uid: string) => request<IssueHistoryEntry[]>(`/v1/issues/${uid}/history`),
  attachments: (uid: string) => request<Attachment[]>(`/v1/issues/${uid}/attachments`),
  uploadAttachment: async (uid: string, file: File, audience: "internal" | "requester" = "internal"): Promise<Attachment> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const form = new FormData();
    form.append("file", file);
    const resp = await fetch(`${session.baseUrl}/v1/issues/${uid}/attachments?audience=${audience}`, {
      method: "POST",
      headers: authHeaders(session),
      body: form,
    });
    const data = await resp.json();
    if (!resp.ok) throw new ApiError(resp.status, data);
    return data as Attachment;
  },
};

export const issueLinksApi = {
  list: (uid: string) => request<IssueLinks>(`/v1/issues/${uid}/links`),
  linkAsset: (uid: string, assetUid: string, relation = "affects") =>
    request<IssueAssetLink>(`/v1/issues/${uid}/links/assets`, {
      method: "POST",
      body: json({ asset_uid: assetUid, relation }),
    }),
  unlinkAsset: (uid: string, assetUid: string) =>
    request<void>(`/v1/issues/${uid}/links/assets/${assetUid}`, { method: "DELETE" }),
  linkTicket: (uid: string, issueUid: string, relation = "relates") =>
    request<IssueTicketLink>(`/v1/issues/${uid}/links/tickets`, {
      method: "POST",
      body: json({ issue_uid: issueUid, relation }),
    }),
  unlinkTicket: (uid: string, linkId: number) =>
    request<void>(`/v1/issues/${uid}/links/tickets/${linkId}`, { method: "DELETE" }),
  linkDocument: (uid: string, documentUid: string, relation = "documents") =>
    request<IssueDocumentLink>(`/v1/issues/${uid}/links/documents`, {
      method: "POST",
      body: json({ document_uid: documentUid, relation }),
    }),
  unlinkDocument: (uid: string, relationId: number) =>
    request<void>(`/v1/issues/${uid}/links/documents/${relationId}`, { method: "DELETE" }),
};

export const membersApi = {
  directory: () => request<MemberDirectoryEntry[]>("/v1/members"),
  /** Who may change tickets here: the people an assignee picker offers. */
  assignable: () => request<MemberDirectoryEntry[]>("/v1/members?can_work=tickets"),
};

export const documentNavigationApi = {
  snapshot: () => request<DocumentNavigationSnapshot>("/v1/document-navigation"),
  preview: (uid: string, revisionUid?: string) => request<DocumentNavigationPreview>(
    `/v1/document-navigation/documents/${encodeURIComponent(uid)}/preview${revisionUid ? `?revision_uid=${encodeURIComponent(revisionUid)}` : ""}`),
  createFolder: (name: string, parent_uid: string | null, parent_document_uid: string | null = null) => request<DocumentFolder>("/v1/document-navigation/folders", {
    method: "POST", body: json({ name, parent_uid, parent_document_uid }),
  }),
  updateFolder: (uid: string, name: string, parent_uid: string | null, parent_document_uid: string | null = null) => request<DocumentFolder>(`/v1/document-navigation/folders/${encodeURIComponent(uid)}`, {
    method: "PUT", body: json({ name, parent_uid, parent_document_uid }),
  }),
  deleteFolder: (uid: string) => request<void>(`/v1/document-navigation/folders/${encodeURIComponent(uid)}`, { method: "DELETE" }),
  locate: (uid: string, location: { folder_uid?: string; parent_document_uid?: string }) => request<{ok: boolean}>(
    `/v1/document-navigation/documents/${encodeURIComponent(uid)}/location`, { method: "PUT", body: json(location) }),
  resetLocation: (uid: string) => request<void>(`/v1/document-navigation/documents/${encodeURIComponent(uid)}/location`, { method: "DELETE" }),
};

export const documentsApi = {
  list: (documentTypeUid?: string) =>
    request<AppDocument[]>(`/v1/documents${documentTypeUid ? `?document_type_uid=${documentTypeUid}` : ""}`),
  get: (uid: string) => request<AppDocument>(`/v1/documents/${uid}`),
  /** Which of the caller's workspaces holds a document, for a link opened in another one. */
  workspace: (uid: string) => request<{ workspace_id: string; name: string }>(`/v1/documents/${uid}/workspace`),
  create: (input: DocumentInput) =>
    request<AppDocument>("/v1/documents", { method: "POST", body: json(input) }),
  update: (uid: string, input: DocumentUpdateInput) =>
    request<AppDocument>(`/v1/documents/${uid}`, { method: "PUT", body: json(input) }),
  delete: (uid: string) => request<void>(`/v1/documents/${uid}`, { method: "DELETE" }),
  bulkDelete: (uids: string[]) =>
    request<BulkDeleteResult>("/v1/documents/bulk-delete", { method: "POST", body: json({ uids }) }),
  retire: (uid: string, reason: string) =>
    request<AppDocument>(`/v1/documents/${uid}/retire`, { method: "POST", body: json({ reason }) }),
  current: (uid: string) => request<DocumentRevision>(`/v1/documents/${uid}/current`),
  retention: (uid: string) => request<RetentionView>(`/v1/documents/${uid}/retention`),
  setRetention: (uid: string, retention_class: RetentionClass) =>
    request<RetentionView>(`/v1/documents/${uid}/retention`, { method: "PUT", body: json({ retention_class }) }),
  supersede: (uid: string, by_document_uid: string, reason: string) =>
    request<AppDocument>(`/v1/documents/${uid}/supersede`, { method: "POST", body: json({ by_document_uid, reason }) }),
  verifyAttachment: (attachmentUid: string) => request<AttachmentCheck>(`/v1/attachments/${attachmentUid}/verify`),

  listRevisions: (uid: string) => request<DocumentRevision[]>(`/v1/documents/${uid}/revisions`),
  createRevision: (uid: string, input: DocumentRevisionInput) =>
    request<DocumentRevision>(`/v1/documents/${uid}/revisions`, { method: "POST", body: json(input) }),
  getRevision: (uid: string, revUid: string) =>
    request<DocumentRevision>(`/v1/documents/${uid}/revisions/${revUid}`),
  updateRevision: (uid: string, revUid: string, input: DocumentRevisionInput) =>
    request<DocumentRevision>(`/v1/documents/${uid}/revisions/${revUid}`, {
      method: "PUT",
      body: json(input),
    }),
  submitRevision: (uid: string, revUid: string) =>
    request<DocumentRevision>(`/v1/documents/${uid}/revisions/${revUid}/submit`, { method: "POST" }),
  withdrawRevision: (uid: string, revUid: string) =>
    request<DocumentRevision>(`/v1/documents/${uid}/revisions/${revUid}/withdraw`, { method: "POST" }),
  approveRevision: (uid: string, revUid: string, comment?: string) =>
    request<DocumentRevision>(`/v1/documents/${uid}/revisions/${revUid}/approve`, {
      method: "POST",
      body: json({ comment }),
    }),
  rejectRevision: (uid: string, revUid: string, comment: string) =>
    request<DocumentRevision>(`/v1/documents/${uid}/revisions/${revUid}/reject`, {
      method: "POST",
      body: json({ comment }),
    }),
  publishRevision: (uid: string, revUid: string) =>
    request<DocumentRevision>(`/v1/documents/${uid}/revisions/${revUid}/publish`, { method: "POST" }),

  listRelations: (uid: string) => request<DocumentRelation[]>(`/v1/documents/${uid}/relations`),
  addRelation: (
    uid: string,
    input: { to_type: DocumentRelation["to_type"]; to_uid: string; relation_type: string },
  ) => request<DocumentRelation>(`/v1/documents/${uid}/relations`, { method: "POST", body: json(input) }),
  removeRelation: (uid: string, relationId: number) =>
    request<void>(`/v1/documents/${uid}/relations/${relationId}`, { method: "DELETE" }),

  /** Move a batch of documents onto one type. */
  retype: (uids: string[], documentTypeUid: string | null) =>
    request<RetypeResult>("/v1/documents/retype", {
      method: "POST",
      body: json({ uids, document_type_uid: documentTypeUid }),
    }),

  /** Markdown files (and the images they use) as documents. */
  importMarkdown: async (
    files: File[],
    documentTypeUid: string | null,
    publish = true,
  ): Promise<MarkdownImportResult> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const form = new FormData();
    for (const file of files) {
      // A folder picker knows the path inside the folder; a plain multi-file
      // input does not. Sending the path when there is one is what lets
      // `images/layout.png` in a body find the file it names.
      const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      form.append("files", file, path || file.name);
    }
    if (documentTypeUid) form.append("document_type_uid", documentTypeUid);
    if (!publish) form.append("publish", "false");
    const resp = await fetch(`${session.baseUrl}/v1/documents/import`, {
      method: "POST",
      headers: authHeaders(session),
      body: form,
    });
    const data = await resp.json();
    if (!resp.ok) throw new ApiError(resp.status, data);
    return data as MarkdownImportResult;
  },

  listRevisionAttachments: (uid: string, revUid: string) =>
    request<Attachment[]>(`/v1/documents/${uid}/revisions/${revUid}/attachments`),
  uploadRevisionAttachment: async (
    uid: string,
    revUid: string,
    file: File,
  ): Promise<Attachment> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const form = new FormData();
    form.append("file", file);
    const resp = await fetch(
      `${session.baseUrl}/v1/documents/${uid}/revisions/${revUid}/attachments`,
      { method: "POST", headers: authHeaders(session), body: form },
    );
    const data = await resp.json();
    if (!resp.ok) throw new ApiError(resp.status, data);
    return data as Attachment;
  },
};

export const rolesApi = {
  list: () => request<Role[]>("/v1/roles"),
  listBindings: (workspaceId: string) =>
    request<RoleBinding[]>(`/v1/workspaces/${workspaceId}/bindings`),
  inherited: (workspaceId: string) => request<SiteGroupGrant[]>(`/v1/workspaces/${workspaceId}/inherited-grants`),
  accessEvents: (workspaceId: string) => request<AccessEvent[]>(`/v1/workspaces/${workspaceId}/access-events`),
  whoHasAccess: (workspaceId: string) => request<WhoHasAccess>(`/v1/workspaces/${workspaceId}/who-has-access`),
  invite: (workspaceId: string, input: { emails: string; role_id?: string; send_email: boolean; message?: string;
                                          group_uid?: string; new_group?: string }) =>
    request<InvitationResult>(`/v1/workspaces/${workspaceId}/invitations`, { method: "POST", body: json(input) }),
  createBinding: (workspaceId: string, input: RoleBindingInput) =>
    request<RoleBinding>(`/v1/workspaces/${workspaceId}/bindings`, {
      method: "POST",
      body: json(input),
    }),
  deleteBinding: (workspaceId: string, bindingId: number) =>
    request<void>(`/v1/workspaces/${workspaceId}/bindings/${bindingId}`, { method: "DELETE" }),
  myPermissions: (workspaceId: string) =>
    request<EffectivePermissions>(`/v1/workspaces/${workspaceId}/my-permissions`),
};

export const directoryApi = {
  myGroups: () => request<DirectoryGroup[]>("/v1/groups/mine"),
  groups: (search?: string) =>
    request<DirectoryGroup[]>(`/v1/groups${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  groupMembers: (uid: string) => request<DirectoryGroupMember[]>(`/v1/groups/${uid}/members`),
  groupAdministrators: (uid: string) => request<ScopedAdministrator[]>(`/v1/groups/${uid}/administrators`),
  addGroupAdministrator: (uid: string, email: string) =>
    request<ScopedAdministrator>(`/v1/groups/${uid}/administrators`, { method: "POST", body: json({ email }) }),
  removeGroupAdministrator: (uid: string, userId: string) =>
    request<void>(`/v1/groups/${uid}/administrators/${encodeURIComponent(userId)}`, { method: "DELETE" }),
  allGroups: () => request<DirectoryGroup[]>("/v1/groups?include_inactive=true"),
  createGroup: (input: { name: string; description?: string; home_site_id?: string }) =>
    request<DirectoryGroup>("/v1/groups", { method: "POST", body: json(input) }),
  updateGroup: (uid: string, input: { name?: string; description?: string; active?: boolean }) =>
    request<DirectoryGroup>(`/v1/groups/${uid}`, { method: "PATCH", body: json(input) }),
  addGroupMembers: (uid: string, input: { emails: string; send_email: boolean; message?: string }) =>
    request<InvitationResult>(`/v1/groups/${uid}/members`, { method: "POST", body: json(input) }),
  moveGroup: (uid: string, homeSiteId: string | null, confirm: boolean) =>
    request<GroupMovePreview>(`/v1/groups/${uid}/home`, { method: "PUT", body: json({ home_site_id: homeSiteId, confirm }) }),
  /** A group by e-mail domain: `confirm` false gives the preview only. An empty list makes it ordinary again. */
  setGroupDomains: (uid: string, domains: string[], confirm: boolean) =>
    request<GroupDomainsResult>(`/v1/groups/${uid}/domains`, { method: "PUT", body: json({ domains, confirm }) }),
  removeGroupMember: (uid: string, userId: string) =>
    request<void>(`/v1/groups/${uid}/members/${encodeURIComponent(userId)}`, { method: "DELETE" }),
  status: () => request<DirectoryStatus>("/v1/directory/status"),
  sync: () => request<Record<string, unknown>>("/v1/directory/sync", { method: "POST" }),
};

export const graphApi = {
  summary: () => request<GraphSummary>("/v1/graph/summary"),
  /** The relations the hub knows the meaning of, and what a failure does along each. */
  relationSemantics: () =>
    request<{ layers: string[]; relations: Record<string, { layer: string; flows: string; carries: string | null; weak: boolean; note: string }> }>(
      "/v1/graph/relation-semantics"),
  /** The records whose written knowledge is about the same thing as this one's (the knowledge index). */
  semantic: (kind: "asset" | "ticket" | "document", uid: string, limit = 10) =>
    request<SemanticGraph>(`/v1/graph/semantic?${new URLSearchParams({ kind, uid, limit: String(limit) }).toString()}`),
  /** This failed: what it takes with it, how, and by which path. */
  impact: (uid: string, layers?: string[]) => {
    const q = new URLSearchParams({ uid });
    if (layers?.length) q.set("layers", layers.join(","));
    return request<ImpactResult>(`/v1/graph/impact?${q.toString()}`);
  },
  /** These misbehave (and these work): what would explain them, ranked, with the paths. */
  rootCause: (body: { symptoms: string[]; healthy?: string[]; layers?: string[]; top?: number }) =>
    request<RootCauseResult>("/v1/graph/root-cause", { method: "POST", body: json(body) }),
  walk: (params: {
    kind: string;
    uid: string;
    depth: number;
    kinds?: string[];
    maxNodes?: number;
  }) => {
    const query = new URLSearchParams({
      kind: params.kind,
      uid: params.uid,
      depth: String(params.depth),
    });
    if (params.kinds?.length) query.set("kinds", params.kinds.join(","));
    if (params.maxNodes) query.set("max_nodes", String(params.maxNodes));
    return request<Graph>(`/v1/graph?${query.toString()}`);
  },
};

export const attributeValuesApi = {
  /** Every value an indexed attribute already holds in this workspace —
   * the vocabulary offered as you type. */
  list: (appliesTo: "objects" | "tickets" | "documents", key: string) =>
    request<string[]>(
      `/v1/attribute-values?applies_to=${appliesTo}&key=${encodeURIComponent(key)}&limit=200`,
    ),
};

/** Guided and AI-assisted entry (asset-model-revision §23). */
export type IntakeKind = "asset" | "ticket" | "document";
export type IntakeSuggestion = {
  value: unknown;
  label: string | null;
  confidence: number | null;
  evidence: string | null;
  grounded: boolean;
  method: string;
};
export type IntakeLink = { uid: string; key: string; name: string; path: string; matched_on?: string };
export type GuideCheck = {
  id: string;
  level: "error" | "warning" | "info" | "ok";
  message: string;
  field: string | null;
  fix?: { field: string; value?: unknown; options?: (string | { uid: string; name: string; key?: string })[] };
  links?: IntakeLink[];
};
export type GuideResult = {
  kind: IntakeKind;
  ready: boolean;
  checks: GuideCheck[];
  steps: { id: string; label: string; done: boolean }[];
  next: { field: string; question: string } | null;
  /** Assets: whether the form offers a network port for the chosen type. */
  network_port?: { offered: boolean; port_type_uid: string | null; address_type_uid: string | null };
};
/** A record to make with the new one: its network port (with the MAC read), or its registered address. */
/** A port's own fields (core-objects Equipment Port): a network port's MAC, a serial port's settings. */
export type PortAttributes = {
  port_label?: string; port_kind?: string; mac?: string; link_speed?: string; port_role?: string; tcp_port?: number;
  operating_mode?: string; baud?: number; framing?: string; flow_control?: string; port_settings?: string;
};
export type CompanionProposal = {
  kind: "port" | "address";
  type_uid: string;
  relation: string;
  selected: boolean;
  attributes: PortAttributes & { ip?: string; hostname?: string };
  confidence: number | null;
  evidence: string | null;
  grounded: boolean;
  reason: string;
};
export type AssistResult = {
  run_id: string;
  profile_id?: string | null;
  fields: Record<string, IntakeSuggestion>;
  dropped: { field: string; reason: string; link?: IntakeLink }[];
  hypotheses: { text: string; class: string }[];
  message?: string | null;
  redacted?: number;
  guide: GuideResult;
  companions?: CompanionProposal[];
};

export type ProposeResult = {
  run_id: string;
  profile_id: string | null;
  proposed: { field: string; value: unknown; label: string | null; current: unknown; confidence: number | null; evidence: string | null }[];
  unchanged: string[];
  dropped: { field: string; reason: string; link?: IntakeLink }[];
  message?: string | null;
  /** Ports and addresses the file shows that the unit has not: made only when chosen. */
  companions?: CompanionProposal[];
  /** Values that differ on ports the unit has: proposed on those ports, for review. */
  port_changes?: { port: { uid: string; key: string; name: string; label: string | null }; field: string; value: unknown; current: unknown }[];
};
export type CompanionsMade = { ports: { uid: string; key: string; name: string }[]; addresses: { uid: string; key: string; name: string }[] };
export type ProfileEvaluation = {
  dataset_version: string;
  passed: boolean;
  overall: number | null;
  failures: string[];
  fields: Record<string, { expected: number; hit: number; wrong: number; missing: number; accuracy: number | null }>;
  by_tag: Record<string, number>;
  security: { injection_cases: number; injection_failures: unknown[]; secret_cases: number; secret_failures: unknown[] };
  latency_ms_p95: number | null;
  cases: number;
  errors: { case: string; error: string }[];
  regressions: { field: string; before: number; after: number }[];
  at: string;
};
export type IntakeProfileView = {
  id: string;
  kind: IntakeKind;
  model: string;
  vision_model: string | null;
  prompt_version: string;
  status: "candidate" | "active" | "retired";
  created_by: string;
  created_at: string;
  activated_by: string | null;
  activated_at: string | null;
  exception_reason: string | null;
  evaluation: ProfileEvaluation | null;
  current_dataset: string;
};
export type ProfilesView = {
  profiles: IntakeProfileView[];
  gates: Record<string, unknown>;
  prompt_version: string;
  datasets: Record<IntakeKind, { version: string; cases: number }>;
};

/** A multipart POST with the session's headers. */
async function upload<T>(path: string, fields: Record<string, string | File | undefined>): Promise<T> {
  const session = await loadSession();
  if (!session) throw new Error("Not signed in");
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) form.append(k, v);
  const resp = await fetch(`${session.baseUrl}${path}`, { method: "POST", headers: authHeaders(session), body: form });
  const data = await resp.json();
  if (!resp.ok) throw new ApiError(resp.status, data);
  return data as T;
}

/** A folder's files, each sent with its path in the folder (the browser's folder picker gives it), or one .zip. */
async function uploadFolder<T>(path: string, files: File[], fields: Record<string, string> = {}): Promise<T> {
  const session = await loadSession();
  if (!session) throw new Error("Not signed in");
  const form = new FormData();
  for (const f of files) form.append("files", f, f.webkitRelativePath || f.name);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const resp = await fetch(`${session.baseUrl}${path}`, { method: "POST", headers: authHeaders(session), body: form });
  const data = await resp.json();
  if (!resp.ok) throw new ApiError(resp.status, data);
  return data as T;
}

export interface WebFolderPreview {
  files: number;
  pages: { path: string; title: string; pictures: number; chars: number; links_to: string[] }[];
  unused: string[];
}
export interface WebFolderImported {
  documents: { uid: string; code: string; title: string; path: string; pictures: number; suggested: string[] }[];
  attached_to_first: string[];
  suggestions_failed: string[];
}

/** A web page saved as a folder (an HTML file and its pictures), imported as documents: one per page. */
export const webImportApi = {
  preview: (files: File[]) => uploadFolder<WebFolderPreview>("/v1/documents/import-web/preview", files),
  run: (files: File[], fields: { pages: string[]; document_type_uid?: string; confidentiality: string;
                                 authority_level: string; relate_asset?: string; suggest?: boolean }) =>
    uploadFolder<WebFolderImported>("/v1/documents/import-web", files, {
      pages: JSON.stringify(fields.pages), document_type_uid: fields.document_type_uid ?? "",
      confidentiality: fields.confidentiality, authority_level: fields.authority_level,
      relate_asset: fields.relate_asset ?? "", suggest: fields.suggest ? "true" : "false" }),
};

export const intakeApi = {
  guide: (kind: IntakeKind, draft: Record<string, unknown>) =>
    request<GuideResult>(`/v1/intake/guide/${kind}`, { method: "POST", body: json({ draft }) }),
  assist: (kind: IntakeKind, text: string, draft: Record<string, unknown>) =>
    request<AssistResult>(`/v1/intake/assist/${kind}`, { method: "POST", body: json({ text, draft }) }),
  /** Read a document source. Images use the workspace's vision model; other files are read locally. */
  extract: (file: File, confidentiality: "pubblico" | "interno" | "riservato" = "interno", documentUid?: string | null) =>
    upload<{ text: string; format: string; truncated: boolean; filename: string | null; figures?: number }>(
      "/v1/intake/extract", { file, confidentiality, ...(documentUid ? { document_uid: documentUid } : {}) }),
  /** A picture of a file being reworked (a PDF's plot), kept until the drafts are saved. */
  sourceImageBlobUrl: async (id: string): Promise<string> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}/v1/intake/source-images/${id}`, { headers: authHeaders(session) });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    return URL.createObjectURL(await resp.blob());
  },
  /** A file: a nameplate photo (assets), a datasheet, a Word or Excel file, an email. */
  assistFile: async (kind: IntakeKind, file: File, text: string, draft: Record<string, unknown>): Promise<AssistResult> =>
    upload<AssistResult>(`/v1/intake/assist/${kind}/file`, { file, text, draft: JSON.stringify(draft) }),
  /** What a file or a note says about an existing asset, as proposals for its owner. */
  propose: (assetUid: string, input: { file?: File; text?: string }) =>
    upload<ProposeResult>(`/v1/intake/propose/asset/${assetUid}`, { file: input.file, text: input.text ?? "" }),
  addCompanions: (assetUid: string, body: { ports: PortAttributes[]; addresses: { ip?: string; hostname?: string }[]; run_id?: string }) =>
    request<CompanionsMade>(`/v1/intake/propose/asset/${assetUid}/companions`, { method: "POST", body: json(body) }),
  decide: (claimId: string, action: "confirm" | "edit" | "reject", value?: unknown, reason?: string) =>
    request<{ action: string }>(`/v1/intake/proposals/${claimId}`, {
      method: "POST",
      body: json({ action, value, reason }),
    }),
  status: () => request<Record<IntakeKind, { profile_id: string; model: string; passed: boolean | null; exception: string | null } | null>>(
    "/v1/intake/status"),
  profiles: () => request<ProfilesView>("/v1/intake/profiles"),
  createProfile: (input: { kind: IntakeKind; model: string; vision_model?: string }) =>
    request<IntakeProfileView>("/v1/intake/profiles", { method: "POST", body: json(input) }),
  evaluateProfile: (id: string) => request<ProfileEvaluation>(`/v1/intake/profiles/${id}/evaluate`, { method: "POST" }),
  activateProfile: (id: string, reason: string, exception?: string) =>
    request<IntakeProfileView>(`/v1/intake/profiles/${id}/activate`, { method: "POST", body: json({ reason, exception }) }),
  retireProfile: (id: string, reason: string) =>
    request<IntakeProfileView>(`/v1/intake/profiles/${id}/retire`, { method: "POST", body: json({ reason }) }),
  outcome: (runId: string, recordUid: string, final: Record<string, unknown>) =>
    request<{ counts: Record<string, number> }>(`/v1/intake/runs/${runId}/outcome`, {
      method: "POST",
      body: json({ record_uid: recordUid, final }),
    }),
};

/** Universal links shared with the field client (asset-model-revision §24.7). */
export const linksApi = {
  resolve: (path: string) =>
    request<{ kind: string; uid: string; web_path: string; name?: string; key?: string; workspace_id?: string }>(
      `/v1/links/resolve?path=${encodeURIComponent(path)}`),
};

/** A file read for a chat question: its text goes with the question. */
export type ChatAttachment = { name: string; format: string | null; text: string; truncated?: boolean };

export const aiApi = {
  readAttachment: (file: File) => upload<ChatAttachment>("/v1/ai/chat/attachments", { file }),
  getConfig: () => request<LLMConfig | null>("/v1/ai/config"),
  saveConfig: (input: LLMConfigInput) =>
    request<LLMConfig>("/v1/ai/config", { method: "PUT", body: json(input) }),
  deleteConfig: () => request<void>("/v1/ai/config", { method: "DELETE" }),
  check: () => request<LLMCheckResult>("/v1/ai/config/check", { method: "POST" }),
  /** A model tried on a small structured extraction, with the settings given (saved or not). */
  testModel: (model: string, settings: ModelSetting | null) =>
    request<ModelTestResult>("/v1/ai/config/test-model", { method: "POST", body: json({ model, settings }) }),
  testInstallationModel: (model: string, settings: ModelSetting | null) =>
    request<ModelTestResult>("/v1/admin/ai/config/test-model", { method: "POST", body: json({ model, settings }) }),
  /** The installation's settings (Administration → AI): what every workspace without its own uses. */
  getInstallationConfig: () => request<LLMConfig | null>("/v1/admin/ai/config"),
  saveInstallationConfig: (input: LLMConfigInput) =>
    request<LLMConfig>("/v1/admin/ai/config", { method: "PUT", body: json(input) }),
  deleteInstallationConfig: () => request<void>("/v1/admin/ai/config", { method: "DELETE" }),
  checkInstallationConfig: () => request<LLMCheckResult>("/v1/admin/ai/config/check", { method: "POST" }),
  /** What the application asks before offering an AI action. */
  status: () => request<AIStatus>("/v1/ai/status"),

  suggestDocumentTypes: (onlyUntyped: boolean, limit: number) =>
    request<SuggestRunResult>("/v1/ai/suggest/document-types", {
      method: "POST",
      body: json({ only_untyped: onlyUntyped, limit }),
    }),
  suggestions: (status = "proposed") =>
    request<AISuggestion[]>(`/v1/ai/suggestions?status=${status}`),
  accept: (ids: number[]) =>
    request<{ applied: number; skipped: number[] }>("/v1/ai/suggestions/accept", {
      method: "POST",
      body: json({ ids }),
    }),
  draftDocument: (input: {
    title: string;
    document_type_uid?: string | null;
    notes?: string;
  }) => request<DraftDocumentResult>("/v1/ai/draft-document", {
    method: "POST",
    body: json(input),
  }),
  reviewDocument: (input: {
    title: string;
    document_type_uid?: string | null;
    body_markdown: string;
  }) => request<ReviewDocumentResult>("/v1/ai/review-document", {
    method: "POST",
    body: json(input),
  }),
  draftTicket: (input: { title: string; description: string }) =>
    request<DraftTicketResult>("/v1/ai/draft-ticket", {
      method: "POST",
      body: json(input),
    }),

  /** What is in this photograph, as a draft for the new-object form. */
  identifyObject: async (file: File): Promise<PhotoIdentification> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const form = new FormData();
    form.append("file", file);
    const resp = await fetch(`${session.baseUrl}/v1/ai/identify-object`, {
      method: "POST",
      headers: authHeaders(session),
      body: form,
    });
    const data = await resp.json();
    if (!resp.ok) throw new ApiError(resp.status, data);
    return data as PhotoIdentification;
  },

  /** A question answered from this workspace's records, with its working. */
  ask: (question: string) =>
    request<AskResult>("/v1/ai/ask", { method: "POST", body: json({ question }) }),
  knowledge: () => request<KnowledgeStatus>("/v1/ai/knowledge"),
  reindexKnowledge: () => request<{ started: boolean }>("/v1/ai/knowledge/reindex", { method: "POST" }),
  conversations: () => request<AskConversation[]>("/v1/ai/conversations"),
  conversation: (id: string) => request<AskConversationDetail>(`/v1/ai/conversations/${encodeURIComponent(id)}`),
  /** Rate one of the conversation's answers (the `answerIndex`-th, from 0), once; kept anonymously. */
  rateAnswer: (id: string, answerIndex: number, rating: "up" | "down", comment?: string) =>
    request<AskFeedbackResult>(`/v1/ai/conversations/${encodeURIComponent(id)}/feedback`, {
      method: "POST", body: json({ answer_index: answerIndex, rating, comment: comment || null }),
    }),
  deleteConversation: (id: string) =>
    request<void>(`/v1/ai/conversations/${encodeURIComponent(id)}`, { method: "DELETE" }),
  /** Changes the assistant proposed in a conversation; nothing changes until they are applied. */
  conversationActions: (id: string) =>
    request<AskAction[]>(`/v1/ai/conversations/${encodeURIComponent(id)}/actions`),
  applyActions: (id: string, ids: string[]) =>
    request<AskAction[]>(`/v1/ai/conversations/${encodeURIComponent(id)}/actions/apply`, {
      method: "POST", body: json({ ids }),
    }),
  discardActions: (id: string, ids: string[]) =>
    request<AskAction[]>(`/v1/ai/conversations/${encodeURIComponent(id)}/actions/discard`, {
      method: "POST", body: json({ ids }),
    }),

  reject: (ids: number[]) =>
    request<{ rejected: number; skipped: number[] }>("/v1/ai/suggestions/reject", {
      method: "POST",
      body: json({ ids }),
    }),
};

/** The unified knowledge layer: one object's whole context, one search across
 * assets, tickets and documents, and the operations cockpit. */
export const hubApi = {
  search: (q: string, limit = 8) =>
    request<HubSearchResult>(`/v1/hub/search?q=${encodeURIComponent(q)}&limit=${limit}`),
  overview: () => request<HubOverview>("/v1/hub/overview"),
  assetContext: (uid: string) => request<AssetContext>(`/v1/hub/assets/${uid}/context`),
  ticketContext: (uid: string) => request<TicketContext>(`/v1/hub/tickets/${uid}/context`),
  documentContext: (uid: string) => request<DocumentContext>(`/v1/hub/documents/${uid}/context`),
};

type Ref = { uid: string; key: string };
/** What converting one old Serial Line into a path and a Bus Segment would build (§9.1, §12.4). */
export type SerialLineProposal = {
  line: Ref & { name: string };
  access_point: Ref | null;
  access_points: Ref[];
  converter: Ref | null;
  implements_access_point: boolean;
  paths: { ioc: Ref; devices: string[] }[];
  devices: Ref[];
  required_port: { tcp_port: number } | null;
  questions: string[];
  ready: boolean;
};

/** The fact ledger: review queue, provenance, decisions and installation
 * history. Every change here is a decision recorded in the audit ledger. */
export interface ControlBindingReport {
  proposed: number;
  by_tag: number;
  by_host: number;
  already_bound: number;
  ambiguous: { device: string; uid: string; candidates: { uid: string; name: string; type: string }[] }[];
  unmatched: { device: string; uid: string }[];
}

export interface ControlBindingProposal {
  claim_id: string;
  subject: { uid: string; name: string; type: string };
  predicate: string;
  target: { uid: string; name: string; type: string } | null;
  rule: string;
  confidence: number | null;
  evidence: Record<string, unknown> | null;
}

export const controlBindingApi = {
  propose: () => request<ControlBindingReport>("/v1/ledger/control-bindings/propose", { method: "POST" }),
  list: () => request<ControlBindingProposal[]>("/v1/ledger/control-bindings"),
  decide: (input: { claim_ids?: string[]; accept: boolean; min_confidence?: number; reason?: string }) =>
    request<{ decided: number }>("/v1/ledger/control-bindings/decide", { method: "POST", body: json(input) }),
};

export const ledgerApi = {
  review: () => request<ReviewQueue>("/v1/ledger/review"),
  queues: () => request<QueueDashboard>("/v1/ledger/review/queues"),
  ledgerOnly: () =>
    request<{ enabled: boolean; legacy: { ok: boolean; blocked: string[]; mixed_open: string[]; unplanned: number } }>(
      "/v1/ledger/ledger-only"),
  registry: () =>
    request<{ mode: string; total: number; unexplained: number; counts: Record<string, number>;
              violations: { id: string; rule: string; relation: string | null; from: string | null; to: string | null;
                            record?: string; message: string; explained_by: string | null }[] }>("/v1/ledger/registry/report"),
  acceptViolation: (violation_id: string, reason: string) =>
    request<{ decision_id: string }>("/v1/ledger/registry/exceptions", { method: "POST", body: json({ violation_id, reason }) }),
  setRegistryMode: (mode: "warn" | "enforce", reason: string) =>
    request<{ mode: string }>("/v1/ledger/registry/mode", { method: "PUT", body: json({ mode, reason }) }),
  serialLines: () => request<{ lines: SerialLineProposal[] }>("/v1/ledger/serial-lines"),
  convertSerialLine: (uid: string, body: { reason: string; access_point_uid?: string; accept_golden_loss?: string }) =>
    request<{ paths: { uid: string; key: string; devices: number }[]; removed: unknown[];
              golden: { ok: boolean | null; lost?: { incident: string; cause: string }[] } }>(
      `/v1/ledger/serial-lines/${encodeURIComponent(uid)}/convert`, { method: "POST", body: json(body) }),
  setLedgerOnly: (enabled: boolean, reason: string) =>
    request<{ enabled: boolean }>("/v1/ledger/ledger-only", { method: "PUT", body: json({ enabled, reason }) }),
  escalateReview: () =>
    request<{ backup: number; governance: number; without_recipient: number }>("/v1/ledger/review/escalate", { method: "POST" }),
  facts: (uid: string) => request<RecordFacts>(`/v1/ledger/records/${uid}/facts`),
  decide: (batch: LedgerDecision[]) =>
    request<{ decisions: string[] }>("/v1/ledger/decisions", { method: "POST", body: json({ batch }) }),
  edit: (uid: string, input: { predicate: string; value?: unknown; member?: unknown; present?: boolean; reason?: string }) =>
    request<{ ok: boolean }>(`/v1/ledger/records/${uid}/edit`, { method: "POST", body: json(input) }),
  approveRevision: (revisionId: string) =>
    request<{ state: string }>(`/v1/ledger/revisions/${revisionId}/approve`, { method: "POST" }),
  rejectRevision: (revisionId: string) =>
    request<{ state: string }>(`/v1/ledger/revisions/${revisionId}/reject`, { method: "POST" }),
  installations: (query: { position_uid?: string; asset_uid?: string; at?: string }) => {
    const q = new URLSearchParams(Object.entries(query).filter(([, v]) => v) as [string, string][]);
    return request<InstallationView[]>(`/v1/installations?${q.toString()}`);
  },
  confirmInstallation: (uid: string, validFrom?: TemporalValue) =>
    request<{ ok: boolean }>(`/v1/installations/${uid}/confirm`, {
      method: "POST",
      body: json(validFrom ? { valid_from: validFrom } : {}),
    }),
  rejectInstallation: (uid: string) =>
    request<{ ok: boolean }>(`/v1/installations/${uid}/reject`, { method: "POST" }),
  swap: (input: { position_uid: string; new_asset_uid: string; at: string; precision?: string; reason?: string }) =>
    request<{ ended: string[]; installation_uid: string }>("/v1/installations/swap", {
      method: "POST",
      body: json(input),
    }),
  accessPoint: (uid: string) =>
    request<{ access_point: AccessPointView; address_history: AccessPointView[] }>(`/v1/access-points/${uid}`),
  whoUsed: (address: string, at: string) =>
    request<{ access_points: AccessPointView[]; used_by: AddressUse[] }>(
      `/v1/access-points?${new URLSearchParams({ address, at }).toString()}`,
    ),
  reassign: (uid: string, input: { position_uid: string; at: TemporalValue }) =>
    request<AccessPointView>(`/v1/access-points/${uid}/reassign`, { method: "POST", body: json(input) }),
  segmentPort: (uid: string) => request<SegmentPort>(`/v1/ledger/segments/${uid}/port`),
  confirmPortMap: (uid: string, input: { installation_uid: string; port_uid: string }) =>
    request<SegmentPort>(`/v1/ledger/segments/${uid}/port-map`, { method: "POST", body: json(input) }),
  ticketLinks: (ticketUid: string) => request<TicketLinkView[]>(`/v1/ledger/tickets/${ticketUid}/links`),
  recordTickets: (uid: string) => request<RecordTickets>(`/v1/ledger/records/${uid}/tickets`),
  rules: () => request<{ rules: RuleEntry[]; check: string[] }>("/v1/ledger/rules"),
  streams: () => request<{ id: string; kind: string; frozen_at: string | null }[]>("/v1/ledger/streams"),
  merge: (input: { survivor_uid: string; loser_uid: string; reason?: string }) =>
    request<{ decision_id: string }>("/v1/ledger/identity/merge", { method: "POST", body: json(input) }),
  dismissCandidate: (input: { records: string[]; kind: "reject_candidate" | "confirm_new"; reason?: string }) =>
    request<{ decision_id: string }>("/v1/ledger/identity/dismiss", { method: "POST", body: json(input) }),
  lookup: (identifier: string) => request<LookupHit>(`/v1/lookup/${encodeURIComponent(identifier)}`),
};

export const equipmentApi = {
  get: (uid: string) => request<EquipmentState>(`/v1/equipment/${uid}`),
  setLifecycle: (uid: string, state: string, reason?: string) =>
    request<unknown>(`/v1/equipment/${uid}/lifecycle`, { method: "POST", body: json({ state, reason }) }),
  setCustody: (uid: string, custodian: string, reason?: string) =>
    request<ValueHistory>(`/v1/equipment/${uid}/custody`, { method: "POST", body: json({ custodian, reason }) }),
  positionSpares: (uid: string) =>
    request<{ basis: Record<string, string> | null; spares: SpareView[] }>(`/v1/equipment/positions/${uid}/spares`),
};

export const bulkApi = {
  list: () => request<BulkChangeView[]>("/v1/bulk-changes"),
  get: (id: string) => request<BulkChangeView>(`/v1/bulk-changes/${id}`),
  preview: (spec: Record<string, unknown>, description?: string) =>
    request<BulkChangeView>("/v1/bulk-changes", { method: "POST", body: json({ spec, description }) }),
  apply: (id: string) => request<BulkChangeView>(`/v1/bulk-changes/${id}/apply`, { method: "POST" }),
  approve: (id: string) => request<BulkChangeView>(`/v1/bulk-changes/${id}/approve`, { method: "POST" }),
  undo: (id: string) => request<BulkChangeView>(`/v1/bulk-changes/${id}/undo`, { method: "POST" }),
};

export const auditApi = {
  trail: (uid: string) => request<AuditEntry[]>(`/v1/ledger/records/${uid}/audit`),
  digests: () => request<AuditDigestView[]>("/v1/ledger/audit/digests"),
  verify: () => request<{ ok: boolean; day?: string; reason?: string; days?: number; head?: string }>("/v1/ledger/audit/verify"),
  seal: () => request<{ day: string; digest: string }>("/v1/ledger/audit/seal", { method: "POST" }),
  unmerge: (merge_decision_id: string, reason?: string) =>
    request<{ decision_id: string }>("/v1/ledger/identity/unmerge", { method: "POST", body: json({ merge_decision_id, reason }) }),
};

export const workflowApi = {
  transitions: (uid: string) => request<TicketTransitions>(`/v1/issues/${uid}/transitions`),
  transition: (uid: string, input: { to: string; comment?: string; resolution?: string; assignee?: string }) =>
    request<Issue>(`/v1/issues/${uid}/transition`, { method: "POST", body: json(input) }),
  watchers: (uid: string) => request<string[]>(`/v1/issues/${uid}/watchers`),
  watch: (uid: string, user?: string) =>
    request<string[]>(`/v1/issues/${uid}/watchers`, { method: "POST", body: json(user ? { user } : {}) }),
  unwatch: (uid: string, user: string) =>
    request<void>(`/v1/issues/${uid}/watchers/${encodeURIComponent(user)}`, { method: "DELETE" }),
  list: () => request<{ workflows: WorkflowDef[]; builtin: WorkflowDef; default: string | null }>("/v1/workflows"),
  create: (def: Omit<WorkflowDef, "uid">) => request<WorkflowDef>("/v1/workflows", { method: "POST", body: json(def) }),
  importJira: (definition: unknown, is_default = false) =>
    request<WorkflowDef>("/v1/workflows/import-jira", { method: "POST", body: json({ definition, is_default }) }),
  bind: (uid: string, schema_uid: string) =>
    request<{ ok: boolean }>(`/v1/workflows/${uid}/bind`, { method: "POST", body: json({ schema_uid }) }),
  rehearsal: (uid: string) => request<Rehearsal>(`/v1/workflows/${uid}/rehearsal`),
  escalate: () => request<{ escalated: number }>("/v1/workflows/escalate", { method: "POST" }),
  /** The latest hundred, read or not, from every workspace the person can open. */
  notifications: () => request<NotificationView[]>("/v1/notifications/everywhere?include_read=true"),
  readNotification: (id: number) =>
    request<{ ok: boolean }>(`/v1/notifications/everywhere/${id}/read`, { method: "POST" }),
  readAll: () => request<{ ok: boolean }>("/v1/notifications/everywhere/read-all", { method: "POST" }),
  /** Following a piece of equipment ("asset") or a document: each change to it becomes a notification. */
  following: (subject: "asset" | "document", uid: string) =>
    request<FollowState>(`/v1/notifications/following/${subject}/${encodeURIComponent(uid)}`),
  follow: (subject: "asset" | "document", uid: string, on: boolean) =>
    request<FollowState>(`/v1/notifications/following/${subject}/${encodeURIComponent(uid)}`,
                         { method: on ? "PUT" : "DELETE" }),
  emailPreferences: () => request<EmailPreferences>("/v1/notifications/preferences"),
  setEmailPreferences: (body: Pick<EmailPreferences, "email" | "muted">) =>
    request<EmailPreferences>("/v1/notifications/preferences", { method: "PUT", body: json(body) }),
  testEmail: () => request<{ sent_to: string }>("/v1/notifications/preferences/test", { method: "POST" }),
  subscriptions: () => request<WorkspaceSubscription[]>("/v1/notifications/subscriptions"),
  subscribe: (s: WorkspaceSubscription) =>
    request<WorkspaceSubscription>(`/v1/notifications/subscriptions/${encodeURIComponent(s.workspace_id)}`, {
      method: "PUT", body: json({ tickets: s.tickets, documents: s.documents, assets: s.assets }) }),
};

export const accessReviewsApi = {
  templates: () => request<RoleTemplate[]>("/v1/access-reviews/templates"),
  installTemplates: () => request<{ added: string[] }>("/v1/access-reviews/templates", { method: "POST" }),
  list: () => request<AccessReviewView[]>("/v1/access-reviews"),
  get: (id: string) => request<AccessReviewView>(`/v1/access-reviews/${id}`),
  create: (required_signers = 2) =>
    request<AccessReviewView>("/v1/access-reviews", { method: "POST", body: json({ required_signers }) }),
  sign: (id: string, input: { signer?: string; comment?: string }) =>
    request<AccessReviewView>(`/v1/access-reviews/${id}/sign`, { method: "POST", body: json(input) }),
};

export const legacyMigrationApi = {
  list: () => request<MigrationPlanView[]>("/v1/migration/plans"),
  get: (id: string) => request<MigrationPlanView>(`/v1/migration/plans/${id}`),
  plan: (inventory_workspace_id?: string) =>
    request<MigrationPlanView>("/v1/migration/plans", { method: "POST", body: json({ inventory_workspace_id }) }),
  override: (id: string, item: number, outcome: string, reason: string) =>
    request<MigrationRow>(`/v1/migration/plans/${id}/items/${item}/override`, { method: "POST", body: json({ outcome, reason }) }),
  apply: (id: string) => request<MigrationPlanView>(`/v1/migration/plans/${id}/apply`, { method: "POST" }),
  rollback: (id: string) => request<MigrationPlanView>(`/v1/migration/plans/${id}/rollback`, { method: "POST", body: json({}) }),
  finalize: (id: string, golden_waiver?: string) =>
    request<MigrationPlanView>(`/v1/migration/plans/${id}/finalize`, { method: "POST", body: json({ golden_waiver }) }),
  golden: () => request<GoldenIncident[]>("/v1/migration/golden-incidents"),
  addGolden: (input: { name: string; symptoms: string[]; expected_causes: string[]; symptom_kind?: Record<string, string> }) =>
    request<GoldenIncident>("/v1/migration/golden-incidents", { method: "POST", body: json(input) }),
  removeGolden: (id: string) => request<void>(`/v1/migration/golden-incidents/${id}`, { method: "DELETE" }),
  runGolden: () => request<GoldenRun>("/v1/migration/golden-incidents/run", { method: "POST" }),
  verify: (id: string) => request<MigrationPlanView>(`/v1/migration/plans/${id}/verify`, { method: "POST" }),
  gate: () => request<{ ok: boolean; blocked: string[]; mixed_open: string[]; unplanned: number }>("/v1/migration/gate"),
  /** The decision report as CSV (§12.5), as a download URL. */
  reportUrl: async (id: string): Promise<string> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}/v1/migration/plans/${id}/report.csv`, { headers: authHeaders(session) });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    return URL.createObjectURL(await resp.blob());
  },
};

export interface CatalogueTypeAttribute {
  key: string;
  name: string;
  type: string;
  origin: string;
  required: boolean;
  multi: boolean;
  unique: boolean;
  options: string[];
  refers_to: string | null;
  relation: string | null;
}

export interface CatalogueType {
  uid: string;
  name: string;
  description: string | null;
  parent: string | null;
  path: string[];
  branch: string;
  abstract: boolean;
  shared: boolean;
  owner_workspace: string;
  is_global: boolean;
  icon_uid: string | null;
  aliases: string[];
  attributes: CatalogueTypeAttribute[];
  records: number;
  records_with_subtypes: number;
}

export interface TypeCatalogueView {
  types: CatalogueType[];
  equipment_classes: { name: string; status: string; promoted_type: string | null; note: string | null }[];
  branches: string[];
}

export const typeCatalogueApi = {
  get: () => request<TypeCatalogueView>("/v1/catalogue/types"),
};

export const catalogueApi = {
  classes: () => request<EquipmentClassView[]>("/v1/catalogue/equipment-classes"),
  addClass: (name: string, note?: string) =>
    request<EquipmentClassView>("/v1/catalogue/equipment-classes", { method: "POST", body: json({ name, note }) }),
  requestAttribute: (class_name: string, attribute: string, reason?: string) =>
    request<{ id: number }>("/v1/catalogue/equipment-classes/requests", { method: "POST", body: json({ class_name, attribute, reason }) }),
  report: () => request<EquipmentClassReport>("/v1/catalogue/equipment-classes/report"),
  reviews: () => request<ClassReview[]>("/v1/catalogue/equipment-classes/reviews"),
  runThresholds: () => request<ClassReview[]>("/v1/catalogue/equipment-classes/reviews/run", { method: "POST" }),
  openReview: (class_name: string, reason: string) =>
    request<ClassReview>("/v1/catalogue/equipment-classes/reviews", { method: "POST", body: json({ class_name, reason }) }),
  decline: (id: number, reason: string) =>
    request<ClassReview>(`/v1/catalogue/equipment-classes/reviews/${id}/decline`, { method: "POST", body: json({ reason }) }),
  promote: (class_name: string, type_name: string, reason: string) =>
    request<{ type: string; retyped: number }>("/v1/catalogue/equipment-classes/promote", {
      method: "POST",
      body: json({ class_name, type_name, reason }),
    }),
};

/** One trigger of §5.1 and the extensions declared for it (§13 S8). */
export type ExtensionTrigger = {
  trigger: string;
  label: string;
  extensions: {
    id: string; owner: string; source: string; summary: string;
    query: { name: string; question: string } | null;
    types: { name: string; parent: string }[];
    relations: { name: string; layer: string; flows: string; carries: string | null }[];
    problems: string[];
    fixture?: { ok: boolean; rows: number; error?: string };
    admitted: { decision_id: string; by: string; at: string; reason: string } | null;
  }[];
};

export const extensionsApi = {
  list: (runFixtures = false) =>
    request<{ triggers: ExtensionTrigger[] }>(`/v1/catalogue/extensions${runFixtures ? "?run_fixtures=true" : ""}`),
  admit: (id: string, reason: string) =>
    request<{ extension: string; types: string[]; decision_id: string }>(
      `/v1/catalogue/extensions/${encodeURIComponent(id)}/admit`, { method: "POST", body: json({ reason }) }),
};

export const retirementApi = {
  status: () => request<RetirementStatus>("/v1/retirement"),
  recordRetention: (input: { reference: string; jira_archive_until: string; exports_until?: string; audit_until?: string; note?: string }) =>
    request<{ decision_id: string }>("/v1/retirement/retention", { method: "POST", body: json(input) }),
  sign: (attestations: Record<string, boolean>, reason?: string) =>
    request<RetirementStatus>("/v1/retirement/sign", { method: "POST", body: json({ attestations, reason }) }),
};

export const domainsApi = {
  list: () => request<DomainView[]>("/v1/domains"),
  get: (id: string) => request<DomainDetail>(`/v1/domains/${encodeURIComponent(id)}`),
  create: (input: { id: string; name: string; resource: string; stream_ids: string[]; pilot: boolean; archive_url?: string }) =>
    request<DomainView>("/v1/domains", { method: "POST", body: json(input) }),
  stage: (id: string, stage: string) =>
    request<DomainView>(`/v1/domains/${encodeURIComponent(id)}/stage`, { method: "POST", body: json({ stage }) }),
  freeze: (id: string, watermark: unknown, manifest: unknown, attestations: Record<string, boolean> = {},
           waivers: Record<string, string> = {}) =>
    request<DomainView>(`/v1/domains/${encodeURIComponent(id)}/freeze`, {
      method: "POST",
      body: json({ watermark, manifest, attestations, waivers }),
    }),
  setStewards: (id: string, steward: string, backup: string) =>
    request<DomainView>(`/v1/domains/${encodeURIComponent(id)}/stewards`, { method: "PUT", body: json({ steward, backup }) }),
  reconcile: (id: string, manifest: unknown) =>
    request<ReconciliationBody & { id: string }>(`/v1/domains/${encodeURIComponent(id)}/reconcile`, {
      method: "POST",
      body: json({ manifest }),
    }),
  explain: (id: string, difference: string, reason: string) =>
    request<{ decision_id: string }>(`/v1/domains/${encodeURIComponent(id)}/explain`, {
      method: "POST",
      body: json({ difference, reason }),
    }),
  reversionExport: (id: string) =>
    request<Record<string, unknown> & { sha256: string }>(`/v1/domains/${encodeURIComponent(id)}/reversion-export`, {
      method: "POST",
    }),
  revert: (id: string, reason: string) =>
    request<DomainView>(`/v1/domains/${encodeURIComponent(id)}/revert`, { method: "POST", body: json({ reason }) }),
  exit: (id: string, attestations: Record<string, boolean>) =>
    request<DomainView>(`/v1/domains/${encodeURIComponent(id)}/exit`, { method: "POST", body: json({ attestations }) }),
};

/** A chat turn as it is worked out: each server-sent event is handed to `onEvent` as it arrives. Resolves
 * when the turn ends; rejects with an ApiError when the request is refused before it starts. */
export async function streamChat(
  body: { question: string; conversation_id?: string | null; attachments?: ChatAttachment[] },
  onEvent: (event: ChatEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const session = await loadSession();
  if (!session) throw new Error("Not signed in");
  const headers = new Headers({ "Content-Type": "application/json", Accept: "text/event-stream" });
  headers.set("Authorization", `Bearer ${session.token}`);
  if (session.workspaceId) headers.set("X-Workspace-Id", session.workspaceId);
  const resp = await fetch(`${session.baseUrl}/v1/ai/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
  });
  if (!resp.ok || !resp.body) {
    const text = await resp.text();
    throw new ApiError(resp.status, text ? JSON.parse(text) : undefined);
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut: number;
    while ((cut = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      for (const line of block.split("\n")) {
        if (line.startsWith("data:")) onEvent(JSON.parse(line.slice(5).trim()) as ChatEvent);
      }
    }
  }
}

/** The beam model (docs/beam-model.md): read-only views for the viewer page. */
export const beamModelApi = {
  models: () => request<BeamModelSummary[]>("/v1/beam-model/models"),
  /** In the format it was imported in, or `format` "1"/"2" (the editor asks for "1"; the hub keeps v2 extras). */
  exportModel: (id: string, format?: "1" | "2") =>
    request<CanonicalBeamModel>(`/v1/beam-model/models/${encodeURIComponent(id)}/export${format ? `?format=${format}` : ""}`),
  exportAll: () => request<{ format: string; models: CanonicalBeamModel[] }>("/v1/beam-model/export"),
  /** The whole model out of the workspace: its records retire (history kept), values, documents and bindings go. */
  removeModel: (id: string) =>
    request<{ model: string; retired: number; values: number; documents: number; bindings: number }>(
      `/v1/beam-model/models/${encodeURIComponent(id)}`, { method: "DELETE" }),
  validate: (doc: unknown) =>
    request<{ models: BeamModelCheck[] }>("/v1/beam-model/validate", { method: "POST", body: json(doc) }),
  importModels: (doc: unknown) =>
    request<BeamImportReport | { models: BeamImportReport[] }>("/v1/beam-model/import", { method: "POST", body: json(doc) }),
  schema: () => request<Record<string, unknown>>("/v1/beam-model/schema"),
  vocabulary: () => request<BeamVocabulary>("/v1/beam-model/vocabulary"),
  upgrade: (doc: unknown) => request<BeamModelV2>("/v1/beam-model/upgrade", { method: "POST", body: json(doc) }),
  exportV2: (id: string) => request<BeamModelV2>(`/v1/beam-model/models/${encodeURIComponent(id)}/export?format=2`),
  formats: () => request<{ name: string; label: string; extensions: string[] }[]>("/v1/beam-model/formats"),
  convert: (filename: string, content: string, options: Record<string, unknown> = {}, converter?: string) =>
    request<{ model: CanonicalBeamModel; report: BeamConversionReport; check: BeamModelCheck }>("/v1/beam-model/convert",
      { method: "POST", body: json({ filename, content, options, converter }) }),
  systems: () => request<BeamSystem[]>("/v1/beam-systems"),
  pathGraph: (uid: string, dataset?: string | null) =>
    request<BeamPathGraph>(`/v1/beam-paths/${encodeURIComponent(uid)}/graph${dataset ? `?dataset=${encodeURIComponent(dataset)}` : ""}`),
  datasets: (path: string) => request<BeamRecord[]>(`/v1/model-datasets?path=${encodeURIComponent(path)}`),
  context: (uid: string, dataset?: string | null) =>
    request<BeamElementContext>(`/v1/beam-elements/${encodeURIComponent(uid)}/context${dataset ? `?dataset=${encodeURIComponent(dataset)}` : ""}`),
  // Beamline asset synchronization (docs/beam-asset-sync.md)
  syncStatus: (model: string, filter?: string | null) =>
    request<AssetSyncStatus>(`/v1/beam-models/${encodeURIComponent(model)}/asset-sync/status${filter ? `?filter=${encodeURIComponent(filter)}` : ""}`),
  syncApply: (model: string, body: AssetSyncApply) =>
    request<AssetSyncApplied>(`/v1/beam-models/${encodeURIComponent(model)}/asset-sync/apply`, { method: "POST", body: json(body) }),
  /** The tunnel along a path: elements by s, the hardware at each and where it is (docs/plan-layers.md). */
  tunnel: (uid: string, dataset?: string | null) =>
    request<TunnelView>(`/v1/beam-paths/${encodeURIComponent(uid)}/tunnel${dataset ? `?dataset=${encodeURIComponent(dataset)}` : ""}`),
  assetBindings: (model: string, status?: string) =>
    request<AssetBinding[]>(`/v1/beam-models/${encodeURIComponent(model)}/asset-bindings${status ? `?status=${status}` : ""}`),
};

const P = "/v1/portability";

/** Portable exports and imports (docs/export-import-design.md §14). */
export const portabilityApi = {
  config: () => request<PortabilityConfig>(`${P}/config`),
  schedules: () => request<PortabilitySchedule[]>(`${P}/schedules`),
  createSchedule: (body: { export_id: string; every_minutes: number; chain: "incremental" | "complete";
                           skip_unchanged: boolean; confirm?: boolean }) =>
    request<PortabilitySchedule>(`${P}/schedules`, { method: "POST", body: json(body) }),
  changeSchedule: (id: string, body: { enabled?: boolean; every_minutes?: number; chain?: "incremental" | "complete";
                                       skip_unchanged?: boolean }) =>
    request<PortabilitySchedule>(`${P}/schedules/${encodeURIComponent(id)}`, { method: "PUT", body: json(body) }),
  removeSchedule: (id: string) =>
    request<void>(`${P}/schedules/${encodeURIComponent(id)}`, { method: "DELETE" }),
  runSchedule: (id: string) =>
    request<{ job: PortabilityJob }>(`${P}/schedules/${encodeURIComponent(id)}/run`, { method: "POST" }),
  follows: () => request<PortabilityFollow[]>(`${P}/follows`),
  createFollow: (body: { import_id: string; every_minutes: number }) =>
    request<PortabilityFollow>(`${P}/follows`, { method: "POST", body: json(body) }),
  changeFollow: (id: string, body: { enabled?: boolean; every_minutes?: number }) =>
    request<PortabilityFollow>(`${P}/follows/${encodeURIComponent(id)}`, { method: "PUT", body: json(body) }),
  removeFollow: (id: string) =>
    request<void>(`${P}/follows/${encodeURIComponent(id)}`, { method: "DELETE" }),
  runFollow: (id: string) =>
    request<{ job: PortabilityJob }>(`${P}/follows/${encodeURIComponent(id)}/run`, { method: "POST" }),
  setup: () => request<PortabilitySetup>(`${P}/setup`),
  addRepository: (body: { name: string; url: string; provider?: string | null; token?: string | null }) =>
    request<SetupRepository>(`${P}/setup/repositories`, { method: "POST", body: json({ ...body, confirm: true }) }),
  updateRepository: (name: string, body: { url?: string; provider?: string }) =>
    request<SetupRepository>(`${P}/setup/repositories/${encodeURIComponent(name)}`,
      { method: "POST", body: json({ ...body, confirm: true }) }),
  addStore: (name: string, note: string) =>
    request<{ name: string }>(`${P}/setup/stores`, { method: "POST", body: json({ name, note, confirm: true }) }),
  removeStore: (name: string) =>
    request<void>(`${P}/setup/stores/${encodeURIComponent(name)}/remove`, { method: "POST", body: json({ confirm: true }) }),
  noteTrustedKey: (id: string, note: string) =>
    request<{ note: string | null }>(`${P}/setup/trusted-keys/${encodeURIComponent(id)}/note`,
      { method: "POST", body: json({ note, confirm: true }) }),
  readHostKeys: (name: string) =>
    request<SetupRepository>(`${P}/setup/repositories/${encodeURIComponent(name)}/host-keys/read`, { method: "POST" }),
  confirmHostKeys: (name: string, fingerprints: string[]) =>
    request<SetupRepository>(`${P}/setup/repositories/${encodeURIComponent(name)}/host-keys/confirm`,
      { method: "POST", body: json({ fingerprints, confirm: true }) }),
  replaceToken: (name: string, token: string) =>
    request<SetupRepository>(`${P}/setup/repositories/${encodeURIComponent(name)}/token`,
      { method: "POST", body: json({ token, confirm: true }) }),
  testRepository: (name: string, write: boolean) =>
    request<SetupRepository>(`${P}/setup/repositories/${encodeURIComponent(name)}/test`,
      { method: "POST", body: json({ write }) }),
  removeRepository: (name: string) =>
    request<void>(`${P}/setup/repositories/${encodeURIComponent(name)}/remove`,
      { method: "POST", body: json({ confirm: true }) }),
  addTrustedKey: (line: string, note: string) =>
    request<{ id: string }>(`${P}/setup/trusted-keys`, { method: "POST", body: json({ line, note, confirm: true }) }),
  removeTrustedKey: (id: string) =>
    request<void>(`${P}/setup/trusted-keys/${encodeURIComponent(id)}/remove`,
      { method: "POST", body: json({ confirm: true }) }),
  generateSigningKey: (principal: string) =>
    request<{ public_line: string }>(`${P}/setup/signing-key`, { method: "POST", body: json({ principal, confirm: true }) }),
  approveSetup: (kind: "repository" | "trusted_key" | "signing_key" | "store", id: string) =>
    request<{ status: string }>(`${P}/setup/approve`, { method: "POST", body: json({ kind, id, confirm: true }) }),
  exports: () => request<ExportView[]>(`${P}/exports`),
  getExport: (id: string) => request<ExportView>(`${P}/exports/${encodeURIComponent(id)}`),
  createExport: <B extends boolean = false>(body: {
    mode: string; workspaces: string[]; classifications: string[]; repository: string | null;
    artifact_store: string | null; decisions?: Record<string, string>; base_export_id?: string | null;
    identity_profile?: string | null; purpose?: string | null; recipients?: string[];
  }, background?: B) => request<B extends true ? { job: PortabilityJob } : ExportView>(
    `${P}/exports${background ? "?background=true" : ""}`, { method: "POST", body: json(body) }),
  decideExport: (id: string, decisions: Record<string, string>) =>
    request<ExportView>(`${P}/exports/${encodeURIComponent(id)}/decisions`, { method: "POST", body: json({ decisions }) }),
  decideExportJob: (id: string, decisions: Record<string, string>) =>
    request<{ job: PortabilityJob }>(`${P}/exports/${encodeURIComponent(id)}/decisions?background=true`, {
      method: "POST", body: json({ decisions }) }),
  exportStep: (id: string, step: "approve" | "generate" | "publish-git", opts: { confirm?: boolean } = {}) =>
    request<ExportView>(`${P}/exports/${encodeURIComponent(id)}/${step}`, {
      method: "POST", body: json({ confirm: !!opts.confirm }) }),
  /** A long step as a background job: returns the job to poll. */
  exportJob: (id: string, step: "analyse" | "generate" | "publish-git", opts: { confirm?: boolean } = {}) =>
    request<{ job: PortabilityJob }>(`${P}/exports/${encodeURIComponent(id)}/${step}?background=true`, {
      method: "POST", body: json({ confirm: !!opts.confirm }) }),
  legalHold: (kind: "exports" | "imports", id: string, on: boolean, reason: string) =>
    request<ExportView & ImportView>(`${P}/${kind}/${encodeURIComponent(id)}/legal-hold`, {
      method: "POST", body: json({ on, reason }) }),
  job: (id: string) => request<PortabilityJob>(`${P}/jobs/${encodeURIComponent(id)}`),
  jobs: (subject: string) => request<PortabilityJob[]>(`${P}/jobs?subject=${encodeURIComponent(subject)}`),
  revokeExport: (id: string, reason: string) =>
    request<ExportView>(`${P}/exports/${encodeURIComponent(id)}/revoke`, { method: "POST", body: json({ reason }) }),
  manifest: (id: string) =>
    request<{ manifest: ArchiveManifest; sha256: string }>(`${P}/exports/${encodeURIComponent(id)}/manifest`),
  /** The checkpoint as a tar, fetched with the person's own credentials: no capability in a URL. */
  downloadArchive: async (id: string): Promise<Blob> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}${P}/exports/${encodeURIComponent(id)}/archive`, {
      headers: authHeaders(session), cache: "no-store", referrerPolicy: "no-referrer" });
    if (!resp.ok) throw new ApiError(resp.status, await resp.json().catch(() => undefined));
    return resp.blob();
  },
  imports: () => request<ImportView[]>(`${P}/imports`),
  getImport: (id: string) => request<ImportView>(`${P}/imports/${encodeURIComponent(id)}`),
  createImport: (body: { mode: string; repository: string | null; ref: string | null; expected_commit?: string | null;
                         decisions?: Record<string, unknown> }) =>
    request<ImportView>(`${P}/imports`, { method: "POST", body: json(body) }),
  importStep: (id: string, step: "fetch-git" | "verify" | "approve" | "execute" | "resume" | "finalize",
               opts: { acknowledge_uninspected?: boolean } = {}) =>
    request<ImportView>(`${P}/imports/${encodeURIComponent(id)}/${step}`, {
      method: "POST", ...(step === "approve" ? { body: json({ acknowledge_uninspected: !!opts.acknowledge_uninspected }) } : {}) }),
  importJob: (id: string, step: "fetch-git" | "verify" | "execute" | "resume" | "finalize") =>
    request<{ job: PortabilityJob }>(`${P}/imports/${encodeURIComponent(id)}/${step}?background=true`, { method: "POST" }),
  /** On an import whose reconciliation failed: a decision acting only on the reconciliation (projections);
   *  resuming it then reconciles again in its staging database. */
  reconcileDecisions: (id: string, decisions: Record<string, unknown>) =>
    request<ImportView>(`${P}/imports/${encodeURIComponent(id)}/reconcile-decisions`, { method: "POST", body: json({ decisions }) }),
  discardImport: (id: string, reason: string) =>
    request<ImportView>(`${P}/imports/${encodeURIComponent(id)}/discard`, { method: "POST", body: json({ reason }) }),
  originChain: (id: string) => request<OriginChainCheck>(`${P}/imports/${encodeURIComponent(id)}/origin-chain`),
  evidenceFamilies: (id: string) =>
    request<{ family: string; visible_rows: number }[]>(`${P}/imports/${encodeURIComponent(id)}/evidence`),
  /** The dry run as a background job the page follows, with its progress. */
  dryRunJob: (id: string, decisions?: Record<string, unknown>) =>
    request<{ job: PortabilityJob }>(`${P}/imports/${encodeURIComponent(id)}/dry-run?background=true`, {
      method: "POST", body: json({ decisions: decisions ?? {} }) }),
  dryRun: (id: string, decisions?: Record<string, unknown>) =>
    request<ImportView>(`${P}/imports/${encodeURIComponent(id)}/dry-run`, {
      method: "POST", body: json({ decisions: decisions ?? {} }) }),
  upload: async (id: string, file: File): Promise<ImportView> => {
    const form = new FormData();
    form.append("file", file);
    return request<ImportView>(`${P}/imports/${encodeURIComponent(id)}/upload`, { method: "POST", body: form });
  },
  reconciliation: (id: string) =>
    request<{ report: ReconciliationReport; sha256: string }>(`${P}/imports/${encodeURIComponent(id)}/reconciliation`),
  provenance: (id: string) => request<ProvenanceView>(`${P}/imports/${encodeURIComponent(id)}/provenance`),
  evidence: (id: string, family: string, offset = 0, limit = 50) =>
    request<{ family: string; total: number; offset: number; rows: { key: string; row: Record<string, unknown> }[] }>(
      `${P}/imports/${encodeURIComponent(id)}/evidence/${encodeURIComponent(family)}?offset=${offset}&limit=${limit}`),
};

/** The person-readable message of a portability error (the API's problem shape). */
export function problemText(e: unknown): string {
  if (e instanceof ApiError) {
    const body = e.body as { problem?: { error?: string; code?: string }; detail?: unknown } | undefined;
    const p = body?.problem;
    if (p?.error) return p.code && p.code !== "invalid" ? `${p.error} (${p.code})` : p.error;
    if (typeof body?.detail === "string") return body.detail;
    return `Request failed (${e.status})`;
  }
  return e instanceof Error ? e.message : String(e);
}

// --------------------------------------------------------------------------- who am I, and API tokens

export type TokenScope = "read" | "create" | "modify" | "delete" | "approve" | "admin";
export type TokenResource = "objects" | "tickets" | "documents";

export interface ApiTokenInfo {
  id: number;
  kind: "personal" | "robot";
  name: string | null;
  prefix: string | null;
  workspace_id: string | null;
  user_id: string | null;
  owner_email: string | null;
  scopes: TokenScope[];
  resources: TokenResource[];
  restricted_grants: string[];
  created_by: string | null;
  created_at: string;
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  status: "active" | "expired" | "revoked";
}

export interface ApiTokenCreated extends ApiTokenInfo {
  /** Shown this once: it is never stored. */
  token: string;
}

export interface ApiTokenInput {
  name: string;
  scopes: TokenScope[];
  resources?: TokenResource[];
  workspace_id?: string | null;
  expires_in_days: number | null;
  restricted_grants?: string[];
}

export interface MyProfile {
  auth_type: "oidc" | "personal_token" | "robot_token";
  user: {
    id: string; email: string; name: string | null; username: string | null; is_admin: boolean;
    acting_as_admin: boolean; source: string; active: boolean; directory_dn: string | null;
    oidc_subject: string | null; created_at: string; last_login_at: string | null; synced_at: string | null;
  } | null;
  session: {
    issuer?: string | null; subject?: string | null; client?: string | null; auth_time?: number | null;
    expires?: number | null; identity_provider?: string | null; scopes?: string | null; realm_roles?: string[];
    workspace_id?: string;
  };
  token: ApiTokenInfo | null;
  groups: { uid: string; name: string; source: string; email: string | null; member_since: string | null }[];
  workspaces: {
    id: string; name: string; is_global: boolean;
    roles: { id: string; name: string; via: string }[];
    permissions: Record<string, string[]>;
  }[];
  counts: { personal_tokens?: number; devices?: number };
}

export const tokensApi = {
  profile: () => request<MyProfile>("/v1/me/profile"),
  mine: () => request<ApiTokenInfo[]>("/v1/me/tokens"),
  makeMine: (input: ApiTokenInput) =>
    request<ApiTokenCreated>("/v1/me/tokens", { method: "POST", body: json(input) }),
  revokeMine: (id: number) => request<void>(`/v1/me/tokens/${id}`, { method: "DELETE" }),
  robots: (ws: string) => request<ApiTokenInfo[]>(`/v1/workspaces/${encodeURIComponent(ws)}/robot-tokens`),
  makeRobot: (ws: string, input: ApiTokenInput) =>
    request<ApiTokenCreated>(`/v1/workspaces/${encodeURIComponent(ws)}/robot-tokens`, {
      method: "POST", body: json(input),
    }),
  revokeRobot: (ws: string, id: number) =>
    request<void>(`/v1/workspaces/${encodeURIComponent(ws)}/robot-tokens/${id}`, { method: "DELETE" }),
  all: () => request<ApiTokenInfo[]>("/v1/admin/tokens"),
  revokeAny: (id: number) => request<void>(`/v1/admin/tokens/${id}`, { method: "DELETE" }),
};

/** The API's address, for the examples a page shows. */
export async function apiBaseUrl(): Promise<string> {
  return (await loadSession())?.baseUrl ?? "";
}

export const metaApi = {
  /** Which release the API is running (public, no sign-in needed). */
  version: () =>
    request<{ version: string; commit: string | null; built_at: string | null; api_version: string }>(
      "/v1/meta/version"),
};

/** Advanced query (backend services/jql.py). */
export type JqlEntity = "tickets" | "assets" | "documents";

export interface JqlItem {
  uid: string;
  key?: string;
  code?: string;
  name?: string;
  title?: string;
  type?: string;
  state?: string | null;
  priority?: string | null;
  source_key?: string | null;
  workspace_id?: string;
  workspace_name?: string;
  updated_at?: string | null;
}

export interface JqlResult {
  entity: JqlEntity;
  jql: string;
  total: number;
  capped: boolean;
  offset: number;
  items: JqlItem[];
}

export interface JqlField {
  field: string;
  kind: string;
  help: string;
  orderable: boolean;
}

/** A query that cannot be read: what went wrong, and where in it (0-based). */
export class JqlError extends Error {
  detail: { error?: string; position?: number | null };
  constructor(detail: { error?: string; position?: number | null }) {
    super(detail.error ?? "The query cannot be read");
    this.detail = detail;
  }
}

export const jqlApi = {
  search: async (entity: JqlEntity, jql: string, limit = 50, offset = 0): Promise<JqlResult> => {
    const qs = new URLSearchParams({ entity, jql, limit: String(limit), offset: String(offset) });
    try {
      return await request<JqlResult>(`/v1/search/jql?${qs}`);
    } catch (e) {
      const detail = e instanceof ApiError && e.status === 422 ? (e.body as { detail?: unknown })?.detail : null;
      if (detail && typeof detail === "object") throw new JqlError(detail as JqlError["detail"]);
      throw e;
    }
  },
  fields: () => request<Record<JqlEntity, JqlField[]>>("/v1/search/jql/fields"),
};

/** Template packages: what the installation ships, and what a workspace uses (backend app/packages). */
export interface PackageInfo {
  id: string;
  version: string;
  name: string;
  description: string;
  owner: string;
  depends: Record<string, string>;
  provides: string[];
  checksum: string;
  contents: Record<string, number>;
  installable?: boolean;
  problems?: string[];
  requested?: boolean;
}

export interface WorkspacePackageRow {
  package_id: string;
  name: string;
  version: string;
  checksum: string;
  options: Record<string, string> | null;
  installed_at: string | null;
  installed_by: string | null;
  shipped_version: string | null;
  upgrade_available: boolean;
  /** Earlier versions this workspace had and can go back to, newest first. */
  revert_to?: { version: string; checksum: string }[];
}

export interface RevertInput {
  package_id: string;
  checksum: string;
  decisions?: Record<string, "apply" | "keep">;
}

/** GET /v1/admin/packages: every workspace's packages, and per package the workspaces behind. */
export interface EveryWorkspacePackages {
  packages: { id: string; name: string; version: string; behind: string[] }[];
  workspaces: { id: string; name: string; packages: WorkspacePackageRow[] }[];
}

export interface UpgradeEverywhereResult {
  package_id: string;
  version: string;
  workspaces: {
    workspace_id: string;
    from_version: string;
    to_version: string;
    status: "ready" | "upgraded" | "needs_decisions" | "after_catalogue" | "refused";
    decisions?: number;
    error?: string;
    steps?: { package_id: string; action: string; from_version: string | null; version: string }[];
  }[];
}

export interface PackageHistoryRow {
  package_id: string;
  action: string;
  from_version: string | null;
  to_version: string;
  checksum: string;
  actor: string | null;
  at: string | null;
  result: Record<string, unknown> | null;
}

export interface PackagePlan {
  workspace_id: string;
  options: Record<string, string>;
  changes: boolean;
  steps: { package_id: string; version: string; checksum: string; action: string; from_version: string | null; requested: boolean;
           result: Record<string, unknown> }[];
}

export interface PackagesInput {
  packages: string[];
  catalogue_workspace_id?: string;
  scope?: string;
  /** An upgrade's migration plan: for each breaking change, "apply" or "keep". */
  decisions?: Record<string, "apply" | "keep">;
}

export interface PackageChange {
  id: string;
  category: "additive" | "definition" | "breaking";
  area: string;
  subject: string;
  element: string | null;
  what: string;
  detail: string;
  conflict: string | null;
  records: number;
  violations: number;
  actions: ("apply" | "keep")[];
}

export const packagesApi = {
  list: () => request<PackageInfo[]>("/v1/packages"),
  resolve: (packages: string[]) =>
    request<PackageInfo[]>("/v1/packages/resolve", { method: "POST", body: json({ packages }) }),
  ofWorkspace: (workspaceId: string) =>
    request<{ workspace_id: string; packages: WorkspacePackageRow[]; history: PackageHistoryRow[] }>(
      `/v1/workspaces/${workspaceId}/packages`),
  preview: (workspaceId: string, input: PackagesInput) =>
    request<PackagePlan>(`/v1/workspaces/${workspaceId}/packages/preview`, { method: "POST", body: json(input) }),
  install: (workspaceId: string, input: PackagesInput) =>
    request<PackagePlan>(`/v1/workspaces/${workspaceId}/packages/install`, { method: "POST", body: json(input) }),
  /** What a new workspace made from these packages would get, worked out and rolled back (administrators). */
  previewNew: (input: PackagesInput) =>
    request<PackagePlan>("/v1/packages/preview", { method: "POST", body: json(input) }),
  capabilities: (workspaceId: string) =>
    request<WorkspaceCapabilities>(`/v1/workspaces/${workspaceId}/capabilities`),
  /** Going back to an earlier version this workspace had: previewed (rolled back), then applied. */
  previewRevert: (workspaceId: string, input: RevertInput) =>
    request<PackagePlan>(`/v1/workspaces/${workspaceId}/packages/revert/preview`, { method: "POST", body: json(input) }),
  revert: (workspaceId: string, input: RevertInput) =>
    request<PackagePlan>(`/v1/workspaces/${workspaceId}/packages/revert`, { method: "POST", body: json(input) }),
  /** Administrators: every workspace's packages. */
  everywhere: () => request<EveryWorkspacePackages>("/v1/admin/packages"),
  previewEverywhere: (packageId: string, workspaces?: string[]) =>
    request<UpgradeEverywhereResult>(`/v1/admin/packages/${encodeURIComponent(packageId)}/upgrade-everywhere/preview`,
                                     { method: "POST", body: json({ workspaces: workspaces ?? null }) }),
  upgradeEverywhere: (packageId: string, workspaces?: string[]) =>
    request<UpgradeEverywhereResult>(`/v1/admin/packages/${encodeURIComponent(packageId)}/upgrade-everywhere`,
                                     { method: "POST", body: json({ workspaces: workspaces ?? null }) }),
};

/** What a workspace's packages let it do: which pages to show. */
export interface WorkspaceCapabilities {
  workspace_id: string;
  packages: string[];
  provides: string[];
  features: {
    tickets: boolean;
    documents: boolean;
    equipment: boolean;
    records: boolean;
    map: boolean;
    beam_model: boolean;
    control_system: boolean;
    type_catalogue: boolean;
  };
  map_layers: { id: string; name: string; description?: string }[];
  ticket_kinds: string[];
  document_kinds: string[];
  importers: string[];
}

/** GLPI connections (backend app/integrations/glpi, routers/glpi). */
export interface GlpiEntityMapEntry {
  entity_id: number | string;
  entity?: string;
  workspace_id: string;
  recursive: boolean;
}

export interface GlpiConnection {
  uid: string;
  name: string;
  workspace_id: string;
  base_url: string;
  verify_tls: boolean;
  key_prefix: string;
  documents: boolean;
  tickets: boolean;
  has_credentials: boolean;
  entity_map: GlpiEntityMapEntry[];
  authority: { records: "argus" | "glpi"; tickets: "argus" | "glpi" };
  discovery: GlpiDiscovery | null;
  schema_status: string | null;
  last_digest: string | null;
  last_run_at: string | null;
  last_import_job_uid: string | null;
  schema?: GlpiSchemaState | null;
}

export interface GlpiDiscovery {
  instance: string;
  read_at: string;
  version: string | null;
  major: number | null;
  api: { legacy: boolean; high_level: string | null; notes: string[] };
  entities: { id: number; name: string; completename: string; entities_id: number | null; records: number }[];
  itemtypes: Record<string, { count: number; status: string; maps_to: string | null; why?: string }>;
  custom_assets: { system_name: string; label: string; itemtype: string; active: boolean; records: number }[];
  custom_fields: { system_name: string; label: string; glpi_type: string; kind: string | null; note: string | null }[];
  plugin_fields: { container: string; itemtypes: string[]; name: string; label: string; kind: string | null;
                   note: string | null }[];
  generic_types: { itemtype: string; name: string }[];
  plugins: { directory: string; name: string; version: string; state: number }[];
  capabilities: Record<string, unknown>;
}

export interface GlpiProposedField {
  source: string;
  label: string;
  glpi_type: string;
  kind: string | null;
  argus_key: string;
  action: "create" | "reuse" | "unsupported" | "conflict";
  note: string | null;
  options?: { id: string; value: string }[];
}

export interface GlpiSchemaProposal {
  digest: string;
  types: { source: string; system_name: string; label: string; action: "create" | "reuse"; argus_type: string;
           parent: string | null; fields: GlpiProposedField[] }[];
  extensions: (GlpiProposedField & { on_itemtype: string; argus_type: string; container: string })[];
  unsupported: (Partial<GlpiProposedField> & { on: string })[];
  changes: number;
}

export interface GlpiSchemaState {
  proposal?: GlpiSchemaProposal;
  approved?: { digest: string; at: string; by: string };
  status?: string;
  history?: { digest: string; at: string; by: string; changes: number }[];
}

export interface GlpiWorkspacePlan {
  missing_packages: string[];
  creates: { ref: string; key: string; type: string; name: string }[];
  updates: { ref: string; key: string; type: string; name: string; fields: string[] }[];
  unchanged: number;
  conflicts: { ref: string; key: string; field: string; argus: unknown; glpi: unknown; previously: unknown;
               outcome: string }[];
  local_edits_kept: { ref: string; key: string; fields: string[] }[];
  retirement_candidates: { ref: string; key: string; name: string; reason: string }[];
  types_missing: { ref: string; type: string }[];
  locations: number;
  tickets: { creates: number; updates: number; unchanged: number;
             conflicts: { ref: string; field: string; argus: unknown; glpi: unknown; outcome: string }[] };
  documents: number;
}

export interface GlpiPlan {
  instance: string;
  version: string | null;
  schema_status: string;
  outside_entity_map: number;
  awaiting_schema_review: { itemtype: string; records: number }[];
  unsupported: unknown[];
  workspaces: Record<string, GlpiWorkspacePlan>;
  digest: string;
  job_uid?: string;
}

export interface GlpiConnectionInput {
  name: string;
  base_url: string;
  user_token?: string;
  app_token?: string;
  verify_tls: boolean;
  key_prefix: string;
  documents: boolean;
  tickets: boolean;
}

const glpiHeaders = (workspaceId: string) => ({ "X-Workspace-Id": workspaceId });

export const glpiApi = {
  list: (ws: string) => request<GlpiConnection[]>("/v1/glpi/connections", { headers: glpiHeaders(ws) }),
  get: (ws: string, uid: string) => request<GlpiConnection>(`/v1/glpi/connections/${uid}`, { headers: glpiHeaders(ws) }),
  create: (ws: string, input: GlpiConnectionInput) =>
    request<GlpiConnection>("/v1/glpi/connections", { method: "POST", body: json(input), headers: glpiHeaders(ws) }),
  update: (ws: string, uid: string, input: GlpiConnectionInput) =>
    request<GlpiConnection>(`/v1/glpi/connections/${uid}`, { method: "PUT", body: json(input), headers: glpiHeaders(ws) }),
  remove: (ws: string, uid: string) =>
    request<void>(`/v1/glpi/connections/${uid}`, { method: "DELETE", headers: glpiHeaders(ws) }),
  discover: (ws: string, uid: string) =>
    request<{ discovery: GlpiDiscovery; entity_map: GlpiEntityMapEntry[]; schema: GlpiSchemaState }>(
      `/v1/glpi/connections/${uid}/discover`, { method: "POST", headers: glpiHeaders(ws) }),
  setEntityMap: (ws: string, uid: string, entity_map: GlpiEntityMapEntry[]) =>
    request<GlpiConnection>(`/v1/glpi/connections/${uid}/entity-map`,
      { method: "PUT", body: json({ entity_map }), headers: glpiHeaders(ws) }),
  setAuthority: (ws: string, uid: string, records: string, tickets: string) =>
    request<GlpiConnection>(`/v1/glpi/connections/${uid}/authority`,
      { method: "PUT", body: json({ records, tickets }), headers: glpiHeaders(ws) }),
  approveSchema: (ws: string, uid: string, digest: string) =>
    request<GlpiSchemaState>(`/v1/glpi/connections/${uid}/schema/approve`,
      { method: "POST", body: json({ digest }), headers: glpiHeaders(ws) }),
  preview: (ws: string, uid: string) =>
    request<GlpiPlan>(`/v1/glpi/connections/${uid}/preview`, { method: "POST", headers: glpiHeaders(ws) }),
  run: (ws: string, uid: string, expect_digest?: string) =>
    request<GlpiPlan>(`/v1/glpi/connections/${uid}/run`,
      { method: "POST", body: json({ expect_digest }), headers: glpiHeaders(ws) }),
  candidates: (ws: string, uid: string) =>
    request<{ ref: string; uid: string; key: string; name: string; type: string; reason: string }[]>(
      `/v1/glpi/connections/${uid}/retirement-candidates`, { headers: glpiHeaders(ws) }),
  decide: (ws: string, uid: string, ref: string, decision: "retire" | "keep", reason?: string) =>
    request<unknown>(`/v1/glpi/connections/${uid}/retirement-candidates`,
      { method: "POST", body: json({ ref, decision, reason }), headers: glpiHeaders(ws) }),
};

/** Places: approved locations, field observations and their review, the map (backend services/spatial). */
export type GeoGeometry =
  | { type: "Point"; coordinates: [number, number] }
  | { type: "LineString"; coordinates: [number, number][] }
  | { type: "MultiLineString"; coordinates: [number, number][][] }
  | { type: "Polygon"; coordinates: [number, number][][] }
  | { type: "MultiPolygon"; coordinates: [number, number][][][] };

/** A location's role: a point, a line (cable, pipe, beamline) or an area (building, hall, room, zone). */
export type PlaceRole = "position" | "route" | "outline";

export interface PlacedFeature {
  uid: string;
  role: PlaceRole;
  geometry_type: string;
  geometry: GeoGeometry;
  /** A point's; null for a route or an outline. */
  latitude: number | null;
  longitude: number | null;
  /** An outline's heights, in metres: with them it is a volume. */
  base_m: number | null;
  top_m: number | null;
  length_m?: number;
  area_m2?: number;
  perimeter_m?: number;
  accuracy_m: number | null;
  source: string;
  valid_from: string | null;
  valid_until: string | null;
  state: string;
  confirmed_by: string | null;
  confirmed_at: string | null;
  reviewer: string | null;
  note: string | null;
}

export interface LocationObservation {
  id: number;
  subject_uid: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  observed_at: string | null;
  observed_by: string | null;
  status: "consistent" | "pending" | "accepted" | "rejected";
  distance_m: number | null;
  decided_by: string | null;
  note: string | null;
  record?: { uid: string; key: string; name: string; type: string };
  approved?: PlacedFeature | null;
}

export interface AssetLocationView {
  uid: string;
  locatable: boolean;
  map_layer: string | null;
  hidden: boolean;
  location: PlacedFeature | null;
  route: PlacedFeature | null;
  outline: PlacedFeature | null;
  /** Without a position of its own: where it stands by what it is in — its point on a floor plan placed on the
   *  map ("plan"), else the position or outline of the nearest place it is in that has one ("place"). */
  derived?: {
    from: "plan" | "place";
    latitude: number;
    longitude: number;
    accuracy_m: number | null;
    plan: { uid: string; name: string } | null;
    via: { uid: string; key: string; name: string; type: string } | null;
    outline: GeoGeometry | null;
  } | null;
  /** The outline of the nearest place it is in that has one (its building), drawn around it on the map. */
  around?: GeoGeometry | null;
  history: PlacedFeature[];
  observations: LocationObservation[];
}

export interface PlaceNeighbour {
  uid: string; key: string; name: string; type: string; workspace_id: string; role: PlaceRole;
  distance_m?: number; base_m?: number | null; top_m?: number | null;
}

/** What a record's location says about the others (backend spatial.context). */
export interface PlaceContext {
  uid: string; along_m: number;
  inside: PlaceNeighbour[]; crossing: PlaceNeighbour[]; along: PlaceNeighbour[]; within: PlaceNeighbour[];
}

export interface MapFeature {
  type: "Feature";
  id: string;
  geometry: GeoGeometry;
  properties: { uid: string; key: string; name: string; type: string; workspace_id: string; status: string;
                map_layer: string | null; role: PlaceRole; base_m: number | null; top_m: number | null;
                accuracy_m: number | null; source: string; distance_m?: number };
}

export interface MapFilters {
  workspaces?: string[];
  types?: string[];
  status?: string[];
}

function mapQuery(filters: MapFilters): string {
  const q = new URLSearchParams();
  if (filters.workspaces?.length) q.set("workspaces", filters.workspaces.join(","));
  if (filters.types?.length) q.set("types", filters.types.join(","));
  if (filters.status?.length) q.set("status", filters.status.join(","));
  return q.toString();
}

/** Indoors: a place's floors and floor plans, a plan placed on the map, records placed inside (backend indoor). */
export interface PlaceLevel {
  uid: string; place_uid: string; name: string; ordinal: number; elevation_m: number | null; height_m: number | null;
}
export interface ControlPoint { x: number; y: number; longitude: number; latitude: number }
/** A plan drawn here: the building's size and its rooms, in metres from its top-left corner. */
export interface PlanLayoutRoom { name: string; number?: string; record?: string | null; x: number; y: number; w: number; d: number }
export interface PlanLayout { title: string; width_m: number; depth_m: number; rooms: PlanLayoutRoom[]; north?: boolean }

export interface FloorPlanView {
  uid: string; name: string; place: { uid: string; name: string | null }; level: PlaceLevel | null;
  width_px: number; height_px: number; mime_type: string; source_kind: string; source_filename: string | null;
  control_points: ControlPoint[]; transform: Record<string, number> | null; residual_m: number | null;
  /** [longitude, latitude] of the top-left, top-right, bottom-right, bottom-left corners, once placed. */
  corners: [number, number][] | null;
  /** Where true north points on the picture, degrees clockwise from its top; null: not placed on the map. */
  north_deg?: number | null;
  /** The plan's centre on the map, once placed. */
  centre?: { longitude: number; latitude: number } | null;
  placed?: { uid: string; key: string; name: string; type: string; x: number; y: number; place_uid: string | null }[];
  residuals_m?: number[]; metres_per_px?: number; rotation_deg?: number;
}
export interface IndoorPlacementView {
  uid: string;
  place: { uid: string; key: string; name: string; type: string } | null;
  level: PlaceLevel | null;
  plan: { uid: string; name: string; width_px: number; height_px: number; north_deg?: number | null } | null;
  x: number | null; y: number | null; source: string; note: string | null; state: string;
  /** Which way it faces on the plan: degrees clockwise from the plan's up; null as drawn. */
  rotation?: number | null;
  valid_from: string | null; valid_until: string | null; confirmed_by: string | null;
}
/** Where a record is shown on a floor plan: its own point, or that of the nearest place it is in (`via`). */
export interface PlanSpot {
  plan: { uid: string; name: string; width_px: number; height_px: number; north_deg?: number | null };
  x: number; y: number; level: PlaceLevel | null;
  via: { uid: string; key: string; name: string; type: string } | null;
  path: { uid: string; key: string; name: string; type: string }[];
}
export interface FloorPlanShow {
  records: { uid: string; key: string; name: string; type: string; spot: PlanSpot | null;
             from_first?: { metres: number; direction: string | null } | null }[];
  plans: FloorPlanView[];
}
export interface IndoorView {
  uid: string; placement: IndoorPlacementView | null;
  spot?: PlanSpot | null;
  in: { uid: string; key: string; name: string; type: string }[];
  contents: { uid: string; key: string; name: string; type: string; level_uid: string | null; plan_uid: string | null }[];
  /** Said to be in a place that has floor plans, but on none of them yet: where it could go. */
  plan_offer?: PlanOffer | null;
  history: IndoorPlacementView[];
}
export interface PlanOffer {
  place: { uid: string; key: string; name: string; type: string };
  plans: { uid: string; name: string; level: string | null; place: { uid: string; name: string } }[];
}

export const indoorApi = {
  levels: (placeUid: string) => request<{ levels: PlaceLevel[]; plans: FloorPlanView[] }>(`/v1/assets/${placeUid}/levels`),
  addLevel: (placeUid: string, input: { name: string; ordinal: number; elevation_m?: number | null; height_m?: number | null }) =>
    request<PlaceLevel>(`/v1/assets/${placeUid}/levels`, { method: "POST", body: json(input) }),
  changeLevel: (uid: string, input: { name: string; ordinal: number; elevation_m?: number | null; height_m?: number | null }) =>
    request<PlaceLevel>(`/v1/levels/${uid}`, { method: "PATCH", body: json(input) }),
  removeLevel: (uid: string) => request<void>(`/v1/levels/${uid}`, { method: "DELETE" }),
  /** An image, an SVG, a PDF (its first page) or a DXF/DWG drawing. */
  addPlan: (placeUid: string, file: File, name: string, levelUid?: string | null) => {
    const form = new FormData();
    form.append("file", file);
    form.append("name", name);
    form.append("level_uid", levelUid ?? "");
    return request<FloorPlanView>(`/v1/assets/${placeUid}/plans`, { method: "POST", body: form });
  },
  plan: (uid: string) => request<FloorPlanView>(`/v1/plans/${uid}`),
  changePlan: (uid: string, input: { name?: string; level_uid?: string | null }) =>
    request<FloorPlanView>(`/v1/plans/${uid}`, { method: "PATCH", body: json(input) }),
  removePlan: (uid: string) => request<void>(`/v1/plans/${uid}`, { method: "DELETE" }),
  /** A plan drawn from a layout in metres, when there is no drawing (docs/plan-drawing.md). */
  drawPlan: (placeUid: string, body: { layout: PlanLayout; name?: string | null; level_uid?: string | null; place_rooms?: boolean }) =>
    request<FloorPlanView & { rooms_placed: number }>(`/v1/assets/${placeUid}/plans/drawn`, { method: "POST", body: json(body) }),
  planLayout: (uid: string) => request<{ editable: boolean; layout: PlanLayout | null }>(`/v1/plans/${uid}/layout`),
  setPlanLayout: (uid: string, body: { layout: PlanLayout; place_rooms?: boolean }) =>
    request<FloorPlanView & { rooms_placed: number }>(`/v1/plans/${uid}/layout`, { method: "PUT", body: json(body) }),
  /** What a layout would look like (an SVG, as a URL the page can show); nothing is saved. */
  drawingPreview: async (layout: PlanLayout): Promise<string> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}/v1/plans/drawing-preview`, {
      method: "POST", headers: { ...authHeaders(session), "Content-Type": "application/json" }, body: json({ layout }),
    });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    return URL.createObjectURL(await resp.blob());
  },
  /** The plan's picture, fetched signed in, as a URL the page can show. */
  planImageUrl: async (uid: string): Promise<string> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}/v1/plans/${uid}/image`, { headers: authHeaders(session) });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    return URL.createObjectURL(await resp.blob());
  },
  placePlan: (uid: string, points: ControlPoint[]) =>
    request<FloorPlanView>(`/v1/plans/${uid}/placement`, { method: "PUT", body: json({ points }) }),
  unplacePlan: (uid: string) => request<void>(`/v1/plans/${uid}/placement`, { method: "DELETE" }),
  indoors: (uid: string) => request<IndoorView>(`/v1/assets/${uid}/indoors`),
  setIndoors: (uid: string, input: { place_uid?: string | null; level_uid?: string | null; plan_uid?: string | null;
                                      x?: number | null; y?: number | null; note?: string | null;
                                      rotation?: number | null }) =>
    request<IndoorPlacementView>(`/v1/assets/${uid}/indoors`, { method: "PUT", body: json(input) }),
  removeIndoors: (uid: string) => request<void>(`/v1/assets/${uid}/indoors`, { method: "DELETE" }),
  /** Records on their floor plans (their own point, or their rack's or room's), grouped by plan, with how far
   *  and which way each is from the first. */
  /** What the plan shows over its drawing, layer by layer (docs/plan-layers.md). */
  layers: (uid: string) => request<PlanLayersView>(`/v1/plans/${uid}/layers`),
  /** The same, for the 3D view: the scale, the units in the racks at their units, the relations between them. */
  scene: (uid: string) => request<PlanSceneView>(`/v1/plans/${uid}/scene`),
  show: (records: string[]) => request<FloorPlanShow>(`/v1/floor-plan/show?records=${encodeURIComponent(records.join(","))}`),
  mapPlans: (bbox: [number, number, number, number]) =>
    request<FloorPlanView[]>(`/v1/map/plans?bbox=${bbox.map((n) => n.toFixed(6)).join(",")}`),
  /** Records whose key, name, label, serial… contains this (to choose the place something is in). */
  searchRecords: (q: string) => request<Asset[]>(`/v1/assets?q=${encodeURIComponent(q)}&sort=key&limit=20&places=true`),
};

export const placesApi = {
  location: (uid: string) => request<AssetLocationView>(`/v1/assets/${uid}/location`),
  setLocation: (uid: string, input: { latitude: number; longitude: number; accuracy_m?: number; note?: string }) =>
    request<PlacedFeature>(`/v1/assets/${uid}/location`, { method: "PUT", body: json(input) }),
  removeLocation: (uid: string) => request<void>(`/v1/assets/${uid}/location`, { method: "DELETE" }),
  /** A route (line) or an outline (area, with heights a volume), WGS 84 GeoJSON. */
  setShape: (uid: string, role: "route" | "outline", input: { geometry: GeoGeometry; base_m?: number | null;
                                                             top_m?: number | null; note?: string }) =>
    request<PlacedFeature>(`/v1/assets/${uid}/location/${role}`, { method: "PUT", body: json(input) }),
  removeShape: (uid: string, role: "route" | "outline") =>
    request<void>(`/v1/assets/${uid}/location/${role}`, { method: "DELETE" }),
  context: (uid: string, alongM = 5) => request<PlaceContext>(`/v1/assets/${uid}/location/context?along_m=${alongM}`),
  reviews: (status = "pending") => request<LocationObservation[]>(`/v1/location-reviews?status=${status}`),
  decide: (id: number, accept: boolean, note?: string) =>
    request<LocationObservation>(`/v1/location-reviews/${id}/${accept ? "accept" : "reject"}`,
                                 { method: "POST", body: json({ note }) }),
  features: (bbox: [number, number, number, number], filters: MapFilters) =>
    request<{ type: "FeatureCollection"; features: MapFeature[]; truncated: boolean }>(
      `/v1/map/features?bbox=${bbox.map((n) => n.toFixed(6)).join(",")}&${mapQuery(filters)}`),
  nearby: (latitude: number, longitude: number, radius: number, filters: MapFilters) =>
    request<{ type: "FeatureCollection"; features: MapFeature[] }>(
      `/v1/map/nearby?latitude=${latitude}&longitude=${longitude}&radius_m=${radius}&${mapQuery(filters)}`),
  /** The map layers of the workspace's packages, each with how many of its located records are on it. */
  layers: () => request<{ id: string; name: string; description?: string; package: string; count?: number }[]>("/v1/map/layers"),
  /** [west, south, east, north] around the workspace's located records, or null. */
  /** Where the records of these workspaces (the current one if none) are: the box to open the map on. */
  extent: (workspaces?: string[]) => request<{ bbox: [number, number, number, number] | null }>(
    `/v1/map/extent${workspaces?.length ? `?workspaces=${encodeURIComponent(workspaces.join(","))}` : ""}`),
  /** A CSV or (Geo)JSON file of locations: dry_run says what would happen, row by row. */
  importLocations: (file: File, dryRun: boolean) => {
    const form = new FormData();
    form.append("file", file);
    return request<LocationImport>(`/v1/locations/import?dry_run=${dryRun}`, { method: "POST", body: form });
  },
};

export interface LocationImport {
  dry_run: boolean;
  counts: { set: number; to_review: number; consistent: number; rejected: number };
  rows: { row: number; identifier: string; outcome: string; problem?: string; distance_m?: number;
          record?: { uid: string; key: string; name: string } }[];
}

/** The map's background: OpenStreetMap unless the installation names its own tile server. */
export const MAP_TILES = {
  url: import.meta.env.VITE_MAP_TILES_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  /** The deepest zoom the tile server draws (OpenStreetMap's is 19): closer, its tiles are enlarged, not left grey. */
  maxNativeZoom: Number(import.meta.env.VITE_MAP_TILES_MAX_ZOOM) || 19,
  attribution: import.meta.env.VITE_MAP_TILES_ATTRIBUTION ||
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
};

// --- Spreadsheet import (backend services/spreadsheet_import.py) -------------------------------------

export const SHEET_NAME = "__name__";
export const SHEET_KEY = "__key__";
export const SHEET_DROP = "__drop__";
export const SHEET_NEW = "__new__";

export type SheetColumnProfile = {
  column: string;
  filled: number;
  distinct: number;
  samples: string[];
  kind: string;
  unique: boolean;
  options?: string[];
};
export type SheetNewProperty = { key: string; name: string; type: string; options?: string[] };
export type SheetColumnPlan = {
  column: string;
  target: string;
  new?: SheetNewProperty;
  /** For a column going to a choice list: the file's value → the choice it means, or SHEET_DROP to leave it out. */
  values?: Record<string, string>;
  value_sources?: Record<string, "rule" | "ai" | "person">;
  source?: "rule" | "ai" | "person";
  confidence?: number;
  reason?: string;
};
export type SheetTarget =
  | { mode: "existing"; schema_uid: string; source?: string; confidence?: number; reason?: string }
  | { mode: "new"; name: string; parent_uid: string | null; source?: string; confidence?: number; reason?: string };
export type SheetPlan = { target: SheetTarget; columns: SheetColumnPlan[]; update_existing: boolean };
export type SheetProperty = {
  key: string;
  name: string;
  type: string;
  required: boolean;
  options: string[];
  reference: string | null;
};
export type SheetAnalysis = {
  file: { name: string; sheets: string[]; sheet: string | null; rows: number; title: string; digest: string };
  columns: SheetColumnProfile[];
  candidates: { uid: string; name: string; path: string; score: number; name_match: boolean; matched: string[]; own_workspace: boolean }[];
  parents: { uid: string; name: string; path: string; abstract: boolean }[];
  properties: SheetProperty[];
  plan: SheetPlan;
  ai: { used: boolean; reason?: string; model?: string };
};
export type SheetRowOutcome = {
  row: number;
  action: "create" | "update" | "unchanged" | "error";
  key: string | null;
  name: string | null;
  attributes: Record<string, unknown>;
  problems: string[];
};
export type SheetPreview = {
  type: { mode: string; name: string; uid: string | null; parent: string | null; new_properties: SheetProperty[] };
  counts: { create: number; update: number; unchanged: number; error: number };
  rows: SheetRowOutcome[];
  total_rows: number;
  digest: string;
};
export type SheetRun = { job_uid: string; type_uid: string; type: string; new_properties: string[]; rows: number };

export const spreadsheetImportApi = {
  analyse: (file: File, opts: { sheet?: string; useAi: boolean; target?: SheetTarget }) =>
    upload<SheetAnalysis>("/v1/spreadsheet-imports/analyse", {
      file,
      sheet: opts.sheet,
      use_ai: String(opts.useAi),
      target: opts.target ? JSON.stringify(opts.target) : undefined,
    }),
  preview: (file: File, sheet: string | undefined, plan: SheetPlan) =>
    upload<SheetPreview>("/v1/spreadsheet-imports/preview", { file, sheet, plan: JSON.stringify(plan) }),
  run: (file: File, sheet: string | undefined, plan: SheetPlan, digest: string) =>
    upload<SheetRun>("/v1/spreadsheet-imports/run", {
      file,
      sheet,
      plan: JSON.stringify(plan),
      expect_digest: digest,
    }),
};

/** How ARGUS is used, anonymously (administrators). */
export const statisticsApi = {
  get: (days: number, refreshStorage = false) =>
    request<Statistics>(`/v1/admin/statistics?days=${days}${refreshStorage ? "&refresh_storage=true" : ""}`),
  /** What the portability area holds and what each cleanup would free; nothing changes. */
  cleanupPreview: () => request<StorageCleanupPreview>("/v1/admin/statistics/storage/cleanup"),
  cleanup: (actions: string[]) =>
    request<StorageCleanupResult>("/v1/admin/statistics/storage/cleanup", { method: "POST", body: json({ actions }) }),
};

/** Administration → Storage, and a workspace's share of it (backend routers/storage.py). */
export const storageApi = {
  report: (days = 30, refresh = false) =>
    request<StorageAdminReport>(`/v1/admin/storage?days=${days}${refresh ? "&refresh=true" : ""}`),
  setPlanned: (planned: Record<string, number | null>) =>
    request<{ planned: Record<string, StoragePlanned> }>("/v1/admin/storage/settings", { method: "PUT", body: json({ planned }) }),
  workspace: (workspaceId: string, days = 30) =>
    request<WorkspaceStorage>(`/v1/workspaces/${encodeURIComponent(workspaceId)}/storage?days=${days}`),
  removeBundle: (workspaceId: string, bundleId: string) =>
    request<{ removed: string; freed: number }>(
      `/v1/workspaces/${encodeURIComponent(workspaceId)}/storage/bundles/${encodeURIComponent(bundleId)}`, { method: "DELETE" }),
};

/** Administration → Quotas, and a workspace's own (backend routers/quotas.py). */
export const quotasApi = {
  all: () => request<QuotasOverview>("/v1/admin/quotas"),
  setDefaults: (values: Record<string, number | null>, reset: string[] = []) =>
    request<{ quotas: QuotaDefinition[] }>("/v1/admin/quotas/defaults", { method: "PUT", body: json({ values, reset }) }),
  setWorkspace: (workspaceId: string, values: Record<string, number | null>, reset: string[] = []) =>
    request<{ quotas: QuotaStatus[]; overrides: Record<string, number | null> }>(
      `/v1/admin/quotas/workspaces/${encodeURIComponent(workspaceId)}`, { method: "PUT", body: json({ values, reset }) }),
  workspace: (workspaceId: string) =>
    request<{ workspace_id: string; quotas: QuotaStatus[] }>(`/v1/workspaces/${encodeURIComponent(workspaceId)}/quotas`),
};

/** Templates for documents reworked from raw text, and the rework itself. */
export const templatesApi = {
  list: (documentType?: string) =>
    request<TemplateListing[]>(`/v1/document-templates${documentType ? `?${new URLSearchParams({ document_type: documentType })}` : ""}`),
  resolve: (documentType: string, template?: string | null) =>
    request<TemplateChoice>(`/v1/document-templates/resolve?${new URLSearchParams({
      document_type: documentType, ...(template ? { template } : {}) })}`),
  official: (ref: string) => request<OfficialTemplate>(`/v1/document-templates/${encodeURIComponent(ref)}`),
  variant: (ref: string) => request<TemplateVariant>(`/v1/document-templates/${encodeURIComponent(ref)}`),
  validate: (source: string) =>
    request<{ valid: boolean; problems: TemplateProblem[]; template: TemplateDescription | null }>(
      "/v1/document-templates/validate", { method: "POST", body: json({ source }) }),
  create: (base: string, scope: "workspace" | "personal", name?: string) =>
    request<TemplateVariant>("/v1/document-templates", { method: "POST", body: json({ base, scope, name }) }),
  save: (ref: string, source: string) =>
    request<TemplateVariant>(`/v1/document-templates/${encodeURIComponent(ref)}`, { method: "PUT", body: json({ source }) }),
  publish: (ref: string, note?: string) =>
    request<TemplateVariant>(`/v1/document-templates/${encodeURIComponent(ref)}/publish`, {
      method: "POST", body: json({ note: note || null }) }),
  setActive: (ref: string, active: boolean) =>
    request<TemplateVariant>(`/v1/document-templates/${encodeURIComponent(ref)}/active`, {
      method: "PUT", body: json({ active }) }),
  compare: (ref: string) => request<TemplateComparison>(`/v1/document-templates/${encodeURIComponent(ref)}/compare`),
  rebase: (ref: string) =>
    request<TemplateVariant>(`/v1/document-templates/${encodeURIComponent(ref)}/rebase`, { method: "POST" }),
  archive: (ref: string) =>
    request<void>(`/v1/document-templates/${encodeURIComponent(ref)}`, { method: "DELETE" }),
};

export interface ReshapeRequest {
  source: ReshapeSource; document_type_uid: string; template?: string | null; template_source?: string | null;
  title?: string | null; confidentiality?: "pubblico" | "interno" | "riservato"; document_uid?: string | null;
}

export const reshapeApi = {
  /** The draft and what to check: nothing is saved. */
  preview: (body: ReshapeRequest) => request<ReshapeResult>("/v1/ai/reshape", { method: "POST", body: json(body) }),
  /** Save as a new document (draft) or as the next draft revision of `documentUid`. */
  save: (body: Record<string, unknown>, documentUid?: string | null) =>
    request<ReshapeSaved>(documentUid ? `/v1/documents/${encodeURIComponent(documentUid)}/reshape` : "/v1/documents/reshape",
                          { method: "POST", body: json(body) }),
  /** How the document's revisions were made from raw text. */
  generations: (documentUid: string) =>
    request<ReshapeGeneration[]>(`/v1/documents/${encodeURIComponent(documentUid)}/generations`),
};

/** An activity id in a URL path: an occurrence's `@` and `:` stay readable. */
const activityPath = (id: string) => encodeURIComponent(id).replace(/%40/g, "@").replace(/%3A/g, ":");

export const activitiesApi = {
  list: (params: Record<string, string | number | boolean | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
    return request<ActivityPage>(`/v1/activities?${q}`);
  },
  get: (id: string) => request<Activity>(`/v1/activities/${activityPath(id)}`),
  create: (body: Record<string, unknown>) =>
    request<Activity>("/v1/activities", { method: "POST", body: json(body) }),
  change: (id: string, changes: Record<string, unknown>, scope: "this" | "future" | "series" = "this") =>
    request<Activity>(`/v1/activities/${activityPath(id)}?scope=${scope}`, { method: "PATCH", body: json(changes) }),
  act: (id: string, action: "start" | "complete" | "skip" | "cancel" | "reopen", body: Record<string, unknown> = {}) =>
    request<Activity>(`/v1/activities/${activityPath(id)}/${action}`, { method: "POST", body: json(body) }),
};

// ------------------------------------------------------------------ workspace bundles (instance administrators)

export interface BundleSummary {
  id?: string;
  name?: string;
  format_version?: number;
  created_at?: string;
  created_by?: string;
  source?: { instance?: string; argus_version?: string; schema_revision?: string } | null;
  workspace?: { id: string; name: string } | null;
  packages?: { id: string; version: string }[];
  rows: Record<string, number>;
  files: number;
  bytes: number;
  dependencies: { kind: string; detail: string }[];
  external_config: { what: string; detail: string }[];
  not_reproduced: { table: string; rows: number; reason: string }[];
  missing_files: { family: string; key: string; path?: string }[];
  demo?: WorkspaceTour | null;
  problems?: { kind: string; path?: string; detail: string }[];
  packages_status?: { id: string; version: string; status: string; detail: string | null }[];
}

export interface BundleReport {
  ok: boolean;
  blockers: { kind: string; detail: string }[];
  warnings: { kind?: string; family?: string; key?: string; detail: string }[];
  added: Record<string, number>;
  updated: Record<string, number>;
  renamed_count: number;
  people: Record<string, number | boolean>;
  packages: { id: string; version: string; status: string; detail: string | null }[];
  dependencies: { kind: string; detail: string }[];
  not_reproduced: { table: string; rows: number; reason: string }[];
  external_config: { what: string; detail: string }[];
  files: Record<string, number>;
}

export interface WorkspaceTour {
  title: string;
  organisation?: string;
  synthetic?: boolean;
  notice?: string;
  description?: string;
  steps: { title: string; text: string; link?: string }[];
}

const B = "/v1/admin/bundles";
export interface BundleApplyBody { workspace_id: string; name: string; people_access: boolean }

export const bundlesApi = {
  list: () => request<{ exports: BundleSummary[]; imports: BundleSummary[]; demos: BundleSummary[] }>(B),
  exportWorkspace: (workspace_id: string) =>
    request<BundleSummary>(`${B}/exports`, { method: "POST", body: json({ workspace_id }) }),
  /** The ZIP, fetched with the person's own credentials. */
  download: async (id: string): Promise<Blob> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}${B}/exports/${encodeURIComponent(id)}/download`, {
      headers: authHeaders(session), cache: "no-store", referrerPolicy: "no-referrer" });
    if (!resp.ok) throw new ApiError(resp.status, await resp.json().catch(() => undefined));
    return resp.blob();
  },
  remove: (kind: "exports" | "imports", id: string) =>
    request<void>(`${B}/${kind}/${encodeURIComponent(id)}`, { method: "DELETE" }),
  upload: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<BundleSummary>(`${B}/imports`, { method: "POST", body: form });
  },
  preview: (id: string, body: BundleApplyBody) =>
    request<BundleReport>(`${B}/imports/${encodeURIComponent(id)}/preview`, { method: "POST", body: json(body) }),
  apply: (id: string, body: BundleApplyBody) =>
    request<BundleReport>(`${B}/imports/${encodeURIComponent(id)}/apply`, { method: "POST", body: json(body) }),
  previewDemo: (name: string, body: BundleApplyBody) =>
    request<BundleReport>(`${B}/demos/${encodeURIComponent(name)}/preview`, { method: "POST", body: json(body) }),
  applyDemo: (name: string, body: BundleApplyBody) =>
    request<BundleReport>(`${B}/demos/${encodeURIComponent(name)}/apply`, { method: "POST", body: json(body) }),
  tour: (workspaceId: string) =>
    request<{ workspace_id: string; tour: WorkspaceTour | null }>(`/v1/workspaces/${encodeURIComponent(workspaceId)}/tour`),
};

// ------------------------------------------------------------------ type migrations (instance administrators)

export type MigrationKind = "objects" | "tickets" | "documents";
export interface MigrationSource {
  uid: string; name: string; workspace_id: string; is_global: boolean; parent_schema_uid: string | null;
  custom: boolean; deprecated: boolean; records: Record<string, number>; records_below: Record<string, number>;
  /** A shared package type other workspaces use: a source only to be brought home. */
  package_type: boolean;
}
export interface MigrationTargetType {
  package_id: string; package_name: string; version: string; type: string; abstract: boolean; base: boolean;
  description: string;
}
export interface TargetResolution {
  workspace_id: string; home: string; package_id: string; type: string; schema_uid: string | null;
  installed_version: string | null; checksum: string | null; status: string; detail: string | null;
  brought_home?: string; copy_of?: string;
}
export interface AttributeRule {
  action: "copy" | "transform" | "provenance" | "review";
  to?: string | null; values?: Record<string, string | null>; cast?: string | null;
  name?: string; type?: string; records_with_value?: number;
}
export interface TypeMigrationView {
  id: string; kind: MigrationKind; source_schema_uid: string;
  source: { name: string; workspace_id: string; is_global: boolean; family: { uid: string; name: string; workspace_id: string }[] };
  include_descendants: boolean; workspaces: string[];
  target: { package_id: string; type: string; area: string; version: string; home?: "installed" | "own" };
  mapping: { attributes: Record<string, AttributeRule>; defaults: Record<string, unknown>;
             states: Record<string, string | null>; records: Record<string, string> };
  reason: string | null; status: string; verification: VerificationReport | null;
  created_by: string | null; created_at: string; updated_at: string;
  log?: { at: string; actor: string | null; event: string; [k: string]: unknown }[];
}
export interface MigrationFields {
  source: { key: string; name: string; type: string; options: string[]; values: string[] }[];
  target: { key: string; name: string; type: string; required: boolean; options: string[] }[];
  target_states: { key: string; name: string }[]; source_states: string[]; target_schema_uid: string | null;
}
export interface MigrationPreview {
  token: string; targets: TargetResolution[];
  counts: Record<string, Record<string, number>>; total: Record<string, number>;
  records: { uid: string; key: string | null; name: string; workspace_id: string; status: string; reasons: string[];
             changes: { field: string; before: unknown; after: unknown; provenance: boolean }[];
             state: { before: string | null; after: string | null } | null; provenance: Record<string, unknown> }[];
  records_listed: number; records_total: number; unmapped_values: Record<string, string[]>;
  deprecation: Deprecation;
}
export interface Deprecation { type: string; possible: boolean; blocking: { what: string; detail: string }[]; deprecated: boolean }
export interface VerificationReport {
  at: string; by: string; records: Record<string, number>;
  exceptions: { uid: string; workspace_id: string; problem: string }[]; deprecation: Deprecation;
}
export interface TypeProposal {
  ok: boolean; problems: string[]; notes: string[]; package_id: string; current_version: string; next_version: string;
  kind: string; type: string; yaml: string; manifest: Record<string, unknown>; checklist: string[];
}

const TM = "/v1/admin/type-migrations";
export const typeMigrationsApi = {
  list: () => request<TypeMigrationView[]>(TM),
  get: (id: string) => request<TypeMigrationView>(`${TM}/${encodeURIComponent(id)}`),
  sources: (kind: MigrationKind) => request<MigrationSource[]>(`${TM}/sources?kind=${kind}`),
  targets: (kind: MigrationKind) => request<MigrationTargetType[]>(`${TM}/targets?kind=${kind}`),
  resolve: (kind: MigrationKind, packageId: string, type: string, workspaces: string[], home: "installed" | "own" = "installed") =>
    request<TargetResolution[]>(`${TM}/targets/resolve?kind=${kind}&package_id=${encodeURIComponent(packageId)}` +
      `&type=${encodeURIComponent(type)}&workspaces=${encodeURIComponent(workspaces.join(","))}&home=${home}`),
  installPreview: (workspace_id: string, package_id: string) =>
    request<{ workspace_id: string; ok: boolean; plan?: PackagePlan; error?: string; catalogue_workspace_id?: string;
              needs?: { package_id: string; version: string; has: string | null }[] }>(
      `${TM}/install-preview`, { method: "POST", body: json({ workspace_id, package_id }) }),
  create: (body: { kind: MigrationKind; source_schema_uid: string;
                   target: { package_id: string; type: string; home?: "installed" | "own" };
                   workspaces: string[]; include_descendants: boolean; reason: string }) =>
    request<TypeMigrationView>(TM, { method: "POST", body: json(body) }),
  change: (id: string, body: Record<string, unknown>) =>
    request<TypeMigrationView>(`${TM}/${encodeURIComponent(id)}`, { method: "PATCH", body: json(body) }),
  fields: (id: string) => request<MigrationFields>(`${TM}/${encodeURIComponent(id)}/fields`),
  preview: (id: string) => request<MigrationPreview>(`${TM}/${encodeURIComponent(id)}/preview`, { method: "POST" }),
  apply: (id: string, token: string, batch_size = 100) =>
    request<{ applied: number; failed: number; left: number; status: string }>(
      `${TM}/${encodeURIComponent(id)}/apply`, { method: "POST", body: json({ token, batch_size }) }),
  verify: (id: string, deprecate: boolean) =>
    request<VerificationReport>(`${TM}/${encodeURIComponent(id)}/verify`, { method: "POST", body: json({ deprecate }) }),
  revert: (id: string) =>
    request<{ reverted: number; failed: number; status: string }>(`${TM}/${encodeURIComponent(id)}/revert`,
      { method: "POST", body: json({}) }),
  items: (id: string, status?: string) =>
    request<{ record_uid: string; workspace_id: string; status: string; batch: number | null; error: string | null;
              provenance: Record<string, unknown>; at: string; actor: string | null }[]>(
      `${TM}/${encodeURIComponent(id)}/items${status ? `?status=${status}` : ""}`),
  propose: (schema_uid: string, package_id: string, name?: string) =>
    request<TypeProposal>("/v1/admin/type-proposals", { method: "POST", body: json({ schema_uid, package_id, name }) }),
};

// --------------------------------------------------------------------------- catalogue collections

/** One collection this installation ships, and the release the catalogue workspace has. */
export interface CatalogueCollection {
  id: string;
  name: string;
  description: string;
  version: string;
  domain: string;
  owner: string;
  license: string;
  checksum: string;
  summary: string;
  vendors: number;
  models: number;
  requires: { packages: Record<string, string>; collections: Record<string, string> };
  problems: string[];
  installed_version: string | null;
  installed_at: string | null;
  upgrade_available: boolean;
}

/** A pinned source: a Git repository read at exactly `commit` (backend/catalogue/sources.lock.yaml). */
export interface CatalogueSourcePin {
  id: string;
  kind: "argus-collections" | "netbox-devicetype-library";
  repo: string;
  ref: string | null;
  commit: string;
  select: string[] | null;
  /** The lock file's pin; `ref` and `commit` differ when a maintainer pinned a newer release. */
  shipped_ref?: string | null;
  shipped_commit?: string;
  pinned_in?: "lock" | "administration";
  pinned_by?: string | null;
  pinned_at?: string | null;
  /** Pinned to a release tag: a newer one can be pinned from Administration. */
  releasable?: boolean;
}

/** A source's releases newer than the lock ARGUS ships (GET …/releases). */
export interface CatalogueReleases {
  source: string;
  repo: string;
  ref: string | null;
  commit: string;
  shipped_ref: string;
  shipped_commit: string;
  releases: { tag: string; commit: string; current: boolean; newer: boolean }[];
}

/** A model made here, proposed to the catalogue repository as a pull request. */
export interface CatalogueProposal {
  id: number;
  record_uid: string;
  record_name: string | null;
  catalogue_id: string;
  vendor_id: string | null;
  collection_id: string;
  repository: string;
  number: number | null;
  url: string | null;
  state: "open" | "merged" | "closed" | "installed";
  proposed_by: string;
  proposed_at: string;
  files: string[];
}

export interface CatalogueProposalDraft {
  record_uid: string;
  entry: Record<string, string>;
  vendor: { id: string; name: string; new: boolean; record_uid: string | null; entry?: Record<string, unknown>;
            library_name?: string };
  collections: { id: string; name: string; version: string; domains: string[] }[];
  device_classes: string[];
  /** What the record says, when it is not a catalogue class: the entry's class, if any, is ARGUS's reading of it. */
  device_class_written?: string;
  source_kinds: string[];
  repository: string | null;
  enabled: boolean;
}

export interface CatalogueProposalIn {
  record_uid: string;
  entry: Record<string, string>;
  vendor: { id?: string; name?: string; website?: string; aliases?: string[] };
  collection: { id: string; name?: string; description?: string; domain?: string };
  source: { kind: string; ref: string; note?: string };
}

export interface CatalogueHistoryRow {
  collection_id: string;
  from_version: string | null;
  version: string;
  checksum: string;
  result: { counts?: Record<string, number> };
  installed_by: string;
  installed_at: string | null;
}

export type CatalogueFieldDecision = "managed" | "local" | "propose";

export interface CataloguePlanField {
  field: string;
  record: unknown;
  release: unknown;
  action: CatalogueFieldDecision | "conflict" | null;
}

export interface CataloguePlanItem {
  catalogue_id: string;
  kind: "vendor" | "model";
  collection: string;
  category: "add" | "change" | "link" | "conflict" | "transfer" | "retire" | "unchanged";
  record_uid: string | null;
  record_name: string | null;
  fields: CataloguePlanField[];
  notes: string[];
  needs_decision: boolean;
}

export interface CataloguePlan {
  workspace_id: string;
  counts: Record<string, number>;
  undecided: string[];
  trial?: string | null;
  releases: {
    collection: string;
    from_version: string | null;
    version: string;
    checksum: string;
    already_installed: boolean;
    counts: Record<string, number>;
    not_stored: Record<string, number>;
    items: CataloguePlanItem[];
  }[];
}

export interface CatalogueDecision {
  action?: "link" | "create";
  record_uid?: string;
  fields?: Record<string, CatalogueFieldDecision>;
}

export interface CatalogueModelRow {
  uid: string;
  key: string;
  name: string;
  vendor: string | null;
  vendor_ref: string | null;
  model_code: string | null;
  device_class: string | null;
  catalogue_id: string | null;
  collection: string | null;
  version: string | null;
  status: "catalogue" | "local" | "retired";
  review: boolean;
  units: number;
  /** The domains of its collection (packages), `local` for a model made here, `unspecified` otherwise. */
  domains?: string[];
}

export interface ModelSearch {
  installed: { uid: string; key: string; name: string; vendor: string | null; model_code: string | null; catalogue_id: string | null }[];
  library: { catalogue_id: string; name: string; vendor: string; model_code: string; part_number: string | null;
             collection: string; source: "netbox" | "argus" }[];
  more: boolean;
}

/** One domain of the model navigator, with its device classes and their vendors, counted. */
export interface CatalogueDomainNode {
  domain: string;
  name: string;
  count: number;
  classes: { device_class: string; count: number; vendors: { vendor: string; count: number }[] }[];
}

export interface CatalogueBrowse {
  workspace_id: string;
  total: number;
  models: CatalogueModelRow[];
  facets: Record<"device_class" | "vendor" | "collection" | "status" | "domain", Record<string, number>>;
  navigator?: CatalogueDomainNode[];
  domain_names?: Record<string, string>;
}

export type CatalogueValueSource = "collection" | "edited" | "local" | "correction" | "record";

export interface CatalogueRecordField {
  field: string;
  label: string;
  value: unknown;
  ref: string | null;
  source: CatalogueValueSource;
  collection_value: unknown;
  conflict: { release: unknown; record: unknown; version: string } | null;
  correction: { value: unknown; by: string; release: unknown; at?: string; reason?: string | null } | null;
}

export interface CatalogueRecord {
  uid: string;
  key: string;
  name: string;
  type: string;
  kind: "vendor" | "model";
  record_status: string;
  is_global: boolean;
  fields: CatalogueRecordField[];
  entry: {
    catalogue_id: string;
    collection_id: string;
    collection_version: string;
    shipped_version?: string;
    status: string;
    adopted_at: string | null;
    adopted_by: string | null;
    managed_fields: string[];
  } | null;
  stated_only: Record<string, unknown>;
  relations: { verb: string; model: string }[];
  sources: { kind: string; ref?: string; revision?: string; checked?: string; note?: string }[];
  retired: { since: string; reason: string; replaced_by?: string } | null;
  units: { workspace_id: string | null; name: string; count: number }[];
  releases: { version: string; from_version: string | null; installed_at: string | null; installed_by: string }[];
}

export interface CatalogueReviewItem {
  catalogue_id: string;
  record_uid: string;
  name: string | null;
  collection_id: string;
  conflicts: Record<string, { release: unknown; record: unknown; version: string }>;
  corrections: Record<string, { value: unknown; release: unknown; by: string }>;
  edited: string[];
}

/** Corrections proposed back to Git, as one unified diff per source repository. */
export interface CataloguePatches {
  patches: { repo: "argus-catalogue" | "devicetype-library"; diff: string }[];
  items: { catalogue_id: string; field: string; from: unknown; to: unknown; by: string | null; reason: string | null;
           repo?: string; file?: string; status: "patched" | "skipped"; why?: string }[];
}

const CC = "/v1/catalogue/collections";

export interface GlpiMatchReport {
  status: "ran" | "unchanged";
  proposals: number;
  exact: number;
  near: number;
  ambiguous: { manufacturer: string; model: string; candidates: string[] }[];
  unmatched: { manufacturer: string; model: string; units: number }[];
}

/** GLPI's devices in the current workspace matched to catalogue models, through the review queue. */
export const glpiMatchesApi = {
  unmatched: () => request<{ workspace_id: string; unmatched: GlpiMatchReport["unmatched"] }>("/v1/catalogue/glpi-matches"),
  /** In the current workspace, or in `workspaceId` (Administration › Catalogue). */
  run: (workspaceId?: string) => request<GlpiMatchReport>("/v1/catalogue/glpi-matches",
    { method: "POST", ...(workspaceId ? { headers: { "X-Workspace-Id": workspaceId } } : {}) }),
};

/** A facility record's placement that a change of sharing would end (docs/sites.md). */
export interface PlacementEnding {
  workspace_id: string;
  record: { uid: string; key: string; name: string };
  place_uid: string | null;
  plan_uid: string | null;
}

/** Sites: laboratories whose places their facility workspaces use (administrators). */
export const sitesApi = {
  administrators: (siteId: string) =>
    request<ScopedAdministrator[]>(`/v1/admin/sites/${encodeURIComponent(siteId)}/administrators`),
  addAdministrator: (siteId: string, email: string) =>
    request<ScopedAdministrator>(`/v1/admin/sites/${encodeURIComponent(siteId)}/administrators`,
      { method: "POST", body: json({ email }) }),
  removeAdministrator: (siteId: string, userId: string) =>
    request<void>(`/v1/admin/sites/${encodeURIComponent(siteId)}/administrators/${encodeURIComponent(userId)}`,
      { method: "DELETE" }),
  list: () => request<{ id: string; name: string; facilities: string[]; shared_places: number; withheld: number }[]>(
    "/v1/admin/sites"),
  groupGrants: (siteId: string) =>
    request<{ site_id: string; workspaces: string[]; roles: string[]; grants: SiteGroupGrant[] }>(
      `/v1/admin/sites/${encodeURIComponent(siteId)}/group-grants`),
  previewGroupGrant: (siteId: string, input: { group_uid: string; role_id: string }) =>
    request<SiteGroupGrantPreview>(`/v1/admin/sites/${encodeURIComponent(siteId)}/group-grants/preview`,
      { method: "POST", body: json(input) }),
  grantGroup: (siteId: string, input: { group_uid: string; role_id: string }) =>
    request<SiteGroupGrant>(`/v1/admin/sites/${encodeURIComponent(siteId)}/group-grants`,
      { method: "POST", body: json(input) }),
  revokeGroupGrant: (siteId: string, grantId: number) =>
    request<void>(`/v1/admin/sites/${encodeURIComponent(siteId)}/group-grants/${grantId}`, { method: "DELETE" }),
  setRole: (workspaceId: string, site: boolean) =>
    request<{ workspace_id: string; role: string | null; ended: string[] }>(
      `/v1/admin/sites/${encodeURIComponent(workspaceId)}/role`, { method: "PUT", body: json({ site }) }),
  /** Without `confirm`, leaving a site answers with the placements that would end, and changes nothing. */
  setSite: (workspaceId: string, siteId: string | null, confirm = false) =>
    request<{ workspace_id: string; site_id: string | null; preview?: boolean; would_end?: PlacementEnding[]; ended?: string[];
              access?: SiteMoveAccess }>(
      `/v1/admin/sites/${encodeURIComponent(workspaceId)}/site`, { method: "PUT", body: json({ site_id: siteId, confirm }) }),
  /** A site's place: shared with the facilities, or withheld (with what is inside it). */
  sharing: (assetUid: string) =>
    request<PlaceSharing>(`/v1/assets/${encodeURIComponent(assetUid)}/site-sharing`),
  setSharing: (assetUid: string, shared: boolean, confirm = false) =>
    request<PlaceSharing & { preview?: boolean; would_withhold?: number; would_end?: PlacementEnding[]; ended?: string[] }>(
      `/v1/assets/${encodeURIComponent(assetUid)}/site-sharing`, { method: "PUT", body: json({ shared, confirm }) }),
};

export interface PlaceSharing {
  uid: string;
  site: string;
  facilities: string[];
  shared: boolean;
  withheld: boolean;
  withheld_by: { uid: string; key: string; name: string } | null;
  inside: number;
}

/** GET /v1/admin/catalogue: the installation's catalogue workspace and what depends on it. */
export interface SystemCatalogueStatus {
  designated: string | null;
  candidates: string[];
  name?: string;
  records?: Record<string, number>;
  other_records?: Record<string, number>;
  other_record_list?: { uid: string; key: string; name: string; type: string }[];
  not_shared?: number;
  shared_types?: number;
  own_types?: number;
  hanging?: Record<string, string[]>;
  units?: Record<string, number>;
  collections?: Record<string, string>;
}

export const systemCatalogueApi = {
  status: () => request<SystemCatalogueStatus>("/v1/admin/catalogue"),
  designate: (workspaceId: string) =>
    request<SystemCatalogueStatus>("/v1/admin/catalogue/designate", { method: "POST", body: json({ workspace_id: workspaceId }) }),
};

export const catalogueCollectionsApi = {
  list: () => request<{ workspace_id: string; sources: CatalogueSourcePin[]; collections: CatalogueCollection[];
                         history: CatalogueHistoryRow[] }>(CC),
  models: (params: { q?: string; device_class?: string; vendor?: string; status?: string; collection?: string; domain?: string }) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return request<CatalogueBrowse>(`${CC}/models${qs ? `?${qs}` : ""}`);
  },
  record: (uid: string) => request<CatalogueRecord>(`${CC}/records/${encodeURIComponent(uid)}`),
  /** A picker's search: installed models first, then the pinned sources' (the NetBox library among them). */
  searchModels: (q: string, every = false) =>
    request<ModelSearch>(`${CC}/models/search?${new URLSearchParams({ q, ...(every ? { every: "true" } : {}) })}`),
  /** The pinned sources' models only, those like a record already here included: what a model made by hand is
   *  linked to. */
  searchSources: (q: string) =>
    request<ModelSearch>(`${CC}/models/search?${new URLSearchParams({ q, every: "true", sources_only: "true" })}`),
  /** A model made by hand, linked to the same one in the sources: its empty fields filled, its own kept. */
  link: (catalogueId: string, recordUid: string) =>
    request<{ uid: string; name: string; installed: boolean; filled: string[]; kept: string[] }>(`${CC}/models/link`,
      { method: "POST", body: json({ catalogue_id: catalogueId, record_uid: recordUid }) }),
  /** Install one model of the sources (and its vendor): 409 names an existing record to choose instead. */
  installOne: (catalogueId: string) =>
    request<{ uid: string; key: string; name: string; installed: boolean }>(`${CC}/models/install-one`,
      { method: "POST", body: json({ catalogue_id: catalogueId }) }),
  /** The catalogue's models this workspace is not offered by default: collections for domains it has no package of. */
  offered: () => request<{ workspace_id: string; packages: string[]; hidden: string[];
                           collections: Record<string, { domains: string[] | null; offered: boolean }> }>(`${CC}/offered`),
  review: () => request<CatalogueReviewItem[]>(`${CC}/review`),
  corrections: () => request<CataloguePatches>(`${CC}/corrections`),
  /** `manifest`: a migration manifest's YAML text (`python -m app.catalogue export`), read by the server. */
  preview: (collections: string[], decisions: Record<string, CatalogueDecision>, manifest?: string | null) =>
    request<CataloguePlan>(`${CC}/preview`, { method: "POST", body: json({ collections, decisions, manifest: manifest ?? null }) }),
  install: (collections: string[], decisions: Record<string, CatalogueDecision>, manifest?: string | null) =>
    request<CataloguePlan>(`${CC}/install`, { method: "POST", body: json({ collections, decisions, manifest: manifest ?? null }) }),
  releases: (source: string) => request<CatalogueReleases>(`${CC}/releases?${new URLSearchParams({ source })}`),
  /** Read a newer release: checked by the server first; installs nothing. */
  pin: (source: string, ref: string) =>
    request<{ source: string; ref: string; commit: string; previous_ref: string | null }>(`${CC}/pin`,
      { method: "POST", body: json({ source, ref }) }),
  unpin: (source: string) =>
    request<{ source: string; ref: string; commit: string }>(`${CC}/pin/${encodeURIComponent(source)}`, { method: "DELETE" }),
  proposals: () => request<{ enabled: boolean; repository: string | null; proposals: CatalogueProposal[] }>(`${CC}/proposals`),
  proposalDraft: (recordUid: string) =>
    request<CatalogueProposalDraft>(`${CC}/proposals/draft?${new URLSearchParams({ record_uid: recordUid })}`),
  proposalPreview: (body: CatalogueProposalIn) =>
    request<{ title: string; base: string; files: Record<string, string>; repository: string }>(`${CC}/proposals/preview`,
      { method: "POST", body: json(body) }),
  propose: (body: CatalogueProposalIn) =>
    request<CatalogueProposal>(`${CC}/proposals`, { method: "POST", body: json(body) }),
  /** The catalogue's Vendor of this name or alias, or a new one (maintainers). */
  addVendor: (name: string) =>
    request<{ uid: string; key: string; name: string; created: boolean }>(`${CC}/vendors`, { method: "POST", body: json({ name }) }),
  decideField: (catalogueId: string, field: string, decision: CatalogueFieldDecision, reason?: string) =>
    request<unknown>(`${CC}/entries/${catalogueId.split("/").map(encodeURIComponent).join("/")}/fields`,
                     { method: "POST", body: json({ field, decision, reason }) }),
};

/** Administration › Ask evaluation (backend app/ask_eval, docs/ask-eval.md). */
export interface AskEvalSettings {
  base_url: string | null; api_key_set: boolean; models: string[]; release_model: string | null;
  embedding_model: string | null; rerank_model: string | null; judge_model: string | null;
  judge_base_url: string | null; judge_api_key_set: boolean; approved_hosts: string[]; repeats: number;
  case_timeout_s: number; max_output_tokens: number | null; updated_by: string | null; updated_at: string | null;
  database_configured: boolean;
  /** The evaluation database's name (never its address); where it comes from. */
  database?: string | null;
  database_source?: "configured" | "same server" | null;
}
export interface AskEvalRow {
  model: string; status?: string; reason?: string | null; runs?: number; skipped?: number; pass_rate?: number | null;
  factual_pass_rate?: number | null; evidence_retrieval?: number | null; citation_support?: number | null;
  correct_abstention?: number | null; critical_failures?: number; completion_failures?: number; timeouts?: number;
  latency_p50_s?: number | null; latency_p95_s?: number | null; tokens_mean?: number | null; flaky_cases?: string[];
  served_models?: string[];
}
export interface AskEvalRun {
  id: string; kind: string; release: string; commit: string | null; status: string; source: string;
  requested_by: string | null; models: string[]; progress: { done?: number; total?: number; case?: string; model?: string } | null;
  summary: AskEvalRow[] | null; report_sha256: string | null; public_sha256: string | null; error: string | null;
  created_at: string; started_at: string | null; finished_at: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  report?: any;
}
export interface AskEvalRelease {
  release: string; current: boolean; runs: number;
  release_quality: AskEvalRun | { status: "not run" };
  benchmark: AskEvalRun | { status: "not run" };
}
export const askEvalApi = {
  settings: () => request<AskEvalSettings>("/v1/admin/ask-eval/settings"),
  saveSettings: (input: Partial<AskEvalSettings> & { api_key?: string; clear_api_key?: boolean; judge_api_key?: string;
                                                    clear_judge_api_key?: boolean }) =>
    request<AskEvalSettings>("/v1/admin/ask-eval/settings", { method: "PUT", body: json(input) }),
  releases: () => request<{ current: string; releases: AskEvalRelease[] }>("/v1/admin/ask-eval/releases"),
  runs: () => request<AskEvalRun[]>("/v1/admin/ask-eval/runs"),
  run: (id: string) => request<AskEvalRun>(`/v1/admin/ask-eval/runs/${encodeURIComponent(id)}`),
  start: (input: { kind: "release" | "benchmark" | "simulated"; models?: string[]; repeats?: number }) =>
    request<AskEvalRun>("/v1/admin/ask-eval/runs", { method: "POST", body: json(input) }),
  /** Answers rated down, as draft evaluation cases (YAML), fetched signed in, as a URL to save. */
  feedbackDrafts: async (since?: string): Promise<{ url: string; count: number }> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}/v1/admin/ask-eval/feedback-drafts.yaml${since ? `?since=${encodeURIComponent(since)}` : ""}`,
                             { headers: authHeaders(session) });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    return { url: URL.createObjectURL(await resp.blob()), count: Number(resp.headers.get("X-Drafts") ?? 0) };
  },
  /** A report file, fetched signed in, as a URL to save. */
  download: async (id: string, fmt: "json" | "md" | "html", isPublic = false): Promise<string> => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}/v1/admin/ask-eval/runs/${encodeURIComponent(id)}/report.${fmt}${isPublic ? "?public=true" : ""}`,
                             { headers: authHeaders(session) });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    return URL.createObjectURL(await resp.blob());
  },
};

// --- rack elevations (docs/rack-elevation.md) ---------------------------------------------------------------------

export interface RackMountingView {
  uid: string;
  kind: "device" | "shelf" | "reserved" | "zero_u";
  start_u: number | null;
  height_u: number;
  top_u: number | null;
  face: "front" | "rear" | "both";
  shelf_uid: string | null;
  label: string | null;
  note: string | null;
  source: string;
  evidence: Record<string, unknown> | null;
  asset: { uid: string; key: string | null; name: string; type: string } | null;
  /** When the stored mounting began; null for one a preview would make. */
  since: string | null;
}
export interface RackProblem { code: string; message: string; mounting?: string; with?: string; asset_uid?: string | null }
export interface RackElevationView {
  rack: { uid: string; key: string | null; name: string; units: number; workspace_id: string };
  mountings: RackMountingView[];
  free: Record<"front" | "rear", { from_u: number; to_u: number; units: number }[]>;
  used_units: Record<"front" | "rear", number>;
  problems: RackProblem[];
  /** The floor plan the rack is a point on. */
  plan?: { uid: string; name: string } | null;
  /** Units said to be in the rack that have no position in it yet. */
  unplaced?: RackCandidate[];
  /** Units mounted here whose Located in does not say this rack. */
  not_located?: string[];
}
export interface RackOp {
  op: "place" | "shelf" | "reserve" | "update" | "remove";
  asset_uid?: string;
  mounting_uid?: string;
  kind?: "device" | "zero_u";
  start_u?: number;
  height_u?: number;
  face?: "front" | "rear" | "both";
  shelf_uid?: string;
  ref?: string;
  label?: string;
  note?: string;
  source?: string;
  evidence?: Record<string, unknown>;
}
export interface RackChangeResult {
  ok: boolean;
  changes: { op: string; mounting: string; asset_uid: string | null; name: string; before: string | null; after: string | null; text: string }[];
  problems: RackProblem[];
  elevation: RackElevationView;
  notes?: string[];
}
export interface RackCandidate {
  uid: string; key: string | null; name: string; type: string; serial: string | null; suggested_height_u: number | null;
  mounted: { rack_uid: string; rack: string | null; start_u: number | null; height_u: number; face: string } | null;
}
export interface RackHistoryRow extends RackMountingView { state: string; by: string | null; from: string | null; until: string | null }

export const racksApi = {
  get: (uid: string) => request<RackElevationView>(`/v1/racks/${encodeURIComponent(uid)}`),
  history: (uid: string) => request<RackHistoryRow[]>(`/v1/racks/${encodeURIComponent(uid)}/history`),
  preview: (uid: string, operations: RackOp[]) =>
    request<RackChangeResult>(`/v1/racks/${encodeURIComponent(uid)}/preview`, { method: "POST", body: json({ operations }) }),
  apply: (uid: string, operations: RackOp[]) =>
    request<RackChangeResult>(`/v1/racks/${encodeURIComponent(uid)}/apply`, { method: "POST", body: json({ operations }) }),
  candidates: (q: string) => request<RackCandidate[]>(`/v1/racks/candidates?q=${encodeURIComponent(q)}`),
  /** Every unit mounted here gets this rack as its Located in. */
  locate: (uid: string) => request<{ located: number; notes: string[]; elevation: RackElevationView }>(
    `/v1/racks/${encodeURIComponent(uid)}/locate`, { method: "POST" }),
  /** Where a unit is mounted now; null when it is in no rack. */
  of: (assetUid: string) =>
    request<{ mounting_uid: string; rack: { uid: string; key: string | null; name: string }; kind: string;
              start_u: number | null; height_u: number; face: string; shelf_uid: string | null } | null>(
      `/v1/racks/of/${encodeURIComponent(assetUid)}`),
};

export type PlanLayerId = "places" | "beamline" | "racks" | "fixed" | "devices" | "paths" | "zones" | "tickets" | "activities";

export interface PlanLayerItem {
  uid: string; key: string | null; name: string; type: string; x: number; y: number; layer: PlanLayerId;
  tickets: number; activities: number;
  /** How high its floor stands above the plan's ground, in metres (0: the ground floor, or no floor said). */
  floor_m?: number;
  /** A rack: one point, however many units it holds. */
  rack?: { holds: number; mounted: boolean; units?: number };
  /** Which way it faces: degrees clockwise from the plan's up. */
  rotation?: number;
  /** Placed on the plan of a room inside this plan's place (named here), shown where it is. */
  on_plan?: string;
  /** How the 3D view draws it, when not as a plain block: a workstation as the desk it is used at. */
  shape?: "desk";
  /** A workstation's attached peripherals (monitors, a printer…), put on its desk. */
  peripherals?: { uid: string; key: string | null; name: string; type: string; kind: string }[];
  /** A beam element: its kind (for its shape), its length along the beam and its position s, in metres. */
  element?: { kind: string; length: number | null; s: number | null };
}

export interface PlanShape { uid: string; key: string | null; name: string; type: string; layer: PlanLayerId; points: [number, number][];
  /** How high its floor stands above the plan's ground (a room of the first floor), in metres. */
  floor_m?: number }

export interface PlanLayersView extends FloorPlanView {
  layers: { id: PlanLayerId; label: string; on: boolean; count: number }[];
  items: PlanLayerItem[];
  outlines: PlanShape[];
  routes: PlanShape[];
  /** The building's walls [x, y, w, h] in px, on a drawing made by ARGUS (a demo's or "Draw a plan"); else null. */
  building?: [number, number, number, number] | null;
  tickets: { uid: string; key: string | null; title: string; state: string; priority: string | null; asset_uid: string; shown_at: string }[];
  activities: { id: string; title: string; status: string; planned_start: string | null; asset_uid: string; shown_at: string }[];
  /** Units held in the racks shown, not points of their own. */
  in_racks: number;
  /** Each of those units, and the rack on this plan that holds it. */
  held: Record<string, string>;
}

export interface TunnelRef { uid: string; key: string | null; name: string; type: string }

export interface TunnelHardware extends TunnelRef {
  serial?: string | null;
  room: TunnelRef | null;
  rack: TunnelRef | null;
  spot: { plan: { uid: string; name: string }; x: number; y: number; via: TunnelRef | null } | null;
  supplies: (TunnelRef & { rack: TunnelRef | null; room: TunnelRef | null })[];
  tickets: { uid: string; key: string | null; title: string; state: string }[];
}

export interface TunnelElement {
  uid: string; name: string; key: string | null; element_kind: string | null; s: number | null; length: number | null;
  index: number; hardware: TunnelHardware[];
}

export interface TunnelView {
  path: TunnelRef; topology: string | null; length: number | null; dataset_uid: string | null;
  elements: TunnelElement[];
  rooms: (TunnelRef & { from_s: number; to_s: number })[];
  /** Every element has its s: drawn to scale. */
  with_s: boolean;
}

export interface PlanSceneUnit {
  uid: string; key: string | null; name: string; type: string; rack_uid: string;
  start_u: number | null; height_u: number | null; face: "front" | "rear" | "both" | null; kind: string | null;
}

export interface PlanSceneView extends PlanLayersView {
  metres_per_px: number;
  /** False: the plan is not placed on the map and a tenth of a metre a pixel is assumed. */
  scale_known: boolean;
  units: PlanSceneUnit[];
  relations: { from: string; to: string; type: string }[];
  /** On a plan ARGUS drew, its rooms, as walls; `uid` is the room record a room stands for, if any. */
  drawn_rooms?: (Omit<PlanShape, "uid"> & { uid: string | null })[];
}

/** A change an assistant proposed through MCP, waiting for a person (docs/mcp-proposals.md). */
export interface AssistantProposal extends AskAction {
  conversation: { id: string; title: string; from: string | null };
  created_at: string;
}

export const proposalsApi = {
  list: (status: "proposed" | "all" = "proposed") => request<AssistantProposal[]>(`/v1/proposals?status=${status}`),
  apply: (ids: string[]) => request<AssistantProposal[]>("/v1/proposals/apply", { method: "POST", body: json({ ids }) }),
  discard: (ids: string[]) => request<AssistantProposal[]>("/v1/proposals/discard", { method: "POST", body: json({ ids }) }),
};

// --------------------------------------------------------------------------- rack survey (docs/rack-census.md)

export interface CensusProposal {
  value: unknown; label?: string | null; confidence?: number | null; evidence?: string | null; grounded?: boolean;
  source: string;
}
export type CensusValue = { value: unknown; source: string; confidence?: number } | string | number;
export interface CensusDuplicate {
  uid: string; key: string | null; name: string; type: string; why: string; strength: "strong" | "medium" | "weak";
  mounted: { rack: string | null; start_u: number | null } | null;
}
export interface CensusItem {
  id: string;
  photos: { uid: string; role: string }[];
  proposals: Record<string, CensusProposal>;
  values: Record<string, CensusValue>;
  decision: "link" | "create" | "skip" | null;
  asset_uid: string | null;
  duplicates?: CensusDuplicate[];
  duplicate_checked?: boolean;
  note?: string | null;
  seen_in?: { photo: string; index: number };
  in_argus?: CensusRecord;
}
export interface CensusRecord { uid: string; key: string | null; name: string }
export interface CensusMounted {
  asset_uid: string; key: string | null; name: string; type: string | null; kind: string;
  start_u: number | null; height_u: number; face: string; on_shelf: boolean;
}
export interface CensusSeenUnit {
  kind: string | null; type: string | null; manufacturer: string | null; model: string | null; label: string | null;
  height_u: number | null; gap_above_u: number; start_u: number | null; confidence: number | null; evidence: string | null;
  in_argus?: CensusRecord | null;
}
export interface Census {
  uid: string; state: "open" | "applied" | "abandoned"; created_by: string; updated_at: string;
  rack: {
    existing?: string;
    photos: { uid: string; role: string }[];
    proposals: Record<string, CensusProposal>;
    values: Record<string, unknown>;
    candidates: { uid: string; key: string | null; name: string; why: string }[];
    note?: string | null;
    seen?: { photo: string; face: string; units: CensusSeenUnit[]; note?: string | null; taken: number[];
             hint?: string | null; evidence?: string | null };
    record: { uid: string; key: string | null; name: string; units: number } | null;
    mounted?: CensusMounted[];
  };
  items: CensusItem[];
}
export interface CensusReview {
  ok: boolean;
  missing: { item: string | null; field: string; message: string }[];
  problems: { code: string; message: string }[];
  changes: string[];
  new_records: number;
  new_rack: boolean;
  units: number;
}

const census = (uid: string, rest = "") => `/v1/rack-census/${encodeURIComponent(uid)}${rest}`;

export const censusApi = {
  start: (body: { rack_uid?: string; place_uid?: string } = {}) =>
    request<Census>("/v1/rack-census", { method: "POST", body: json(body) }),
  open: () => request<{ uid: string; updated_at: string; created_by: string; rack: string | null; items: number }[]>(
    "/v1/rack-census"),
  get: (uid: string) => request<Census>(census(uid)),
  abandon: (uid: string) => request<Census>(census(uid), { method: "DELETE" }),
  /** `hint`: what the person says about the photo ("a rack with 11 switches"), a guide to its reading. */
  photo: (uid: string, role: "rack_front" | "rack_rear" | "device" | "label", file: File, item?: string, hint?: string) =>
    upload<{ photo: string; item?: string; reading: { note?: string | null }; survey: Census }>(
      census(uid, "/photos"), { role, item: item ?? "", file, hint: hint ?? "" }),
  takeSeen: (uid: string, body: { units?: number[]; top_u?: number; use?: boolean; rack?: boolean }) =>
    request<Census>(census(uid, "/seen"), { method: "POST", body: json(body) }),
  setRack: (uid: string, body: { existing?: string; values?: Record<string, unknown> }) =>
    request<Census>(census(uid, "/rack"), { method: "PUT", body: json(body) }),
  setItem: (uid: string, item: string, body: { values?: Record<string, unknown>; decision?: string;
                                               asset_uid?: string; duplicate_checked?: boolean }) =>
    request<Census>(census(uid, `/items/${encodeURIComponent(item)}`), { method: "PUT", body: json(body) }),
  removeItem: (uid: string, item: string) =>
    request<Census>(census(uid, `/items/${encodeURIComponent(item)}`), { method: "DELETE" }),
  review: (uid: string) => request<CensusReview>(census(uid, "/review")),
  apply: (uid: string) => request<{ ok: boolean; rack: { uid: string; key: string | null; name: string };
                                    created: { uid: string; name: string }[]; changes: string[] }>(
    census(uid, "/apply"), { method: "POST", body: json({}) }),
  /** Records whose key, name, label or serial contains `q` — of these types when given. */
  find: (q: string, types?: string[]) =>
    request<Asset[]>(`/v1/assets?q=${encodeURIComponent(q)}&sort=name&limit=25`).then(
      (rows) => (types ? rows.filter((a) => types.includes(a.type)) : rows)),
};

/** What the server said went wrong, also for the survey's own errors ({detail: {error}}). */
export function censusProblem(e: unknown): string {
  if (e instanceof ApiError) {
    const d = (e.body as { detail?: unknown } | undefined)?.detail as { error?: string; missing?: { message: string }[] } | string | undefined;
    if (d && typeof d === "object" && d.error) return d.error;
    if (d && typeof d === "object" && d.missing?.length) return d.missing.map((m) => m.message).join("\n");
  }
  return problemText(e);
}


// --------------------------------------------------------------------------- the service portal (docs/service-portal.md)

const site = (siteId: string) => `/v1/support/sites/${encodeURIComponent(siteId)}`;
const desk = (siteId: string) => `/v1/admin/sites/${encodeURIComponent(siteId)}/service-desk`;

async function portalUpload<T>(path: string, form: FormData): Promise<T> {
  const session = await loadSession();
  if (!session) throw new Error("Not signed in");
  // A portal call names its site itself: no current workspace is sent with it.
  const resp = await fetch(`${session.baseUrl}${path}`, {
    method: "POST", headers: { Authorization: `Bearer ${session.token}` }, body: form,
  });
  const text = await resp.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!resp.ok) throw new ApiError(resp.status, data);
  return data as T;
}

/** The message a portal error carries (`detail.error`), else the API's own. */
export function portalError(e: unknown): string | null {
  if (!(e instanceof ApiError)) return e instanceof Error ? e.message : null;
  const d = (e.body as { detail?: unknown } | null)?.detail;
  if (d && typeof d === "object" && "error" in d) return String((d as { error: unknown }).error);
  return e.detail;
}

export function portalErrorCode(e: unknown): string | null {
  if (!(e instanceof ApiError)) return null;
  const d = (e.body as { detail?: { code?: string } } | null)?.detail;
  return d && typeof d === "object" ? d.code ?? null : null;
}

export const portalApi = {
  sites: () => request<PortalSite[]>("/v1/support/sites"),
  catalogue: (siteId: string) => request<PortalCatalogue>(site(siteId)),
  form: (siteId: string, requestTypeUid: string) =>
    request<PortalForm>(`${site(siteId)}/request-types/${encodeURIComponent(requestTypeUid)}`),
  preview: (siteId: string, requestTypeUid: string | null, originWorkspaceId: string) =>
    request<RoutePreview>(`${site(siteId)}/route-preview`, {
      method: "POST", body: json({ request_type_uid: requestTypeUid, origin_workspace_id: originWorkspaceId }),
    }),
  submit: (siteId: string, payload: SubmitPayload, files: File[]) => {
    const form = new FormData();
    form.append("payload", JSON.stringify(payload));
    for (const f of files) form.append("files", f);
    return portalUpload<SubmitReceipt>(`${site(siteId)}/requests`, form);
  },
  mine: (siteId: string) => request<MyRequestSummary[]>(`${site(siteId)}/requests`),
  get: (siteId: string, uid: string) => request<MyRequestDetail>(`${site(siteId)}/requests/${uid}`),
  reply: (siteId: string, uid: string, body: string) =>
    request<MyRequestDetail>(`${site(siteId)}/requests/${uid}/messages`, {
      method: "POST", body: json({ body, uid: crypto.randomUUID() }),
    }),
  addFile: (siteId: string, uid: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return portalUpload<MyRequestDetail>(`${site(siteId)}/requests/${uid}/attachments`, form);
  },
  reopen: (siteId: string, uid: string, body: string) =>
    request<MyRequestDetail>(`${site(siteId)}/requests/${uid}/reopen`, { method: "POST", body: json({ body }) }),
  downloadFile: async (siteId: string, uid: string, attachmentUid: string, filename: string) => {
    const session = await loadSession();
    if (!session) throw new Error("Not signed in");
    const resp = await fetch(`${session.baseUrl}${site(siteId)}/requests/${uid}/attachments/${attachmentUid}`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (!resp.ok) throw new ApiError(resp.status, await resp.text());
    const url = URL.createObjectURL(await resp.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  assist: (siteId: string, text: string, originWorkspaceId: string, useAi: boolean) =>
    request<PortalAssistResult>(`${site(siteId)}/assist`, {
      method: "POST", body: json({ text, origin_workspace_id: originWorkspaceId, use_ai: useAi }),
    }),
  queues: () => request<WorkspaceQueues>("/v1/support/queues"),
};

export const serviceDeskApi = {
  get: (siteId: string) => request<ServiceDesk>(desk(siteId)),
  options: (siteId: string) => request<ServiceDeskOptions>(`${desk(siteId)}/options`),
  saveSettings: (siteId: string, input: Omit<ServiceDeskSettings, "site_id" | "site_name" | "version">) =>
    request<ServiceDesk>(`${desk(siteId)}/settings`, { method: "PUT", body: json(input) }),
  createService: (siteId: string, input: ServiceInput) =>
    request<AdminService>(`${desk(siteId)}/services`, { method: "POST", body: json(input) }),
  updateService: (siteId: string, uid: string, input: ServiceInput) =>
    request<AdminService>(`${desk(siteId)}/services/${uid}`, { method: "PUT", body: json(input) }),
  authorize: (siteId: string, uid: string) =>
    request<AdminService>(`${desk(siteId)}/services/${uid}/authorize`, { method: "POST" }),
  revoke: (siteId: string, uid: string) =>
    request<AdminService>(`${desk(siteId)}/services/${uid}/revoke`, { method: "POST" }),
  publish: (siteId: string, uid: string) =>
    request<AdminService>(`${desk(siteId)}/services/${uid}/publish`, { method: "POST" }),
  unpublish: (siteId: string, uid: string) =>
    request<AdminService>(`${desk(siteId)}/services/${uid}/unpublish`, { method: "POST" }),
  createRequestType: (siteId: string, serviceUid: string, input: RequestTypeInput) =>
    request<AdminService>(`${desk(siteId)}/services/${serviceUid}/request-types`, { method: "POST", body: json(input) }),
  updateRequestType: (siteId: string, uid: string, input: RequestTypeInput) =>
    request<AdminService>(`${desk(siteId)}/request-types/${uid}`, { method: "PUT", body: json(input) }),
  myAuthorizations: () => request<AdminService[]>("/v1/admin/sites/service-desk/authorizations"),
};

/** Prevent a partial import from becoming a full import on an older backend. */
export async function requireJiraTypeFilter(): Promise<void> {
  try {
    const result = await request<{ jira_object_type_names?: boolean }>("/v1/imports/capabilities");
    if (!result.jira_object_type_names) throw new Error("unsupported");
  } catch {
    throw new Error("The connected backend does not confirm Jira object-type filtering. Update the local backend before saving this filtered import.");
  }
}
