import { AppSchema, SchemaAttribute } from "../../api/types";

interface Inherited { attr: SchemaAttribute; from: string }

/** The parent and its ancestors, nearest first. */
function lineage(parentUid: string | null | undefined, schemas: AppSchema[]): AppSchema[] {
  const byUid = new Map(schemas.map((s) => [s.uid, s]));
  const out: AppSchema[] = [];
  const seen = new Set<string>();
  let cur = parentUid ? byUid.get(parentUid) : undefined;
  while (cur && !seen.has(cur.uid)) {
    out.push(cur);
    seen.add(cur.uid);
    cur = cur.parent_schema_uid ? byUid.get(cur.parent_schema_uid) : undefined;
  }
  return out;
}

/** What a new type under `parentUid` inherits: each attribute once, from the nearest type that defines it (as the
 *  backend's `effective_attributes`), leaving out those its packages do not ask of that type. */
function inheritedOf(parentUid: string | null | undefined, schemas: AppSchema[]): Inherited[] {
  const seen = new Set<string>();
  const out: Inherited[] = [];
  for (const s of lineage(parentUid, schemas)) {
    for (const a of s.attributes) {
      const key = (a.key ?? a.name ?? "").toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (!a.hidden) out.push({ attr: a, from: s.name });
    }
  }
  return out;
}

/** The inherited attributes by their name (lower case), to say when a new one redefines one of them. */
export function inheritedKeys(parentUid: string | null | undefined, schemas: AppSchema[]) {
  const m = new Map<string, { name: string; type: string; from: string }>();
  for (const { attr, from } of inheritedOf(parentUid, schemas)) {
    const v = { name: attr.name, type: attr.type, from };
    m.set(attr.name.toLowerCase(), v);
    if (attr.key) m.set(attr.key.toLowerCase(), v);
  }
  return m;
}

/** Under "Parent type": every attribute the new type gets from it, grouped by the type that defines it (the
 *  nearest first) — what a record of the new type will be asked, before anything is added below. */
export function InheritedAttributes({ parentUid, schemas }: { parentUid: string | null | undefined; schemas: AppSchema[] }) {
  const items = inheritedOf(parentUid, schemas);
  if (!parentUid) return null;
  const chain = lineage(parentUid, schemas);
  if (!chain.length) return null;
  const groups = chain.map((s) => ({ name: s.name, attrs: items.filter((i) => i.from === s.name).map((i) => i.attr) }))
    .filter((g) => g.attrs.length);
  return (
    <section aria-label="Inherited attributes" className="mt-3 rounded border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-semibold uppercase text-slate-500">
        Inherited from {chain[0].name} ({items.length})
      </p>
      {items.length === 0 ? (
        <p className="mt-1 text-xs text-slate-500">{chain[0].name} and the types above it add no attribute.</p>
      ) : (
        <div className="mt-2 space-y-2">
          {groups.map((g) => (
            <div key={g.name}>
              <p className="text-xs text-slate-600">from <span className="font-medium">{g.name}</span></p>
              <ul className="mt-0.5 flex flex-wrap gap-1">
                {g.attrs.map((a) => (
                  <li key={a.key ?? a.name} title={a.description ?? undefined}
                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-700">
                    {a.name} <span className="text-slate-400">· {a.type}{a.unit ? ` · ${a.unit}` : ""}</span>
                    {a.required && <span className="ml-1 text-amber-700">required</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
