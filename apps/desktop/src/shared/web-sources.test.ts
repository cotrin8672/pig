import { expect, test } from "bun:test";
import { webSearchErrors, webSources } from "./web-sources";

test("web sources keep titles from lists and Markdown links, deduplicated in order", () => {
  expect(
    webSources(
      [
        "Answer text without links.",
        "1. Solid 2.0 RFC: Async — https://github.com/solidjs/solid/discussions",
        "2. [Tauri docs](https://v2.tauri.app/start/).",
        "- https://www.example.com/page, also https://github.com/solidjs/solid/discussions",
        "Sources:",
        "3. Rare UI: https://www.rareui.com/components/websearch?utm_source=openai",
        "not a url: http://",
      ].join("\n"),
    ),
  ).toEqual([
    {
      url: "https://github.com/solidjs/solid/discussions",
      host: "github.com",
      title: "Solid 2.0 RFC: Async",
    },
    {
      url: "https://v2.tauri.app/start/",
      host: "v2.tauri.app",
      title: "Tauri docs",
    },
    {
      url: "https://www.example.com/page",
      host: "example.com",
      title: "example.com",
    },
    {
      url: "https://www.rareui.com/components/websearch?utm_source=openai",
      host: "rareui.com",
      title: "Rare UI",
    },
  ]);
});

test("pi-codex-search citations take priority over incidental URLs in the answer", () => {
  const citation = { title: "Solid docs", url: "https://docs.solidjs.com/" };
  expect(
    webSources({
      content: [{ type: "text", text: "Example: https://example.com" }],
      details: {
        successes: [
          { query: "solid", citations: [citation] },
          { query: "solid async", citations: [citation] },
        ],
        failures: [],
      },
    }),
  ).toEqual([{ ...citation, host: "docs.solidjs.com" }]);
});

test("structured and Markdown links preserve punctuation that belongs to the URL", () => {
  const url = "https://example.com/search?q=why?!";
  for (const result of [
    { details: { successes: [{ citations: [{ title: "Why", url }] }] } },
    `[Why](${url})`,
  ]) {
    expect(webSources(result)).toEqual([
      { url, title: "Why", host: "example.com" },
    ]);
  }
});

test("pi-web-access results and saved text preserve source titles", () => {
  const result = {
    content: [
      {
        type: "text",
        text: "**Provider:** brave\n\n1. Solid docs\n   https://docs.solidjs.com/\n\n2. Tauri docs\n   https://v2.tauri.app/",
      },
    ],
    structuredContent: {
      responseId: "search-1",
      fetchId: null,
      queries: [
        {
          query: "solid and tauri",
          error: null,
          answer: "",
          provider: "brave",
          results: [
            {
              title: "Solid docs",
              url: "https://docs.solidjs.com/",
              snippet: "",
            },
            { title: "Tauri docs", url: "https://v2.tauri.app/", snippet: "" },
          ],
        },
      ],
    },
  };
  const sources = [
    {
      title: "Solid docs",
      url: "https://docs.solidjs.com/",
      host: "docs.solidjs.com",
    },
    { title: "Tauri docs", url: "https://v2.tauri.app/", host: "v2.tauri.app" },
  ];
  expect(webSources(result)).toEqual(sources);
  expect(webSources({ content: result.content })).toEqual(sources);
  expect(webSources("Source: Solid docs (https://docs.solidjs.com/)")).toEqual([
    sources[0],
  ]);
  expect(
    webSources({
      details: {
        curatedQueries: [
          {
            query: "solid",
            sources: result.structuredContent.queries[0].results,
          },
        ],
      },
    }),
  ).toEqual(sources);
});

test("truncated text without stored sources is not turned into incomplete source links", () => {
  expect(
    webSources({
      content: [
        {
          type: "text",
          text: "1. Incomplete\n   https://example.com/pa\n\n[Output truncated.]",
        },
      ],
      details: { truncated: true },
    }),
  ).toEqual([]);
});

test("query URLs in search progress are not cited sites", () => {
  for (const details of [
    { phase: "search" },
    { phase: "searching" },
    { partial: true },
  ]) {
    expect(
      webSources({
        content: [
          {
            type: "text",
            text: 'Searching "https://example.com/" (0/1 complete)...',
          },
        ],
        details,
      }),
    ).toEqual([]);
  }
});

test("successful structured results do not mistake snippet text for failures", () => {
  for (const metadata of [
    {
      structuredContent: {
        queries: [{ query: "ECONNREFUSED", error: null, results: [] }],
      },
    },
    {
      details: {
        successes: [{ query: "ECONNREFUSED", citations: [] }],
        failures: [],
      },
    },
  ]) {
    expect(
      webSearchErrors({
        ...metadata,
        content: [
          {
            type: "text",
            text: "Error: connection refused\nSource: Guide (https://example.com/)",
          },
        ],
      }),
    ).toEqual([]);
  }
});

test("curator progress URLs are not cited sites", () => {
  expect(
    webSources({
      content: [
        {
          type: "text",
          text: "Open the curator manually: http://127.0.0.1:3456/review",
        },
      ],
      details: {
        phase: "curator-fallback",
        curatorUrl: "http://127.0.0.1:3456/review",
      },
    }),
  ).toEqual([]);
});

test("malformed citations and non-web or credential-bearing URLs are ignored", () => {
  expect(
    webSources({
      structuredContent: { queries: [null, {}, { results: "not an array" }] },
      details: {
        successes: [
          null,
          {
            citations: [
              null,
              { url: 42 },
              { url: "javascript:alert(1)" },
              { url: "file:///C:/secret" },
              { url: "https://user:secret@example.com/" },
              { url: "https://www.example.com/", title: { untrusted: true } },
            ],
          },
        ],
      },
    }),
  ).toEqual([
    {
      url: "https://www.example.com/",
      host: "example.com",
      title: "example.com",
    },
  ]);
  for (const result of [null, undefined, {}, { content: [null] }])
    expect(webSources(result)).toEqual([]);
});

test("partial failures survive structured results and saved text", () => {
  expect(
    webSearchErrors({
      details: {
        failures: [{ query: "tauri", kind: "timeout", message: "Timed out" }],
      },
    }),
  ).toEqual(["tauri: Timed out"]);
  expect(
    webSearchErrors({
      structuredContent: {
        queries: [
          { query: "solid", error: null },
          { query: "tauri", error: "Rate limited" },
        ],
      },
    }),
  ).toEqual(["tauri: Rate limited"]);
  expect(
    webSearchErrors({
      content: [
        { type: "text", text: '## Query: "tauri"\n\nError: Rate limited' },
      ],
    }),
  ).toEqual(["tauri: Error: Rate limited"]);
  expect(
    webSearchErrors("## Query: tauri\nFAILED: [timeout] Timed out"),
  ).toEqual(["tauri: FAILED: [timeout] Timed out"]);
  expect(
    webSearchErrors({
      structuredContent: { queries: [null, { error: false }] },
    }),
  ).toEqual([]);
});
