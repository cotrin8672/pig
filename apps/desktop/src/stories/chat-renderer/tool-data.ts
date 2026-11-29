import type { Tool, ToolFixture } from "./tool-fixture";

/** Simulated SDK responses for the shipped tool UI. */
function tool(
  name: string,
  args: Tool["call"]["arguments"],
  text: string,
  extra: Record<string, unknown> = {},
): Tool {
  return {
    call: { id: name, name, arguments: args },
    live: false,
    state: {
      status: "done",
      result: { content: [{ type: "text", text }], ...extra },
    },
  };
}

const source = [
  "export function greeting(locale: Locale, name?: string) {",
  "  const template = templates[locale] ?? templates.en;",
  "  if (!name) return template.anonymous;",
  '  return template.named.replace("{name}", name);',
  "}",
  "",
  "export function farewell(locale: Locale) {",
  "  return (templates[locale] ?? templates.en).farewell;",
  "}",
  "",
  "const templates: Record<Locale, Template> = {",
  '  en: { anonymous: "Hello!", named: "Hello, {name}!", farewell: "Bye" },',
  '  ja: { anonymous: "こんにちは", named: "こんにちは、{name}さん", farewell: "またね" },',
  "};",
].join("\n");

export const read: ToolFixture = {
  tool: tool(
    "read",
    { path: "src/i18n/greeting.ts", offset: 12, limit: 14 },
    `${source}\n\n[48 more lines in file. Use offset=26 to continue.]`,
  ),
  error: "ENOENT: no such file or directory, open 'src/i18n/greeting.ts'",
};

const diff = [
  " 12 export function greeting(locale: Locale, name?: string) {",
  "-13   const template = templates[locale] ?? templates.en;",
  "+13   const template = templates[locale] ?? templates[fallbackLocale];",
  " 14   if (!name) return template.anonymous;",
  "    ...",
  " 22 const templates: Record<Locale, Template> = {",
  '-23   en: { anonymous: "Hello!", named: "Hello, {name}!", farewell: "Bye" },',
  '+23   en: { anonymous: "Hello!", named: "Hello, {name}!", farewell: "Goodbye" },',
  '+24   fr: { anonymous: "Bonjour !", named: "Bonjour, {name} !", farewell: "Au revoir" },',
  ' 25   ja: { anonymous: "こんにちは", named: "こんにちは、{name}さん", farewell: "またね" },',
].join("\n");
export const edit: ToolFixture = {
  tool: tool(
    "edit",
    {
      path: "src/i18n/greeting.ts",
      edits: [
        { oldText: "templates.en;", newText: "templates[fallbackLocale];" },
        {
          oldText: 'farewell: "Bye" },',
          newText: 'farewell: "Goodbye" },\n  fr: { … },',
        },
      ],
    },
    "Successfully replaced 2 blocks in src/i18n/greeting.ts.",
    { details: { diff } },
  ),
  error:
    "Could not find the exact text in src/i18n/greeting.ts. The old text must match exactly including all whitespace and newlines.",
};

const created = [
  'import type { Template } from "../greeting";',
  "",
  "/** French strings; keep the placeholders identical to en. */",
  "export const fr: Template = {",
  '  anonymous: "Bonjour !",',
  '  named: "Bonjour, {name} !",',
  '  farewell: "Au revoir",',
  "};",
  "",
  "export const frPlural = (count: number) =>",
  '  count > 1 ? "messages" : "message";',
  "",
  "export default fr;",
].join("\n");
export const write: ToolFixture = {
  tool: tool(
    "write",
    { path: "src/i18n/locales/fr.ts", content: created },
    "Successfully wrote 412 bytes to src/i18n/locales/fr.ts",
  ),
  error: "EACCES: permission denied, open 'src/i18n/locales/fr.ts'",
};

export const grep: ToolFixture = {
  tool: tool(
    "grep",
    { pattern: "greeting", path: "src", glob: "*.ts" },
    [
      "src/i18n/greeting.ts:12: export function greeting(locale: Locale, name?: string) {",
      'src/app.ts:3: import { greeting } from "./i18n/greeting";',
      "src/app.ts:18:   header.textContent = greeting(user.locale, user.name);",
      "src/app.ts:31:   toast(greeting(user.locale));",
      'src/i18n/greeting.test.ts:5: test("greeting falls back to en", () => {',
      'src/i18n/greeting.test.ts:6:   expect(greeting("xx")).toBe("Hello!");',
      'src/i18n/greeting.test.ts:9:   expect(greeting("ja", "Mina")).toBe("こんにちは、Minaさん");',
      "src/components/Header.tsx:7:   const text = useMemo(() => greeting(locale), [locale]);",
    ].join("\n"),
  ),
  error: "regex parse error: unclosed group (greeting",
};

