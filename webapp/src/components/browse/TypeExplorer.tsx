import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { iconsApi, schemasApi } from "../../api/client";
import type { AppSchema } from "../../api/types";
import { useCurrentWorkspaceId } from "../../api/useCurrentWorkspaceId";
import { useWorkspaceNames } from "../../api/useWorkspaceNames";
import { AuthenticatedImage } from "../AuthenticatedImage";
import { buildTree, filterTree, type TreeNode } from "../SchemaTree";

type AppliesTo = "objects" | "tickets" | "documents";

/** Records of a type and of every type below it, for each node of the trees given: computed once, bottom up. */
function subtreeCounts(roots: TreeNode[], direct: Map<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  const walk = (n: TreeNode): number => {
    const total = (direct.get(n.schema.uid) ?? 0) + n.children.reduce((s, c) => s + walk(c), 0);
    out.set(n.schema.uid, total);
    return total;
  };
  roots.forEach(walk);
  return out;
}

/** Where a type comes from, in words: its package and the version its workspace has, an import, or where it
 *  was made. Where it is stored (this workspace, or the shared catalogue) is not the point. */
export function originText(s: AppSchema, ws: string | null, nameOf: (id: string) => string = (x) => x): string {
  const o = s.origin;
  if (o?.kind === "package") return `${o.package_name} ${o.version} (package ${o.package})`;
  if (o?.kind === "import") return `imported from ${o.source === "jira" ? "Jira" : o.source}`;
  return ws === null || s.workspace_id === ws ? "made in this workspace" : `made in ${nameOf(s.workspace_id)}, shared`;
}

/** A small mark for a type that is not from a package: imported, or made in another workspace. */
function marker(s: AppSchema, ws: string | null): string | null {
  if (s.origin?.kind === "import") return s.origin.source === "jira" ? "Jira" : s.origin.source;
  if (s.origin?.kind !== "package" && ws !== null && s.workspace_id !== ws) return "shared";
  return null;
}

/** One tree of every type the workspace can use, wherever each is stored. A type of the same name stored in two
 *  places (a workspace's own copy of a package type, and the shared catalogue's) is one node: the workspace's
 *  own; the other is folded into it (`alias`: its uid -> the node's), its records counted and selected with it. */
export function unifiedTypes(list: AppSchema[], ws: string | null): { types: AppSchema[]; alias: Map<string, string> } {
  const sorted = [...list].sort((a, b) => Number(b.workspace_id === ws) - Number(a.workspace_id === ws));
  const byName = new Map<string, string>();
  const alias = new Map<string, string>();
  const kept: AppSchema[] = [];
  for (const s of sorted) {
    const k = `${s.applies_to ?? "objects"}|${s.name}`;
    const first = byName.get(k);
    if (first) alias.set(s.uid, first);
    else { byName.set(k, s.uid); kept.push(s); }
  }
  const types = kept.map((s) => (s.parent_schema_uid && alias.has(s.parent_schema_uid)
    ? { ...s, parent_schema_uid: alias.get(s.parent_schema_uid)! } : s));
  return { types, alias };
}

interface Row {
  node: TreeNode;
  level: number;
  parent: string | null;
}

/** The nodes a person can see: a node's children only while it is open (or a search shows them). */
function visibleRows(roots: TreeNode[], open: Set<string>, all: boolean): Row[] {
  const rows: Row[] = [];
  const walk = (n: TreeNode, level: number, parent: string | null) => {
    rows.push({ node: n, level, parent });
    if (n.children.length && (all || open.has(n.schema.uid))) n.children.forEach((c) => walk(c, level + 1, n.schema.uid));
  };
  roots.forEach((r) => walk(r, 1, null));
  return rows;
}

/** One hierarchy as an accessible tree (WAI-ARIA tree view): arrow keys move, Right and Left open and close,
 * Enter or Space selects, Home and End jump. Only open branches are rendered. */
