import { Children, isValidElement, type ReactNode } from "react";
import { isPdfFile } from "../lib/pdfFile";

/** A decorative file icon: the visible filename remains the accessible link name. */
export function PdfFileIcon({ className = "mr-1 inline-block h-5 w-4 shrink-0 align-text-bottom" }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 28" className={`argus-pdf-icon ${className}`}>
      <path fill="#d92d20" d="M3 0h12l6 6v20a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2Z" />
      <path fill="#fda29b" d="M15 0v6h6Z" />
      <text x="11" y="20" fill="white" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="8">PDF</text>
    </svg>
  );
}

/** React Markdown link labels may contain emphasis, code or other inline elements. */
export function pdfLinkText(children: ReactNode): string {
  return Children.toArray(children).map((child) => {
    if (typeof child === "string" || typeof child === "number") return String(child);
    if (isValidElement<{ children?: ReactNode }>(child)) return pdfLinkText(child.props.children);
    return "";
  }).join("");
}

/** Shared filename treatment for Markdown links and attachment lists. No network lookups. */
export function PdfFileName({ filename, mimeType, href, children }: {
  filename: string;
  mimeType?: string | null;
  href?: string;
  children?: ReactNode;
}) {
  const content = children ?? filename;
  if (!isPdfFile({ filename, mimeType, href })) return <>{content}</>;
  return <span className="argus-pdf-file rounded bg-slate-100 px-1 py-0.5 text-slate-800"><PdfFileIcon />{content}</span>;
}
