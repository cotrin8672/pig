import { afterEach, expect, mock, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { ChatRenderData } from "@pig/chat-renderers";
import { renderMarkup } from "../../scripts/ssr-markup";
import {
  installChatRenderers,
  registerBuiltinChatRenderers,
  selectChatRenderer,
} from "./chat-renderer-registry";

if (process.env.PIG_LENS_RENDERER_TEST_CHILD !== "1") {
  test("pi-lens uses the real built-in components in an isolated process", async () => {
    const child = Bun.spawn(
      [process.execPath, "test", fileURLToPath(import.meta.url)],
      {
        env: {
          ...process.env,
          PIG_LENS_RENDERER_TEST_CHILD: "1",
        },
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [code, out, error] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    expect(code, out + error).toBe(0);
  });
} else {
  mock.module("./rpc", () => ({
    rpc: {
      send: {},
      request: {},
    },
    openChatLink: async () => {},
    regenerate: async () => {},
  }));
  const { piLensRenderer, piLensSummary } = await import("./PiLensRenderer");
  const { dictionary } = await import("../shared/i18n");
  const { ToolBlock, WorkToggle } = await import("./ToolBlock");
  const { DisclosureScope } = await import("./patterns/LazyDetails");
  const { Markdown, UserMessage, ToolResultContent } = await import(
    "./MessageContent"
  );
  type ToolData = ChatRenderData["tool"];
  const fixture = (
    name: string,
    args: Record<string, unknown> = {},
    details: unknown = {},
    text = "result",
  ): ToolData => ({
    call: {
      id: `fixture-${name}`,
      name,
      arguments: args,
    },
    state: {
      status: "done",
      result: {
        content: [
          {
            type: "text",
            text,
          },
        ],
        details,
      },
    },
    live: false,
  });
  const render = (data: ToolData, open = true) => {
    registerBuiltinChatRenderers([piLensRenderer]);
    return renderMarkup(() => (
      <DisclosureScope id="test" reveal={open ? 1 : 0}>
        <ToolBlock {...data} />
      </DisclosureScope>
    ));
  };
  afterEach(() => {
    installChatRenderers([]);
    registerBuiltinChatRenderers([]);
  });
  const trailer =
    "\n\nresult ok\nusage tokens=42 elapsed-ms=180 bytes=90 truncated=false";
  // Text and details follow what pi-lens 4.4.x returns.
  const cases = {
    references: fixture(
      "lsp_navigation",
      {
        operation: "references",
        path: "src/session.ts",
        line: 12,
        symbol: "openSession",
      },
      {
        operation: "references",
        resultCount: 3,
        supported: true,
      },
      `src/session.ts:12:17\nsrc/App.tsx:84:11\nsrc/App.tsx:126:9${trailer}`,
    ),
    diagnostics: fixture(
      "lens_diagnostics",
      {
        source: "lsp",
        scope: "paths",
        paths: ["src"],
      },
      {
        totalDiagnostics: 2,
        totalErrors: 1,
        totalWarnings: 1,
        diagnostics: [
          {
            file: "session.ts",
            line: 41,
            character: 8,
            severity: 1,
            source: "typescript",
            message: "'session' is possibly 'undefined'.",
          },
          {
            file: "session.ts",
            line: 16,
            character: 6,
            severity: 2,
            message: "'previous' is declared but its value is never read.",
          },
        ],
      },
      "Primary findings (2):\nsession.ts:42:9: error[typescript] 'session' is possibly 'undefined'.",
    ),
    read: fixture(
      "read_enclosing",
      {
        path: "src/session.ts",
        line: 14,
      },
      {
        startLine: 12,
        endLine: 15,
        kind: "function",
        line: 14,
      },
      `function openSession  session.ts:12-15\n\nexport async function openSession(id: string) {\n  const saved = await storage.read(id);\n  if (!saved) throw new Error("Session not found");\n}${trailer}`,
    ),
    search: fixture(
      "ast_grep_search",
      {
        pattern: "console.log($MSG)",
        lang: "typescript",
        paths: ["src"],
      },
      {
        matchCount: 2,
        totalMatches: 2,
      },
      `src/session.ts:28:3: console.log(session.id)  [TypeScript]\n  $MSG=session.id\nsrc/storage.ts:41:5: console.log(error)  [TypeScript]\n  $MSG=error${trailer}`,
    ),
    replace: fixture(
      "ast_grep_replace",
      {
        pattern: "var $X",
        rewrite: "let $X",
        paths: ["src"],
        apply: false,
      },
      {
        matchCount: 1,
        applied: false,
      },
      "[DRY-RUN] 1 replacement(s):\n\nsrc/session.ts:3:1\n  - var sessions = new Map();\n  + let sessions = new Map();",
    ),
    module: fixture(
      "module_report",
      {
        path: "src/session.ts",
      },
      {
        symbols: 2,
        exports: 1,
      },
      [
        "src/session.ts jsts 80L [fresh] — 2 symbols, 1 exported",
        "API:",
        "  12-19   function  openSession(id: string)",
        "INTERNAL:",
        "  21-38   function  restore(saved: Saved)",
        "USED BY:",
        "  openSession  ← src/App.tsx:84, src/App.tsx:126",
      ].join("\n"),
    ),
  };
  test("all pi-lens tool names are exact and other tools or configured cards are not captured", () => {
    for (const name of [
      "read_symbol",
      "read_enclosing",
      "ast_grep_search",
      "ast_grep_replace",
      "ast_grep_outline",
      "lsp_navigation",
      "lens_diagnostics",
      "lens_diagnostic_mark",
      "symbol_search",
      "module_report",
      "project_report",
      "effective_config",
      "pi_lens_activate_tools",
    ]) {
      registerBuiltinChatRenderers([piLensRenderer]);
      expect(selectChatRenderer("tool", fixture(name))?.id).toBe(
        "builtin:pi-lens",
      );
    }
    expect(
      selectChatRenderer("tool", fixture("not_lsp_navigation")),
    ).toBeUndefined();
    expect(
      selectChatRenderer("tool", {
        ...cases.read,
        card: {
          title: "User card",
        },
      }),
    ).toBeUndefined();
  });
  test("results render as a relation map under one lens mark, without trailers or raw details", () => {
    const html = render(cases.references);
    expect(html).toContain('class="tool-row done"');
    expect(html).toContain('aria-label="pi-lens"');
    expect(html).toContain('class="lens-graph"');
    expect(html).toContain("References");
    expect(html).toContain("session.ts › openSession");
    expect(html).toContain("3 results");
    expect(html).toContain("Declaration");
    expect(html).toContain("App.tsx");
    expect(html).toContain("84:11");
    expect(html).not.toContain("usage tokens");
    expect(html).not.toContain("Tool details");
    expect(html).not.toContain("supported");
    expect(html).toContain('data-tool-call-id="fixture-lsp_navigation"');
    expect(html.replace(/<[^>]*>/g, "")).not.toContain(
      "fixture-lsp_navigation",
    );
  });
  test("each body type keeps the shared frame: groups, severities, changes and numbered source", () => {
    const diagnostics = render(cases.diagnostics);
    expect(diagnostics).toContain("lens-g-error");
    expect(diagnostics).toContain("lens-g-warn");
    expect(diagnostics).toContain("42:9");
    expect(diagnostics).toContain("src/session.ts");
    const search = render(cases.search);
    expect(search).toContain("storage.ts");
    expect(search).toContain("console.log(error)");
    const replace = render(cases.replace);
    expect(replace).toContain("var sessions = new Map(); → let sessions");
    expect(replace).toContain("preview");
    const module = render(cases.module);
    expect(module).toContain("Public API");
    expect(module).toContain("Used by");
    expect(module).toContain("restore");
    const read = render(cases.read);
    expect(read).toContain('class="lens-code"');
    expect(read).toContain("L12–15");
    expect(read).toContain('<span class="marked">14</span>');
  });
  test("unreadable output keeps the literal tool output", () => {
    const hover = render(
      fixture(
        "lsp_navigation",
        {
          operation: "hover",
          path: "src/session.ts",
          line: 12,
        },
        {
          operation: "hover",
        },
        "function openSession(id: string): Promise<Session>",
      ),
    );
    expect(hover).toContain("Hover");
    expect(hover).toContain('class="message-content literal"');
    expect(hover).not.toContain("lens-graph");
    // Diagnostics without structured findings are shown as pi-lens wrote them.
    const plain = render(
      fixture(
        "lens_diagnostics",
        {},
        {
          totalDiagnostics: 1,
        },
        "a.ts:1:1: error x",
      ),
    );
    expect(plain).toContain("a.ts:1:1: error x");
    expect(plain).not.toContain("lens-graph");
  });
  test("ranges, preview/applied state and labels come from actual result metadata", () => {
    const preview = piLensSummary(cases.replace);
    expect(preview.meta).toContain("preview");
    expect(preview.meta).not.toContain("applied");
    expect(
      piLensSummary(
        fixture("ast_grep_replace", {
          apply: true,
        }),
      ).meta,
    ).not.toContain("applied");
    expect(piLensSummary(cases.read).meta).toBe("L12–15");
    const ja = dictionary("ja").piLens;
    expect(piLensSummary(cases.references, ja)).toMatchObject({
      verb: "参照",
      target: "session.ts › openSession",
      meta: "3 件",
    });
    expect(piLensSummary(fixture("lsp_navigation")).verb).toBe("LSP");
    expect(piLensSummary(fixture("lens_diagnostic_mark")).verb).toBe(
      "Mark diagnostic",
    );
  });
  test("unconfirmed, malformed and empty diagnostics never invent clean or zero counts", () => {
    const data = fixture(
      "lens_diagnostics",
      {},
      {
        unconfirmed: true,
        timedOut: true,
        totalDiagnostics: "0",
        totalWarnings: null,
      },
    );
    expect(piLensSummary(data).meta).toBe("unconfirmed");
    expect(render(data)).toContain("unconfirmed");
    expect(piLensSummary(fixture("lens_diagnostics", {}, null)).meta).toBe("");
    expect(
      piLensSummary(
        fixture(
          "module_report",
          {
            paths: [null, "src", 4],
          },
          {
            symbols: -1,
            exports: Infinity,
          },
        ),
      ),
    ).toMatchObject({
      target: "src",
      meta: "",
    });
  });
  test("native running, failure and interruption states are retained", () => {
    // A readable result opens as a map; literal output keeps the closed row.
    expect(render(cases.read, false)).toContain(
      '</summary><div class="tool-body">',
    );
    const closed = render(fixture("read_symbol", {}, {}, "unreadable"), false);
    expect(closed).toMatch(
      /^<details [^>]*data-tool-call-id="fixture-read_symbol"[^>]*><summary>/,
    );
    expect(closed).not.toContain('class="tool-body"');
    const running = render({
      ...cases.read,
      state: {
        status: "running",
        result: cases.read.state?.result,
      },
      live: true,
    });
    expect(running).toContain('class="tool-row running"');
    expect(running).not.toContain("lens-code");
    const failed = render({
      ...cases.read,
      state: {
        status: "error",
        result: cases.read.state?.result,
      },
    });
    expect(failed).toContain('class="tool-row error"');
    expect(failed).not.toContain("lens-code");
    expect(
      render({
        ...cases.read,
        state: undefined,
        live: false,
      }),
    ).toContain('class="tool-row error"');
    expect(
      render(
        fixture(
          "read_symbol",
          {},
          {
            found: false,
          },
          "Symbol not found",
        ),
      ),
    ).toContain("not found");
  });
  test("user React definitions override the built-in pi-lens renderer", () => {
    registerBuiltinChatRenderers([piLensRenderer]);
    installChatRenderers([
      {
        id: "user-lens",
        kind: "tool",
        match: () => true,
        component: () => <span>User override</span>,
      },
    ]);
    expect(renderMarkup(() => <ToolBlock {...cases.read} />)).toBe(
      "<span>User override</span>",
    );
  });
  test("generic tools never expose raw Tool details or details-only payloads", () => {
    const result = Object.freeze({
      content: [
        {
          type: "text",
          text: "Visible result",
        },
      ],
      isError: true,
      details: Object.freeze({
        internalOnlyMarker: "hidden metadata",
      }),
    });
    const before = JSON.stringify(result);
    const html = renderMarkup(() => <ToolResultContent result={result} />);
    expect(html).toContain("Visible result");
    expect(html).toContain("Tool failed");
    expect(html).not.toContain("internalOnlyMarker");
    expect(html).not.toContain("Tool details");
    expect(html).not.toContain("<details");
    expect(
      renderMarkup(() => (
        <ToolResultContent
          result={{
            details: result.details,
          }}
        />
      )),
    ).toBe("");
    const generic = render(
      fixture(
        "unrecognized_extension_tool",
        {},
        result.details,
        "Visible generic output",
      ),
    );
    expect(generic).toContain("Visible generic output");
    expect(generic).not.toContain("internalOnlyMarker");
    expect(JSON.stringify(result)).toBe(before);
  });
  if (process.env.PI_LENS_PREVIEW_OUTPUT && process.env.PI_LENS_PREVIEW_CSS) {
    const { useStore } = await import("./store");
    const initialState = useStore.getInitialState();
    Object.assign(initialState, {
      settings: {
        ...initialState.settings,
        language: "ja",
      },
    });
    registerBuiltinChatRenderers([piLensRenderer]);
    const baselineRead = fixture(
      "read",
      {
        path: "src/session.ts",
        offset: 1,
        limit: 80,
      },
      {},
      "export async function openSession(id: string) { /* ... */ }",
    );
    const baselineBash = fixture(
      "bash",
      {
        command: "pnpm typecheck",
      },
      {},
      "> tsc --noEmit",
    );
    const fragments: Record<string, string> = {};
    for (const [key, data] of Object.entries(cases)) {
      for (const status of [
        "done",
        "running",
        "error",
        "unconfirmed",
      ] as const) {
        const lens = {
          ...data,
          state: {
            status:
              status === "running"
                ? ("running" as const)
                : status === "error"
                  ? ("error" as const)
                  : ("done" as const),
            result:
              status === "unconfirmed"
                ? {
                    content: [
                      {
                        type: "text",
                        text: "Result incomplete: language server did not confirm all files",
                      },
                    ],
                    details: {
                      unconfirmed: true,
                    },
                  }
                : status === "error"
                  ? {
                      content: [
                        {
                          type: "text",
                          text: "Request timed out",
                        },
                      ],
                      isError: true,
                    }
                  : data.state?.result,
          },
          live: status === "running",
        };
        fragments[`${key}:${status}`] = renderMarkup(() => (
          <>
            <UserMessage
              message={{
                role: "user",
                content: "openSession の参照先と実装を確認して",
                timestamp: 0,
              }}
              sessionId="preview"
              disabled={true}
            />
            <WorkToggle open={true} tools={4} onToggle={() => {}} />
            <div data-preview-work>
              <ToolBlock {...baselineRead} />
              <div data-preview-lens>
                <ToolBlock {...lens} />
              </div>
              <ToolBlock {...cases.read} />
              <ToolBlock {...baselineBash} />
            </div>
            <div class="prose">
              <Markdown text="openSession の参照先と実装を確認しました。**表示データはサンプル**です。" />
            </div>
          </>
        ));
      }
    }
    const css = await readFile(process.env.PI_LENS_PREVIEW_CSS, "utf8");
    const templates = Object.entries(fragments)
      .map(([key, html]) => `<template id="case-${key}">${html}</template>`)
      .join("\n");
    const html = `<!doctype html><html lang="ja"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>既存 React コンポーネントの pi-lens 表示</title><style>${css}</style></head><body><div id="root"><div class="app-shell"><main style="flex:1;overflow:auto;padding:24px"><div class="transcript"><p class="muted">実際の ToolBlock・ToolRow・ToolResultContent・Markdown を使用しています。新しいカード用 CSS はありません。</p><label>ツール <select id="preview-tool"><option value="references">LSP references</option><option value="diagnostics">Diagnostics</option><option value="read">Read symbol</option><option value="search">AST Search</option><option value="replace">AST Replace</option><option value="module">Module report</option></select></label> <label>状態 <select id="preview-state"><option value="done">完了</option><option value="running">実行中</option><option value="error">失敗</option><option value="unconfirmed">未確認</option></select></label><div id="preview-result" style="margin-top:24px">${fragments["references:done"]}</div></div></main></div></div>${templates}<script>const tool=document.getElementById('preview-tool'),state=document.getElementById('preview-state'),result=document.getElementById('preview-result');function wire(){const lens=result.querySelector('[data-preview-lens] details');if(lens)lens.open=true;const toggle=result.querySelector('.work-toggle'),work=result.querySelector('[data-preview-work]');toggle.addEventListener('click',()=>{work.hidden=!work.hidden;toggle.setAttribute('aria-expanded',String(!work.hidden))})}function change(){result.replaceChildren(document.getElementById('case-'+tool.value+':'+state.value).content.cloneNode(true));wire()}tool.addEventListener('change',change);state.addEventListener('change',change);wire();</script></body></html>`;
    await writeFile(process.env.PI_LENS_PREVIEW_OUTPUT, html);
  }
}
