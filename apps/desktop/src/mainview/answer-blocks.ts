// Block splitting from Streamdown 2.8.1, Apache-2.0; see licenses/streamdown.txt.
import type { Token } from "marked";

type Detection = {
  input: string;
  found: boolean;
};
type BlockState = {
  input: string;
  blocks: string[];
  verifiedCount: number;
  verifiedLength: number;
};

import { Lexer } from "marked";

const footnoteDefinition = /\[\^[\w-]{1,200}\]:/;
const htmlTag = /<([A-Za-z][\w:-]*)[\s>/]/;
const referenceDefinition = /^ {0,3}\[[^\]]+\]:/m;
const isAppend = (e: Detection | null, t: string): e is Detection =>
  e !== null && t.length >= e.input.length && t.startsWith(e.input);
const footnoteTail = 205;
const footnoteReference = /\[\^[\w-]{1,200}\][^:]/;
const footnoteTailPattern = /\[\^[\w-]{1,200}\]$/;
let footnoteCache: Detection | null = null;
let definitionCache: Detection | null = null;
let wholeSourceCache: Detection | null = null;
const newSource = (e: Detection, t: string) =>
  t.slice(Math.max(0, e.input.length - footnoteTail));
const hasFootnotes = (e: string) => {
  let t = footnoteCache,
    n = isAppend(t, e)
      ? t.found || footnoteReference.test(newSource(t, e))
      : footnoteReference.test(e);
  footnoteCache = { input: e, found: n };
  return n || footnoteTailPattern.test(e.slice(-footnoteTail));
};
const hasDefinitions = (e: string) => {
  let t = definitionCache,
    n = isAppend(t, e)
      ? t.found || footnoteDefinition.test(newSource(t, e))
      : footnoteDefinition.test(e);
  definitionCache = { input: e, found: n };
  return n;
};
const needsWholeSource = (e: string) => {
  const t = wholeSourceCache;
  let n: boolean;
  if (!isAppend(t, e)) n = referenceDefinition.test(e);
  else if (t.found) n = true;
  else {
    let o = t.input.length,
      r = o >= 2 ? t.input.lastIndexOf("]", o - 2) : -1,
      s =
        r < 0
          ? 0
          : e.lastIndexOf(
              `
`,
              r,
            ) + 1;
    n = referenceDefinition.test(e.slice(s));
  }
  wholeSourceCache = { input: e, found: n };
  return n;
};
const voidElements = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);
const openTagCache: Map<string, RegExp> = new Map();
const closeTagCache: Map<string, RegExp> = new Map();
const openTagPattern = (e: string) => {
  let t = e.toLowerCase(),
    n = openTagCache.get(t);
  if (n) return n;
  let o = new RegExp(`<${t}(?=[\\s>/])[^>]*>`, "gi");
  return openTagCache.set(t, o), o;
};
const closeTagPattern = (e: string) => {
  let t = e.toLowerCase(),
    n = closeTagCache.get(t);
  if (n) return n;
  let o = new RegExp(`</${t}(?=[\\s>])[^>]*>`, "gi");
  return closeTagCache.set(t, o), o;
};
const openHtmlTags = (e: string, t: string) => {
  if (voidElements.has(t.toLowerCase())) return 0;
  let n = e.match(openTagPattern(t));
  if (!n) return 0;
  let o = 0;
  for (let r of n) if (!r.trimEnd().endsWith("/>")) o += 1;
  return o;
};
const closeHtmlTags = (e: string, t: string) => {
  let n = e.match(closeTagPattern(t));
  return n ? n.length : 0;
};
const mathDelimiters = (e: string) => {
  let t = 0;
  for (let n = 0; n < e.length - 1; n += 1) {
    if (e[n] === "$" && e[n + 1] === "$") {
      t += 1;
      n += 1;
    }
  }
  return t;
};
const lineEndings = /\r\n|\r/g;
const lexBlocks = (e: string) => {
  let t = new Lexer({
    gfm: true,
  });
  return {
    tokens: t.blockTokens(e),
    hasLinkDefinitions: Object.keys(t.tokens.links).length > 0,
  };
};
let blockCache: BlockState | null = null;
const blankLine = `

`;
const stableCount = (e: string[]) => {
  for (let t = e.length - 3; t >= 0; t -= 1)
    if (e[t].endsWith(blankLine)) return t + 1;
  return 0;
};
const copySource = (e: string) => ` ${e}`.slice(1);
const copyBlocks = (e: string[]) => e.map(copySource);
const groupBlocks = (e: Token[]) => {
  let t: string[] = [],
    n: string[] = [],
    o = false;
  for (let r of e) {
    let s = r.raw,
      a = t.length;
    if (n.length > 0) {
      t[a - 1] += s;
      let l = n[n.length - 1],
        i = openHtmlTags(s, l),
        c = closeHtmlTags(s, l);
      for (let d = 0; d < i; d += 1) n.push(l);
      for (let d = 0; d < c; d += 1)
        n.length > 0 && n[n.length - 1] === l && n.pop();
      continue;
    }
    if (r.type === "html" && r.block) {
      let l = s.match(htmlTag);
      if (l) {
        let i = l[1],
          c = openHtmlTags(s, i),
          d = closeHtmlTags(s, i);
        c > d && n.push(i);
      }
    }
    if (r.type === "space" && a > 0) {
      t[a - 1] += s;
      continue;
    }
    if (a > 0 && !o) {
      let l = t[a - 1];
      if (mathDelimiters(l) % 2 === 1) {
        t[a - 1] = l + s;
        continue;
      }
    }
    t.push(s);
    if (r.type !== "space") o = r.type === "code";
  }
  return t;
};
const appendBlocks = (e: BlockState, t: string) => {
  if (
    t.length <= e.input.length ||
    t.slice(0, e.input.length) !== e.input ||
    needsWholeSource(t)
  )
    return null;
  let n = stableCount(e.blocks);
  if (n === 0) return null;
  let o = e.verifiedCount,
    r = e.verifiedLength;
  if (o > n) {
    (o = n), (r = 0);
    for (let l = 0; l < o; l += 1) r += e.blocks[l].length;
  }
  for (; o < n && t.startsWith(e.blocks[o], r); )
    (r += e.blocks[o].length), (o += 1);
  if (o !== n) return null;
  let s = lexBlocks(t.slice(r));
  if (s.hasLinkDefinitions) return null;
  let a = copyBlocks(groupBlocks(s.tokens));
  return {
    input: t,
    blocks: e.blocks.slice(0, n).concat(a),
    verifiedCount: o,
    verifiedLength: r,
  };
};
const parseAnswerBlocks = (e: string) => {
  let t = hasFootnotes(e),
    n = hasDefinitions(e);
  if (t || n) return [e];
  let o = e.includes("\r")
    ? e.replace(
        lineEndings,
        `
`,
      )
    : e;
  if (blockCache && blockCache.input === o) return blockCache.blocks;
  let s = blockCache ? appendBlocks(blockCache, o) : null;
  if (!s) {
    let { tokens: a, hasLinkDefinitions: l } = lexBlocks(o);
    s = {
      input: o,
      blocks: l ? [copySource(o)] : copyBlocks(groupBlocks(a)),
      verifiedCount: 0,
      verifiedLength: 0,
    };
  }
  blockCache = s;
  return s.blocks;
};

export { parseAnswerBlocks };
