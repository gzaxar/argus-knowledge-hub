/** Safe presentation tokens emitted by the Confluence importer; no source CSS. */
export type ConfluencePageStyle = {
  display?: "grid"; gridTemplateColumns?: string; gap?: string; alignItems?: "start";
  minWidth?: number; maxWidth?: string; width?: string;
  marginLeft?: string | number; marginRight?: string | number;
};

const columns: Record<string, string> = {
  two_equal: "minmax(0, 1fr) minmax(0, 1fr)",
  three_equal: "repeat(3, minmax(0, 1fr))",
  two_left_sidebar: "minmax(0, 1fr) minmax(0, 2fr)",
  two_right_sidebar: "minmax(0, 2fr) minmax(0, 1fr)",
  three_with_sidebars: "minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr)",
};

export function confluencePageLayoutStyle(className?: string): ConfluencePageStyle | undefined {
  const tokens = (className ?? "").split(/\s+/);
  if (tokens.includes("argus-confluence-layout-cell")) return { minWidth: 0, maxWidth: "100%" };
  if (tokens.includes("argus-confluence-layout")) {
    const kind = tokens.map(token => token.replace(/^argus-confluence-layout-/, ""))
      .find(token => Object.prototype.hasOwnProperty.call(columns, token));
    if (kind) return {
      display: "grid", gridTemplateColumns: columns[kind], gap: "1rem",
      alignItems: "start", minWidth: 0, maxWidth: "100%",
    };
  }
  if (tokens.includes("argus-confluence-image")) {
    const style: ConfluencePageStyle = { width: "fit-content", maxWidth: "100%", minWidth: 0 };
    for (const token of tokens) {
      const match = /^argus-rich-w-([0-9]{1,4})px$/.exec(token);
      if (match && Number(match[1]) >= 1 && Number(match[1]) <= 4096) style.width = `${Number(match[1])}px`;
    }
    if (tokens.includes("argus-rich-align-center")) {
      style.marginLeft = "auto"; style.marginRight = "auto";
    } else if (tokens.includes("argus-rich-align-right")) {
      style.marginLeft = "auto"; style.marginRight = 0;
    } else if (tokens.includes("argus-rich-align-left")) {
      style.marginLeft = 0; style.marginRight = "auto";
    }
    return style;
  }
  return undefined;
}
