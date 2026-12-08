import { NumberedCodeBlock } from "./NumberedCodeBlock";
import { codeBlockText, markBlockCode } from "../lib/codeBlockLines";
import { PdfFileName, pdfLinkText } from "./PdfFileName";
import { isPdfFile } from "../lib/pdfFile";
import { headingAnchors } from "../lib/markdownHeadingAnchors";
import { confluencePanelStyle } from "../lib/confluencePanelPresentation";
import { confluencePageLayoutStyle } from "../lib/confluencePageLayout";
import "../lib/confluencePageLayout.css";
import "../lib/confluenceTasksExpand.css";
import { confluenceRichStyle, fitConfluenceRichTables, richCellSpan, richTableClass } from "../lib/confluenceRichTables";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import { useState } from "react";
import { AuthenticatedImage } from "./AuthenticatedImage";
import { intakeApi } from "../api/client";
import { ImageLightbox } from "./ImageLightbox";

/** An attachment URL written by the importer or the editor. The file is
 * behind the API's Bearer auth, so a plain <img src> can't fetch it. */
const richCellWrapping = { overflowWrap: "normal", wordBreak: "normal", hyphens: "none" } as const;

const ATTACHMENT_URL = /^\/v1\/attachments\/([A-Za-z0-9-]+)$/;
/** A picture of a file being reworked, shown in its draft until the draft is saved (it then becomes a file). */
const SOURCE_IMAGE_URL = /^\/v1\/intake\/source-images\/([0-9a-f]{32})$/;

// Imported content (a Jira custom field, a Confluence macro that slipped through) is sometimes raw HTML
// rather than Markdown, e.g. `<div class="created-with-ak-editor">…</div>`. rehype-raw parses that HTML
// into the tree alongside the Markdown; rehype-sanitize then strips anything unsafe to render (scripts,
// inline event handlers, iframes), on top of what Markdown itself produces.
const sanitizeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "colgroup", "col", "mark", "tfoot", "u", "s", "details", "summary"],
  attributes: {
    ...defaultSchema.attributes,
    "*": [...(defaultSchema.attributes?.["*"] ?? []), "className"],
    td: [...(defaultSchema.attributes?.td ?? []), "colSpan", "rowSpan"],
    th: [...(defaultSchema.attributes?.th ?? []), "colSpan", "rowSpan"],
    col: [...(defaultSchema.attributes?.col ?? []), "span"],
    colgroup: [...(defaultSchema.attributes?.colgroup ?? []), "span"],
  },
};

/** A document body, rendered.
 *
 * Imported pages are Markdown — tables of vacuum parameters, numbered
 * procedure steps, code blocks of commands, warnings that must stand out.
 * Showing that as raw text is showing the reader the syntax instead of the
 * document.
 */
