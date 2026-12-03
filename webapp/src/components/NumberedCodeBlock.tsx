import type { ReactNode } from "react";
import { codeLineNumbers } from "../lib/codeBlockLines";

/** The gutter is outside <pre>: selecting/copying code preserves its exact text. */
export function NumberedCodeBlock({ source, children }: { source: string; children: ReactNode }) {
  return (
    <div className="argus-code-block my-3 flex min-w-0 max-w-full overflow-hidden rounded bg-slate-900">
      <div className="argus-code-line-numbers shrink-0 border-r border-slate-700 bg-slate-800 font-mono text-slate-400"
        aria-hidden="true"
        style={{ userSelect: "none", pointerEvents: "none", whiteSpace: "pre", textAlign: "right",
          padding: "12px 10px", fontSize: "12px", lineHeight: "20px" }}>
        {codeLineNumbers(source)}
      </div>
      <pre className="min-w-0 max-w-full flex-1 overflow-x-auto p-3 font-mono text-slate-100 [&_code]:rounded-none [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-xs [&_code]:text-slate-100"
        style={{ margin: 0, minWidth: 0, maxWidth: "100%", fontSize: "12px", lineHeight: "20px",
          overflowWrap: "normal", wordBreak: "normal", whiteSpace: "pre" }}>
        {children}
      </pre>
    </div>
  );
}