export const find: ToolFixture = {
  tool: tool(
    "find",
    { pattern: "**/*.test.ts", path: "." },
    [
      "apps/cli/src/args.test.ts",
      "apps/cli/src/run.test.ts",
      "packages/config/src/validate.test.ts",
      "src/app.test.ts",
      "src/i18n/greeting.test.ts",
      "src/i18n/locale.test.ts",
    ].join("\n"),
  ),
  error: "fd exited with code 2: invalid glob '**/*.test.[ts'",
};

export const ls: ToolFixture = {
  tool: tool(
    "ls",
    { path: "src" },
    [
      ".env.example",
      "app.test.ts",
      "app.ts",
      "assets/",
      "components/",
      "i18n/",
      "index.ts",
      "styles.css",
      "vite-env.d.ts",
    ].join("\n"),
  ),
  error: "Not a directory: src/app.ts",
};

const testLog = [
  "\u001b[2m> pig@0.4.0 test /work/pig\u001b[0m",
  "\u001b[2m> vitest run --filter greeting\u001b[0m",
  "",
  " \u001b[32m✓\u001b[0m src/i18n/greeting.test.ts \u001b[2m(6 tests)\u001b[0m 12ms",
  " \u001b[32m✓\u001b[0m src/i18n/locale.test.ts \u001b[2m(4 tests)\u001b[0m 8ms",
  " \u001b[32m✓\u001b[0m src/app.test.ts \u001b[2m(2 tests)\u001b[0m 31ms",
  "",
  '\u001b[33m(!) fr.ts: Missing translation for key "plural.other"\u001b[0m',
  "",
  " \u001b[2mTest Files\u001b[0m  \u001b[1;32m3 passed\u001b[0m (3)",
  " \u001b[2m     Tests\u001b[0m  \u001b[1;32m12 passed\u001b[0m (12)",
  " \u001b[2m  Duration\u001b[0m  1.42s",
].join("\n");
export const bash: ToolFixture = {
  tool: tool("bash", { command: "pnpm test --filter greeting" }, testLog, {
    structuredContent: { exit_code: 0, wall_time_seconds: 2.1 },
  }),
  error: [
    "\u001b[2m> vitest run --filter greeting\u001b[0m",
    "",
    " \u001b[31m×\u001b[0m src/i18n/greeting.test.ts > greeting falls back to en",
    "   AssertionError: expected 'Bonjour !' to be 'Hello!'",
    "    ❯ src/i18n/greeting.test.ts:6:24",
    "",
    " \u001b[2m     Tests\u001b[0m  \u001b[1;31m1 failed\u001b[0m | \u001b[32m11 passed\u001b[0m (12)",
    "",
    "Command exited with code 1",
  ].join("\n"),
};
export const powershell: ToolFixture = {
  tool: tool(
    "powershell",
    {
      command:
        "Get-ChildItem src -Recurse -Filter *.test.ts | Select Name, Length",
    },
    [
      "",
      "Name               Length",
      "----               ------",
      "app.test.ts          1824",
      "greeting.test.ts      912",
      "locale.test.ts        640",
      "",
    ].join("\n"),
    { structuredContent: { exit_code: 0, wall_time_seconds: 0.4 } },
  ),
  error:
    "Get-ChildItem: Cannot find path 'C:\\work\\pig\\src' because it does not exist.\nCommand exited with code 1",
};