export function MarkdownView({
  markdown,
  className = "",
  codeLink,
}: {
  markdown: string;
  className?: string;
  /** Where an inline code span links to, when it names a record (`SPARC-ELM-SBNQUA01`). */
  codeLink?: (text: string) => string | undefined;
}) {
  if (!markdown?.trim()) {
    return <p className={`text-sm text-slate-400 ${className}`}>—</p>;
  }

  return (
    // Allow long identifiers and URLs to wrap without changing their text.
    // Rich table cells override this with whole-word wrapping; pre blocks scroll.
    <div className={`markdown-body min-w-0 max-w-full text-sm leading-relaxed text-slate-700 ${className}`}
      style={{ minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere", wordBreak: "normal" }}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, sanitizeSchema], fitConfluenceRichTables, markBlockCode, headingAnchors]}
        components={{
          div: ({ className: panelClass, children, id }) => {
            const style = confluencePanelStyle(panelClass);
            const richStyle = confluenceRichStyle(panelClass);
            const pageStyle = confluencePageLayoutStyle(panelClass);
            return <div id={id} className={style ? `my-2 rounded px-3 py-1 ${panelClass ?? ""}` : panelClass} style={style || richStyle || pageStyle ? { ...richStyle, ...style, ...pageStyle } : undefined}>{children}</div>;
          },
          h1: ({ children, id }) => (
            <h1 id={id} className="mb-2 mt-5 border-b border-slate-200 pb-1 text-xl font-semibold text-slate-900 first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children, id }) => (
            <h2 id={id} className="mb-2 mt-5 text-lg font-semibold text-slate-900 first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children, id }) => (
            <h3 id={id} className="mb-1 mt-4 text-base font-semibold text-slate-800 first:mt-0">
              {children}
            </h3>
          ),
          h4: ({ children, id }) => (
            <h4 id={id} className="mb-1 mt-3 text-sm font-semibold text-slate-800">{children}</h4>
          ),
          p: ({ children, className: richClass }) => <p className={`my-2 ${richClass ?? ""}`} style={confluenceRichStyle(richClass)}>{children}</p>,
          span: ({ children, className: richClass, id }) => <span id={id} className={richClass} style={confluenceRichStyle(richClass)}>{children}</span>,
          mark: ({ children, className: richClass }) => <mark className={richClass} style={confluenceRichStyle(richClass)}>{children}</mark>,
          strong: ({ children, className: richClass }) => <strong className={richClass} style={confluenceRichStyle(richClass)}>{children}</strong>,
          b: ({ children, className: richClass }) => <b className={richClass} style={confluenceRichStyle(richClass)}>{children}</b>,
          em: ({ children, className: richClass }) => <em className={richClass} style={confluenceRichStyle(richClass)}>{children}</em>,
          i: ({ children, className: richClass }) => <i className={richClass} style={confluenceRichStyle(richClass)}>{children}</i>,
          u: ({ children, className: richClass }) => <u className={richClass} style={confluenceRichStyle(richClass)}>{children}</u>,
          s: ({ children, className: richClass }) => <s className={richClass} style={confluenceRichStyle(richClass)}>{children}</s>,
          del: ({ children, className: richClass }) => <del className={richClass} style={confluenceRichStyle(richClass)}>{children}</del>,
          a: ({ href, children }) => {
            const filename = pdfLinkText(children);
            const pdf = isPdfFile({ filename, href });
            const content = <PdfFileName filename={filename} href={href}>{children}</PdfFileName>;
            const linkClass = pdf
              ? "no-underline hover:underline"
              : "text-indigo-600 underline decoration-indigo-300 underline-offset-2 hover:decoration-indigo-600";
            // A page of ARGUS itself (a record an answer cites, a file) opens here, like any other link in the app;
            // a file's API address opens its page, which reads it signed in (issue #18).
            return href?.startsWith("#") ? (
              <a href={href} className="text-indigo-600 underline" onClick={(event) => {
                let fragment: string;
                try { fragment = decodeURIComponent(href.slice(1)); } catch { return; }
                const root = event.currentTarget.closest(".markdown-body");
                const targetId = fragment.startsWith("argus-heading-") ? fragment : `argus-heading-${fragment}`;
                const target = Array.from(root?.querySelectorAll<HTMLElement>("[id]") ?? []).find((el) => el.id === targetId);
                if (target) { event.preventDefault(); target.scrollIntoView({ behavior: "smooth", block: "start" }); }
              }}>{children}</a>
            ) : href && /^\/(assets|tickets|documents|attachments|v1\/attachments)\//.test(href) ? (
              <Link to={href.replace(/^\/v1\/attachments\//, "/attachments/")} className={linkClass}>
                {content}
              </Link>
            ) : (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className={linkClass}
            >
              {content}
            </a>
            );
          },
          ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-6">{children}</ul>,
          ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-6">{children}</ol>,
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          blockquote: ({ children }) => (
            // Confluence panels land here — a safety warning has to read as
            // one, not as another paragraph.
            <blockquote className="my-3 border-l-4 border-amber-300 bg-amber-50 py-1 pl-3 pr-2 text-slate-700">
              {children}
            </blockquote>
          ),
          code: ({ className: lang, children, ...props }) => {
            const inline = !String(lang ?? "").startsWith("language-") &&
              !String(lang ?? "").split(/\s+/).includes("argus-block-code");
            if (inline) {
              const target = codeLink?.(String(children ?? "").trim());
              if (target) {
                return (
                  <Link to={target} className="rounded bg-indigo-50 px-1 py-0.5 font-mono text-[0.85em] text-indigo-700 hover:underline">
                    {children}
                  </Link>
                );
              }
              return (
                <code
                  className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.85em] text-slate-800"
                  style={confluenceRichStyle(lang)}
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return (
              <code className="font-mono text-xs text-slate-100" {...props}>
                {children}
              </code>
            );
          },
          // Code text and line numbers remain separate; both use the same fixed line height.
          pre: ({ children, node }) => (
            <NumberedCodeBlock source={codeBlockText(node)}>{children}</NumberedCodeBlock>
          ),
          // Wide tables scroll inside their own box rather than pushing the
          // page sideways — a parameter table is usually the widest thing
          // on the page.
          table: ({ children, className: tableClass }) => {
            const rich = richTableClass(tableClass, "argus-confluence-rich-table");
            const nested = rich && richTableClass(tableClass, "argus-confluence-nested-table");
            const natural = rich && richTableClass(tableClass, "argus-confluence-natural-table");
            // Nested port grids need content-based minimum column widths. A fixed
            // layout ignores later-row labels such as "Available" and lets whole
            // words paint outside their cells. Percentage columns remain hints;
            // auto layout can redistribute space while respecting those words.
            const table = <table className={`${natural ? "w-auto" : "w-full"} border-collapse text-sm ${tableClass ?? ""}`} style={nested ? { ...confluenceRichStyle(tableClass), tableLayout: "auto" } : confluenceRichStyle(tableClass)}>{children}</table>;
            if (nested) return table;
            return <div className={`my-3 min-w-0 max-w-full overflow-x-auto rounded border border-slate-200 ${natural ? "mx-auto w-fit [&_p]:my-0" : ""}`}>{table}</div>;
          },
          thead: ({ children, className: richClass }) => <thead className={richTableClass(richClass, "argus-confluence-rich-node") ? richClass : "bg-slate-50"} style={confluenceRichStyle(richClass)}>{children}</thead>,
          tbody: ({ children, className: richClass }) => <tbody className={richClass} style={confluenceRichStyle(richClass)}>{children}</tbody>,
          tfoot: ({ children, className: richClass }) => <tfoot className={richClass} style={confluenceRichStyle(richClass)}>{children}</tfoot>,
          tr: ({ children, className: richClass }) => <tr className={richClass} style={confluenceRichStyle(richClass)}>{children}</tr>,
          colgroup: ({ children, className: richClass, span }) => <colgroup className={richClass} span={richCellSpan(span)} style={confluenceRichStyle(richClass)}>{children}</colgroup>,
          col: ({ className: richClass, span }) => <col className={richClass} span={richCellSpan(span)} style={confluenceRichStyle(richClass)} />,
          caption: ({ children, className: richClass }) => <caption className={richClass} style={confluenceRichStyle(richClass)}>{children}</caption>,
          th: ({ children, className: richClass, colSpan, rowSpan }) => (
            <th colSpan={richCellSpan(colSpan)} rowSpan={richCellSpan(rowSpan)} className={richTableClass(richClass, "argus-confluence-rich-node") ? `border border-slate-200 px-1.5 py-1.5 align-top text-sm font-semibold ${richClass ?? ""}` : "border-b border-slate-200 px-3 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"}
              style={richTableClass(richClass, "argus-confluence-rich-node") ? { textAlign: "inherit", ...confluenceRichStyle(richClass), ...richCellWrapping } : undefined}>
              {children}
            </th>
          ),
          td: ({ children, className: richClass, colSpan, rowSpan }) => (
            <td colSpan={richCellSpan(colSpan)} rowSpan={richCellSpan(rowSpan)} className={richTableClass(richClass, "argus-confluence-rich-node") ? `border border-slate-200 px-1.5 py-1.5 align-top ${richClass ?? ""}` : "border-b border-slate-100 px-3 py-1.5 align-top"}
              style={richTableClass(richClass, "argus-confluence-rich-node") ? { ...confluenceRichStyle(richClass), ...richCellWrapping } : undefined}>{children}</td>
          ),
          hr: () => <hr className="my-4 border-slate-200" />,
          img: ({ src, alt }) => {
            const match = typeof src === "string" ? src.match(ATTACHMENT_URL) : null;
            if (match) {
              return <InlineImage uid={match[1]} alt={alt ?? ""} />;
            }
            const source = typeof src === "string" ? src.match(SOURCE_IMAGE_URL) : null;
            if (source) {
              return (
                <AuthenticatedImage uid={source[1]} alt={alt ?? ""} fetchBlobUrl={intakeApi.sourceImageBlobUrl}
                                    className="my-3 max-h-[32rem] max-w-full rounded border border-slate-200" />
              );
            }
            return (
              <img
                src={src}
                alt={alt ?? ""}
                className="my-3 max-w-full rounded border border-slate-200"
              />
            );
          },
          input: ({ checked, type }) =>
            type === "checkbox" ? (
              <input type="checkbox" checked={!!checked} readOnly disabled aria-label={checked ? "Completed task" : "Incomplete task"} className="mr-1 align-middle" />
            ) : null,
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}

/** An image in the text, at most as wide as the text; a click shows it full size. */
function InlineImage({ uid, alt }: { uid: string; alt: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title="Show full size" className="my-3 block cursor-zoom-in">
        <AuthenticatedImage uid={uid} alt={alt} className="max-h-[32rem] max-w-full rounded border border-slate-200" />
      </button>
      {open && <ImageLightbox uid={uid} alt={alt} onClose={() => setOpen(false)} />}
    </>
  );
}
