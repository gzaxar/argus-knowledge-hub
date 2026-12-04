import { useEffect, useState } from "react";
import type { SchemaAttribute } from "../api/types";
import { AttributeInput } from "./AttributeInput";

const GROUP_NAMES: Record<string, string> = {
  PBS: "Product breakdown (PBS)",
  recorded: "As recorded — on the label, or by the import",
  Hardware: "Hardware — as its source states it",
};

export const empty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
const keyOf = (a: SchemaAttribute) => a.key ?? a.name;

type Block = { group: null; attrs: SchemaAttribute[] } | { group: string; attrs: SchemaAttribute[] };

/** The order a form shows fields in: the Product model first — it says what the unit is and fills much of the
 *  rest — with what was recorded about the model (manufacturer, model as written) right after it; then the others
 *  as the type defines them. */
export function orderedFields(attrs: SchemaAttribute[]): SchemaAttribute[] {
  const model = attrs.find((a) => keyOf(a) === "product_model");
  if (!model) return attrs;
  const recorded = attrs.filter((a) => a.group === "recorded");
  const rest = attrs.filter((a) => a.group !== "recorded" && a !== model);
  return [model, ...recorded, ...rest];
}

/** Consecutive fields of one group as one block; the rest one by one. */
export function blocks(attrs: SchemaAttribute[]): Block[] {
  const out: Block[] = [];
  for (const a of attrs) {
    const last = out[out.length - 1];
    if (a.group && last && last.group === a.group) last.attrs.push(a);
    else if (a.group) out.push({ group: a.group, attrs: [a] });
    else if (last && last.group === null) last.attrs.push(a);
    else out.push({ group: null, attrs: [a] });
  }
  return out;
}

/** A group of fields, folded while empty: it opens by itself when one of them gets a value (or is required),
 *  and closes only when the person closes it — never under their cursor, when they empty the field they are
 *  correcting. */
function Group({ open, summary, children }: { open: boolean; summary: React.ReactNode; children: React.ReactNode }) {
  const [shown, setShown] = useState(open);
  useEffect(() => { if (open) setShown(true); }, [open]);
  return (
    <details open={shown} onToggle={(e) => setShown((e.currentTarget as HTMLDetailsElement).open)}
             className="rounded border border-slate-100 bg-slate-50/60 p-2">
      <summary className="cursor-pointer text-xs font-medium text-slate-600">{summary}</summary>
      <div className="mt-2 space-y-3">{children}</div>
    </details>
  );
}

function Field({ attr, value, onChange }: { attr: SchemaAttribute; value: unknown; onChange: (v: unknown) => void }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-500">
        {attr.name}
        {attr.unit && !attr.name.includes(attr.unit) && <span className="font-normal text-slate-400"> ({attr.unit})</span>}
        {attr.required && <span className="text-red-500"> *</span>}
      </label>
      {attr.description && <p className="text-[11px] text-slate-400">{attr.description}</p>}
      <div className="mt-1">
        <AttributeInput attribute={attr} value={value} onChange={onChange} />
      </div>
    </div>
  );
}

/** A record's fields, as a form shows them: grouped fields (the PBS naming, what was recorded beside the
 *  catalogue's model) folded together while empty — open when one has a value, or is required. */
export function AttributeFields({ attrs, values, onChange }: {
  attrs: SchemaAttribute[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
}) {
  const hasModel = !empty(values.product_model);
  return (
    <div className="space-y-3">
      {/* A field only a source fills (a GLPI link, a source revision) is shown once it has a value: empty, it is a
          greyed box nobody can type in. */}
      {/* Nor is a field the packages do not ask of this type (no PBS on a switch), unless it already has a value. */}
      {/* A GLPI record's inventory link is its GLPI page: shown once. */}
      {blocks(orderedFields(attrs.filter((a) => ((!a.readOnly && !a.hidden) || !empty(values[keyOf(a)]))
                                         && !(keyOf(a) === "glpi_url" && values.glpi_url === values.inventory_url)))).map((b, i) => {
        const fields = b.attrs.map((a) => (
          <Field key={keyOf(a)} attr={a} value={values[keyOf(a)]} onChange={(v) => onChange(keyOf(a), v)} />
        ));
        if (b.group === null) return <div key={i} className="space-y-3">{fields}</div>;
        const filled = b.attrs.filter((a) => !empty(values[keyOf(a)])).length;
        const open = b.attrs.some((a) => a.required) || (filled > 0 && !(b.group === "recorded" && hasModel));
        return (
          <Group key={`${b.group}-${i}`} open={open}
                 summary={<>
                   {GROUP_NAMES[b.group] ?? b.group}
                   <span className="ml-1 font-normal text-slate-400">
                     {filled > 0 ? `${filled} of ${b.attrs.length} filled` : `${b.attrs.length} fields, empty`}
                   </span>
                 </>}>
            {fields}
          </Group>
        );
      })}
    </div>
  );
}
