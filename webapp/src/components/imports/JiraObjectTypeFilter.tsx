export function parseObjectTypes(value: string): string[] {
  return [...new Set(value.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean))];
}
export function JiraObjectTypeFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const types = parseObjectTypes(value);
  return <div className="mt-4">
    <label htmlFor="jira-object-types" className="block text-sm font-medium text-slate-700">Object types to import (optional)</label>
    <textarea id="jira-object-types" maxLength={4000} value={value} onChange={(e) => onChange(e.target.value)} rows={2}
      placeholder="Camera" className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm" />
    <p className="mt-1 text-xs text-slate-600">Exact Jira type names, separated by commas or new lines. For example: Camera, Chiller. Use #123 for a type ID if its name is ambiguous.</p>
    <p role="status" className={`mt-2 text-xs ${types.length ? "text-indigo-700" : "text-amber-800"}`}>
      {types.length ? `Import objects only from: ${types.join(", ")}. Referenced objects in other types are not fetched.`
        : "No filter: every object type in the selected schema will be imported."}
      {" "}Type definitions are retained to preserve the catalogue structure.
    </p>
  </div>;
}
