import { resultText } from "./tool-view";

export type WebSource = { url: string; host: string; title: string };

const URL_PATTERN = /https?:\/\/[^\s<>"'`)\]]+/g;
// Markdown links keep their label as the title.
const LINK_PATTERN = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const array = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];
const textOf = (result: unknown) =>
  typeof result === "string" ? result : resultText(result);

/** Prefer plugin citations; old histories and other tools retain the text fallback. */
export function webSources(result: unknown): WebSource[] {
  const sources = new Map<string, WebSource>();
  const add = (raw: unknown, label: unknown) => {
    if (typeof raw !== "string") return;
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return;
    }
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return;
    const key = url.href;
    if (sources.has(key)) return;
    const host = url.hostname.replace(/^www\./, "");
    sources.set(key, {
      url: key,
      host,
      title: typeof label === "string" && label.trim() ? label.trim() : host,
    });
  };
  const details = record(record(result).details);
  // Progress may quote a query URL or link to the curator, neither is a cited site.
  if (
    details.partial === true ||
    [
      "search",
      "searching",
      "generating-summary",
      "curator-fallback",
      "curating",
      "waiting-for-approval",
    ].includes(String(details.phase))
  )
    return [];
  const structured = record(record(result).structuredContent);
  const groups = [
    // pi-web-access's normal results and curator-approved results.
    ...array(structured.queries).map((query) => record(query).results),
    ...array(details.curatedQueries).map((query) => record(query).sources),
    // pi-codex-search returns answers with citations, not a SERP.
    ...array(details.successes).map((query) => record(query).citations),
  ];
  for (const group of groups)
    for (const item of array(group)) {
      const source = record(item);
      add(source.url, source.title);
    }
  if (sources.size) return [...sources.values()];
  // A clipped URL is not a valid source; leave the truncation notice readable.
  if (details.truncated === true) return [];

  const lines = textOf(result).split("\n");
  for (const [index, line] of lines.entries()) {
    for (const [, label, url] of line.matchAll(LINK_PATTERN))
      add(url, label.trim());
    const rest = line.replace(LINK_PATTERN, "");
    for (const [url] of rest.matchAll(URL_PATTERN)) {
      // "1. Title — https://…" or "- Title: https://…" keep the text before the URL.
      const label = rest
        .slice(0, rest.indexOf(url))
        .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "")
        .replace(/^Source:\s*/i, "")
        .replace(/[\s—–:|(-]+$/, "")
        .trim();
      // pi-web-access puts the numbered title on the line before its URL.
      const previousTitle = /^\s+https?:\/\//.test(line)
        ? lines[index - 1]?.match(/^\s*\d+[.)]\s+(.+)$/)?.[1]
        : undefined;
      add(url.replace(/[.,;:!?]+$/, ""), label || previousTitle);
    }
  }
  return [...sources.values()];
}

/** A successful batch may still contain failed queries; chips must not hide them. */
export function webSearchErrors(result: unknown): string[] {
  const details = record(record(result).details);
  const structured = record(record(result).structuredContent);
  const errors = new Set<string>();
  for (const item of [
    ...array(details.failures),
    ...array(structured.queries),
    ...array(details.curatedQueries),
  ]) {
    const query = record(item);
    const message = query.error ?? query.message;
    if (typeof message !== "string" || !message.trim()) continue;
    errors.add(
      typeof query.query === "string" ? `${query.query}: ${message}` : message,
    );
  }
  if (
    errors.size ||
    Array.isArray(structured.queries) ||
    Array.isArray(details.successes) ||
    Array.isArray(details.curatedQueries)
  )
    return [...errors];

  // SDK history keeps content/details, not structuredContent.
  let query = "";
  for (const line of textOf(result).split("\n")) {
    const heading = /^## Query:\s*(.+)$/.exec(line);
    if (heading) query = heading[1].replace(/^"|"$/g, "");
    if (/^(?:Error:|FAILED:)\s*\S/.test(line))
      errors.add(query ? `${query}: ${line}` : line);
  }
  return [...errors];
}

/** Restore only display metadata, not a second copy of cached answers and snippets. */
export function storedWebSearch(data: unknown) {
  return {
    queries: array(record(data).queries).map((value) => {
      const query = record(value);
      return {
        query: typeof query.query === "string" ? query.query : "",
        error: typeof query.error === "string" ? query.error : null,
        results: webSources({ structuredContent: { queries: [query] } }),
      };
    }),
  };
}
