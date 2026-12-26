// Splits a post's HTML in two so the mid-article image can sit in the middle.
//
// A `<!-- mid-image -->` comment in the content picks the exact spot. Without
// one, the split goes at the top-level block boundary nearest the halfway
// point of the text, never straight after a heading (that would separate a
// heading from its paragraph) and never inside a list, quote or other block.

const MARKER = /<!--\s*mid-image\s*-->/i;
const CONTAINERS = new Set(["ul", "ol", "blockquote", "div", "table", "figure", "pre", "section"]);
const BLOCKS = new Set(["p", "h2", "h3", "h4", "h5", "h6", ...CONTAINERS]);
const HEADINGS = new Set(["h2", "h3", "h4", "h5", "h6"]);

const textLength = (html: string) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().length;

export function splitForMidImage(html: string): [string, string] | null {
  const marked = html.split(MARKER);
  if (marked.length > 1) {
    const before = marked[0];
    const after = marked.slice(1).join("");
    return before.trim() && after.trim() ? [before, after] : null;
  }

  const total = textLength(html);
  if (!total) return null;

  let depth = 0;
  let best: { at: number; diff: number } | null = null;
  const tag = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g;

  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    const closing = m[1] === "/";
    const name = m[2].toLowerCase();
    if (CONTAINERS.has(name)) depth += closing ? -1 : 1;
    if (!closing || depth !== 0 || !BLOCKS.has(name) || HEADINGS.has(name)) continue;

    const at = m.index + m[0].length;
    if (!html.slice(at).replace(/<[^>]*>/g, "").trim()) continue; // nothing after this point
    const diff = Math.abs(textLength(html.slice(0, at)) - total / 2);
    if (!best || diff < best.diff) best = { at, diff };
  }

  return best ? [html.slice(0, best.at), html.slice(best.at)] : null;
}
