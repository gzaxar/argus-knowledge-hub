/** Presentation helpers: never add line-number prefixes to executable text. */
export type CodeTextNode = {
  type?: string;
  tagName?: string;
  value?: string;
  children?: readonly CodeTextNode[];
};

export function codeBlockText(node: CodeTextNode | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.value ?? "";
  if (node.tagName === "br") return "\n";
  return (node.children ?? []).map(codeBlockText).join("");
}

/** A terminal newline closes the last source line; additional blanks count. */
export function codeLineCount(source: string): number {
  if (!source) return 1;
  const lines = source.split(/\r\n|\n|\r/).length;
  return Math.max(1, lines - (/[\r\n]$/.test(source) ? 1 : 0));
}

export function codeLineNumbers(source: string): string {
  return Array.from({ length: codeLineCount(source) }, (_, index) => String(index + 1)).join("\n");
}

type CodeTreeNode = CodeTextNode & {
  properties?: { className?: unknown };
  children?: CodeTreeNode[];
};

/** Mark block code even when a fence has no language. Inline code stays inline. */
export function markBlockCode() {
  return (tree: CodeTreeNode): void => {
    function visit(node: CodeTreeNode): void {
      if (node.tagName === "pre") {
        for (const child of node.children ?? []) {
          if (child.tagName !== "code") continue;
          const value = child.properties?.className;
          const classes = Array.isArray(value) ? value.filter((v): v is string => typeof v === "string")
            : typeof value === "string" ? value.split(/\s+/) : [];
          child.properties = { ...child.properties, className: [...new Set([...classes, "argus-block-code"])] };
        }
      }
      for (const child of node.children ?? []) visit(child);
    }
    visit(tree);
  };
}