const webResults = [
  {
    title: "Solid 2.0 RFC: Async",
    url: "https://github.com/solidjs/solid/discussions",
    snippet: "Async-aware primitives in Solid 2.0.",
  },
  {
    title: "Window effects",
    url: "https://v2.tauri.app/reference/javascript/api/namespacewindow/",
    snippet: "Per-platform window effects.",
  },
  {
    title: "Solid docs",
    url: "https://docs.solidjs.com/",
    snippet: "Official documentation.",
  },
  {
    title: "MDN backdrop-filter",
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter",
    snippet: "CSS backdrop filters.",
  },
  {
    title: "solid-js",
    url: "https://www.npmjs.com/package/solid-js",
    snippet: "Package information.",
  },
];
export const webSearch: ToolFixture = {
  tool: tool(
    "web_search",
    { queries: ["Solid 2.0 createAsync", "Tauri v2 window effects"] },
    `**Provider:** brave\n\n${webResults
      .map((source, index) => `${index + 1}. ${source.title}\n   ${source.url}`)
      .join("\n\n")}`,
    {
      structuredContent: {
        responseId: "search-fixture",
        fetchId: null,
        queries: [
          {
            query: "Solid 2.0 createAsync",
            answer: "",
            error: null,
            provider: "brave",
            results: webResults.slice(0, 3),
          },
          {
            query: "Tauri v2 window effects",
            answer: "",
            error: null,
            provider: "brave",
            results: webResults.slice(3),
          },
        ],
      },
      details: {
        searchId: "search-fixture",
        queryCount: 2,
        successfulQueries: 2,
        totalResults: webResults.length,
      },
    },
  ),
  error: "web_search: request timed out",
};

export const codexSearch: ToolFixture = {
  tool: tool(
    "codex_search",
    { queries: ["Solid 2.0 createAsync"], freshness: "indexed" },
    "Solid 2.0 introduces async-aware primitives.",
    {
      details: {
        queries: ["Solid 2.0 createAsync"],
        queryCount: 1,
        failedQueryCount: 0,
        successes: [
          {
            query: "Solid 2.0 createAsync",
            text: "Solid 2.0 introduces async-aware primitives.",
            citations: webResults
              .slice(0, 3)
              .map(({ title, url }) => ({ title, url })),
            searchCalls: [],
          },
        ],
        failures: [],
      },
    },
  ),
  error: "codex_search: [timeout] The search timed out.",
};

export const codemode: ToolFixture = {
  tool: tool(
    "codemode",
    {
      code: [
        '// @options: {"max_output_tokens": 2000}',
        'const files = await tools.find({ pattern: "*.test.ts", path: "src" });',
        'return files.split("\\n").length;',
      ].join("\n"),
    },
    "Script completed\nWall time 0.3 seconds\nOutput:\n3",
  ),
  error:
    "Script failed\nWall time 0.1 seconds\nOutput:\nScript error: ReferenceError: files is not defined",
};

export const lookup: ToolFixture = {
  tool: tool(
    "lookup",
    { symbol: "greeting", scope: "workspace", includeTests: false },
    "function greeting(locale: Locale, name?: string): string\nDefined in src/i18n/greeting.ts:12\n3 references in 2 files",
  ),
  error: "lookup: language server is not running for this workspace",
};

export const card: ToolFixture = {
  tool: {
    ...tool("review", {}, ""),
    card: {
      title: "Review",
      target: "src/i18n",
      meta: "2 files",
      body: [
        {
          type: "facts",
          items: [
            { label: "Files changed", value: "2" },
            { label: "Tests", value: "12 passed" },
            { label: "Coverage", value: "94%" },
          ],
        },
        {
          type: "list",
          items: [
            {
              title: "Fallback locale",
              description: "Uses fallbackLocale instead of en",
              state: "completed",
            },
            {
              title: "French strings",
              description: "fr.ts added",
              state: "completed",
            },
            {
              title: "Plural rules",
              description: "plural.other is still missing",
              state: "pending",
            },
          ],
        },
        {
          type: "text",
          format: "markdown",
          text: "**Result:** ready to merge once the plural key is translated.",
        },
        { type: "diff", text: '-  farewell: "Bye"\n+  farewell: "Goodbye"' },
        { type: "terminal", text: "$ pnpm test\n\u001b[32m12 passed\u001b[0m" },
        {
          type: "code",
          text: 'export const fr: Template = { anonymous: "Bonjour !" };',
        },
      ],
    },
  },
  error: "review: could not read the git index",
};

/** Consecutive exploration calls, as the transcript groups them. */
export const exploreSteps: Tool[] = [
  ls.tool,
  grep.tool,
  read.tool,
  {
    ...tool(
      "read",
      { path: "src/app.ts" },
      'import { greeting } from "./i18n/greeting";\n\nexport function mount() {}',
    ),
    call: { id: "read-app", name: "read", arguments: { path: "src/app.ts" } },
  },
  find.tool,
];