function TypeTree({ roots, label, counts, selected, onSelect, searching, ws, nameOf }: {
  roots: TreeNode[];
  label: string;
  counts: Map<string, number>;
  selected: string | null;
  onSelect: (uid: string) => void;
  searching: boolean;
  ws: string | null;
  nameOf: (id: string) => string;
}) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(roots.map((r) => r.schema.uid)));
  const rows = useMemo(() => visibleRows(roots, open, searching), [roots, open, searching]);
  const [focus, setFocus] = useState<string | null>(null);
  const refs = useRef(new Map<string, HTMLLIElement>());
  const current = rows.some((r) => r.node.schema.uid === focus) ? focus
    : rows.some((r) => r.node.schema.uid === selected) ? selected : rows[0]?.node.schema.uid ?? null;

  // A selection made elsewhere (a link, the URL) opens the branches above it.
  useEffect(() => {
    if (!selected) return;
    const parents = new Map<string, string | null>();
    const walk = (n: TreeNode, p: string | null) => { parents.set(n.schema.uid, p); n.children.forEach((c) => walk(c, n.schema.uid)); };
    roots.forEach((r) => walk(r, null));
    let p = parents.get(selected) ?? null;
    const add: string[] = [];
    while (p) { add.push(p); p = parents.get(p) ?? null; }
    if (add.some((a) => !open.has(a))) setOpen((o) => new Set([...o, ...add]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, roots]);

  const move = (uid: string | null) => {
    if (!uid) return;
    setFocus(uid);
    refs.current.get(uid)?.focus();
  };
  const toggle = (uid: string, to?: boolean) =>
    setOpen((o) => {
      const next = new Set(o);
      if (to ?? !next.has(uid)) next.add(uid); else next.delete(uid);
      return next;
    });

  const onKey = (e: React.KeyboardEvent, row: Row, index: number) => {
    const uid = row.node.schema.uid;
    const hasKids = row.node.children.length > 0;
    const isOpen = searching || open.has(uid);
    switch (e.key) {
      case "ArrowDown": move(rows[index + 1]?.node.schema.uid ?? null); break;
      case "ArrowUp": move(rows[index - 1]?.node.schema.uid ?? null); break;
      case "Home": move(rows[0]?.node.schema.uid ?? null); break;
      case "End": move(rows[rows.length - 1]?.node.schema.uid ?? null); break;
      case "ArrowRight":
        if (hasKids && !isOpen) toggle(uid, true);
        else if (hasKids) move(rows[index + 1]?.node.schema.uid ?? null);
        break;
      case "ArrowLeft":
        if (hasKids && isOpen && !searching) toggle(uid, false);
        else move(row.parent);
        break;
      case "Enter":
      case " ":
        onSelect(uid);
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  // Rendered flat with aria-level: the same tree to assistive technology, one list to the browser.
  return (
    <ul role="tree" aria-label={label} className="space-y-px">
      {rows.map((row, i) => {
        const uid = row.node.schema.uid;
        const hasKids = row.node.children.length > 0;
        const isOpen = searching || open.has(uid);
        const count = counts.get(uid) ?? 0;
        const isSelected = uid === selected;
        return (
          <li
            key={uid}
            ref={(el) => { if (el) refs.current.set(uid, el); else refs.current.delete(uid); }}
            role="treeitem"
            aria-level={row.level}
            aria-selected={isSelected}
            aria-expanded={hasKids ? isOpen : undefined}
            tabIndex={uid === current ? 0 : -1}
            onKeyDown={(e) => onKey(e, row, i)}
            onFocus={() => setFocus(uid)}
            onClick={() => onSelect(uid)}
            title={`${row.node.schema.name} · ${originText(row.node.schema, ws, nameOf)}`}
            className={`flex cursor-pointer items-center gap-1 rounded py-1 pr-1.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              isSelected ? "bg-slate-900 font-medium text-white" : "text-slate-700 hover:bg-slate-100"
            }`}
            style={{ paddingLeft: `${(row.level - 1) * 12 + 4}px` }}
          >
            <span
              aria-hidden
              className={`w-3 shrink-0 text-center ${isSelected ? "text-slate-300" : "text-slate-400"}`}
              onClick={(e) => { if (hasKids) { e.stopPropagation(); toggle(uid); } }}
            >
              {hasKids ? (isOpen ? "▾" : "▸") : ""}
            </span>
            {row.node.schema.icon_uid ? (
              <AuthenticatedImage uid={row.node.schema.icon_uid} alt="" fetchBlobUrl={iconsApi.fetchBlobUrl}
                                  className="h-3.5 w-3.5 shrink-0 rounded-sm object-contain" />
            ) : (
              <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-sm bg-slate-200" />
            )}
            <span className="min-w-0 flex-1 truncate">{row.node.schema.name}</span>
            {marker(row.node.schema, ws) && (
              <span className={`shrink-0 text-[10px] ${isSelected ? "text-slate-300" : "text-slate-400"}`}>
                {marker(row.node.schema, ws)}
              </span>
            )}
            {count > 0 && (
              <span className={`shrink-0 tabular-nums ${isSelected ? "text-slate-300" : "text-slate-400"}`}
                    aria-label={`${count} records`}>{count}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const WORDS: Record<AppliesTo, { title: string; all: string; newType: string; search: string }> = {
  objects: { title: "Object types", all: "All objects", newType: "/schemas/new", search: "Filter types" },
  tickets: { title: "Ticket types", all: "All tickets", newType: "/schemas/new?applies_to=tickets", search: "Filter types" },
  documents: { title: "Document types", all: "All documents", newType: "/schemas/new?applies_to=documents", search: "Filter types" },
};

/** The type filter of a browse page: every type the workspace can use as one tree — its own and those of the
 * shared catalogue together — with how many records each holds (its own and below), where each comes from (a
 * package and its version, an import), a search, and links to manage the catalogue. */
export function TypeExplorer({ appliesTo, counts, total, selected, onSelect, title, allLabel }: {
  appliesTo: AppliesTo;
  /** Records of each type itself (not counting the types below it). */
  counts: Map<string, number>;
  total: number;
  selected: string | null;
  onSelect: (uid: string | null) => void;
  title?: string;
  allLabel?: string;
}) {
  const words = WORDS[appliesTo];
  const searchId = useId();
  const [query, setQuery] = useState("");
  const ws = useCurrentWorkspaceId();
  const nameOf = useWorkspaceNames();
  const schemas = useQuery({ queryKey: ["schemas"], queryFn: schemasApi.list, staleTime: 60_000 });

  const { roots, alias } = useMemo(() => {
    const list = (schemas.data ?? []).filter((s) => (s.applies_to ?? "objects") === appliesTo);
    const { types, alias } = unifiedTypes(list, ws);
    return { roots: buildTree(types), alias };
  }, [schemas.data, appliesTo, ws]);
  const merged = useMemo(() => {
    const m = new Map(counts);
    for (const [from, to] of alias) m.set(to, (m.get(to) ?? 0) + (counts.get(from) ?? 0));
    return m;
  }, [counts, alias]);
  const allCounts = useMemo(() => subtreeCounts(roots, merged), [roots, merged]);
  const searching = query.trim().length > 0;
  // The types with records here (or the one chosen), unless asked for every type: thirty ticket types listed for
  // one ticket buried the one that mattered. A workspace with no records yet sees them all, to know what exists.
  const [everyType, setEveryType] = useState(false);
  const inUse = useMemo(() => {
    const keep = (nodes: TreeNode[]): TreeNode[] => nodes.flatMap((n) => {
      const children = keep(n.children);
      return (allCounts.get(n.schema.uid) ?? 0) > 0 || n.schema.uid === selected || children.length > 0
        ? [{ ...n, children }] : [];
    });
    return keep(roots);
  }, [roots, allCounts, selected]);
  const pruning = !everyType && !searching && total > 0;
  const countTypes = (nodes: TreeNode[]): number => nodes.reduce((n, x) => n + 1 + countTypes(x.children), 0);
  const visible = useMemo(() => (pruning ? inUse : filterTree(roots, query.trim())), [pruning, inUse, roots, query]);
  const selectedSchema = (schemas.data ?? []).find((s) => s.uid === selected);
  const selectedName = selectedSchema?.name;
  const pick = (uid: string) => onSelect(uid === selected ? null : uid);

  return (
    <section aria-label={title ?? words.title} className="flex min-h-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{title ?? words.title}</h2>
        <span className="flex items-center gap-2 text-xs">
          <Link to="/catalogue/types" className="text-slate-500 hover:text-slate-900 hover:underline">Catalogue</Link>
          {/* With a type chosen, the new type goes under it (and shows what it inherits from it). */}
          <Link to={selected ? `${words.newType}${words.newType.includes("?") ? "&" : "?"}parent=${encodeURIComponent(selected)}` : words.newType}
                className="rounded px-1 font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                aria-label={`New ${words.title.toLowerCase().replace(/s$/, "")}`}
                title={selectedName ? `New type under ${selectedName}` : "New type"}>+</Link>
        </span>
      </div>
      <label htmlFor={searchId} className="sr-only">{words.search}</label>
      <input id={searchId} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`${words.search}…`}
             className="w-full rounded border border-slate-200 px-2 py-1 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500" />
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => onSelect(null)} aria-pressed={!selected}
                className={`flex flex-1 items-center rounded px-2 py-1 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                  !selected ? "bg-slate-900 font-medium text-white" : "text-slate-700 hover:bg-slate-100"}`}>
          <span className="flex-1">{allLabel ?? words.all}</span>
          <span className={`tabular-nums ${!selected ? "text-slate-300" : "text-slate-400"}`}>{total}</span>
        </button>
        {selected && (
          <button type="button" onClick={() => onSelect(null)} className="shrink-0 rounded px-1.5 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  aria-label={`Clear the type filter${selectedName ? ` (${selectedName})` : ""}`}>Clear</button>
        )}
      </div>
      {selected && selectedName && (
        <Link to={`/schemas/${encodeURIComponent(selected)}`} className="truncate px-2 text-xs text-sky-700 hover:underline"
              title={`Fields, icon and permissions of ${selectedName}`}>
          {selectedName}: type settings ›
          <span className="block truncate text-[11px] text-slate-400">{originText(selectedSchema!, ws, nameOf)}</span>
        </Link>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {schemas.isLoading && <p className="px-2 py-1 text-xs text-slate-400">Loading types…</p>}
        {visible.length > 0 && (
          <TypeTree key={searching ? "s" : "t"} roots={visible} label={title ?? words.title} counts={allCounts}
                    selected={selected} onSelect={pick} searching={searching} ws={ws} nameOf={nameOf} />
        )}
        {searching && visible.length === 0 && (
          <p className="px-2 py-1 text-xs text-slate-400">No type matches “{query.trim()}”.</p>
        )}
        {!searching && total > 0 && countTypes(roots) > countTypes(inUse) && (
          <button type="button" onClick={() => setEveryType((v) => !v)} data-testid="every-type"
                  className="mt-1 px-2 text-xs text-sky-700 hover:underline">
            {everyType ? "Only the types in use" : `Show every type (${countTypes(roots)})`}
          </button>
        )}
      </div>
    </section>
  );
}

/** The type chosen and every type below it, to filter records by a branch of the tree. */
export function typeFamily(schemas: AppSchema[] | undefined, uid: string | null): Set<string> | null {
  if (!uid) return null;
  const children = new Map<string, string[]>();
  for (const s of schemas ?? []) {
    if (s.parent_schema_uid) children.set(s.parent_schema_uid, [...(children.get(s.parent_schema_uid) ?? []), s.uid]);
  }
  // A type of the same name stored elsewhere (the shared catalogue's copy of a package type) is the same type.
  const sameName = new Map<string, string[]>();
  for (const s of schemas ?? []) {
    const k = `${s.applies_to ?? "objects"}|${s.name}`;
    sameName.set(k, [...(sameName.get(k) ?? []), s.uid]);
  }
  const byUid = new Map((schemas ?? []).map((s) => [s.uid, s]));
  const out = new Set<string>();
  const walk = (u: string) => {
    if (out.has(u)) return;
    out.add(u);
    (children.get(u) ?? []).forEach(walk);
    const s = byUid.get(u);
    if (s) (sameName.get(`${s.applies_to ?? "objects"}|${s.name}`) ?? []).forEach(walk);
  };
  walk(uid);
  return out;
}

/** How many records of each type, from the records a list already holds. */
export function countBy<T>(rows: T[] | undefined, typeOf: (row: T) => string | null | undefined): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows ?? []) {
    const t = typeOf(r);
    if (t) m.set(t, (m.get(t) ?? 0) + 1);
  }
  return m;
}
