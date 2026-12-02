import { afterEach, expect, mock, test } from "bun:test";
import { fileURLToPath } from "node:url";
import type { ChatRenderer } from "@pig/chat-renderers";
import { renderMarkup } from "../../scripts/ssr-markup";
import { installChatRenderers } from "./chat-renderer-registry";

if (process.env.PIG_RENDERER_BUILTINS_CHILD !== "1") {
  test("built-in renderer integration in an isolated process", async () => {
    const child = Bun.spawn(
      [process.execPath, "test", fileURLToPath(import.meta.url)],
      {
        env: {
          ...process.env,
          PIG_RENDERER_BUILTINS_CHILD: "1",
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
  }, 20_000);
} else {
  mock.module("./rpc", () => ({
    rpc: {
      send: {},
      request: {},
    },
    openChatLink: async () => {},
    regenerate: async () => {},
  }));
  const { Markdown, MessageContent, ToolResultContent } = await import(
    "./MessageContent"
  );
  const { ImageGallery } = await import("./ImageGallery");
  const { ToolBlock, ToolGroup, ThinkingBlock } = await import("./ToolBlock");
  const { CustomRecord } = await import("./CustomRecord");
  const { DisclosureScope } = await import("./patterns/LazyDetails");
  afterEach(() => installChatRenderers([]));
  test("existing markdown, gallery, shell, thinking and custom records use the shared dispatch", () => {
    installChatRenderers([
      {
        id: "markdown",
        kind: "markdown",
        component: ({ DefaultRenderer }) => (
          <section data-test="markdown">
            <DefaultRenderer />
          </section>
        ),
      },
      {
        id: "image",
        kind: "image",
        component: ({ DefaultRenderer }) => (
          <section data-test="image">
            <DefaultRenderer />
          </section>
        ),
      },
      {
        id: "bash",
        kind: "tool",
        match: (data) => data.call.name === "bash",
        component: ({ data, DefaultRenderer }) => (
          <section data-test="bash">
            <span>{data.call.id}</span>
            <DefaultRenderer />
          </section>
        ),
      },
      {
        id: "thinking",
        kind: "thinking",
        component: ({ DefaultRenderer }) => (
          <section data-test="thinking">
            <DefaultRenderer />
          </section>
        ),
      },
      {
        id: "custom",
        kind: "custom",
        match: (data) => data.customType === "lens",
        component: ({ data, DefaultRenderer }) => (
          <section data-test="custom">
            <span>{data.entryId}</span>
            <DefaultRenderer />
          </section>
        ),
      },
    ] satisfies ChatRenderer[]);
    const markdown = renderMarkup(() => <Markdown text="# Existing heading" />);
    expect(markdown).toContain('data-test="markdown"');
    expect(markdown).toContain("<h1>Existing heading</h1>");
    const image = renderMarkup(() => (
      <ImageGallery sources={["data:image/png;base64,YWJj"]} />
    ));
    expect(image).toContain('data-test="image"');
    expect(image).toContain("image-preview");
    const diagram = renderMarkup(() => (
      <Markdown text="![分岐図](https://example.invalid/diagram.png)" />
    ));
    expect(diagram).toContain('alt="分岐図"');
    expect(diagram).toMatch(/aria-label="[^"]*分岐図"/);
    // Local images resolve asynchronously on their owning PC in the browser.
    const localDiagram = renderMarkup(() => (
      <Markdown text="![分岐図](diagram.png)" />
    ));
    expect(localDiagram).toContain("分岐図");
    expect(localDiagram).not.toContain('src="diagram.png"');
    const bash = renderMarkup(() => (
      <ToolBlock
        call={{
          id: "bash-call",
          name: "bash",
          arguments: {
            command: "echo hello",
          },
        }}
        state={{
          status: "done",
          result: {
            content: [
              {
                type: "text",
                text: "hello",
              },
            ],
          },
        }}
        live={false}
      />
    ));
    expect(bash).toContain('data-test="bash"');
    expect(bash).toContain("bash-call");
    expect(bash).toContain("echo hello");
    expect(bash).toContain(
      '<div class="tool-body"><pre class="tool-term-output"><span>hello</span></pre></div>',
    );
    expect(bash).not.toContain("tool-peek");
    const opened = renderMarkup(() => (
      <DisclosureScope id="shell" reveal={1}>
        <ToolBlock
          call={{
            id: "shell",
            name: "bash",
            arguments: {
              command: "echo hello",
            },
          }}
          state={{
            status: "done",
            result: {
              content: [
                {
                  type: "text",
                  text: "hello",
                },
              ],
            },
          }}
          live={false}
        />
      </DisclosureScope>
    ));
    expect(opened).toContain('class="tool-term-output"><span>hello</span>');
    expect(
      renderMarkup(() => (
        <ThinkingBlock text="Reason" label="Thinking" active={false} />
      )),
    ).toContain('data-test="thinking"');
    const custom = renderMarkup(() => (
      <CustomRecord
        record={{
          id: "custom",
          entryId: "saved-entry",
          branchId: "branch",
          parentId: null,
          order: 0,
          kind: "custom-entry",
          customType: "lens",
          data: {
            items: ["retained"],
          },
        }}
      />
    ));
    expect(custom).toContain('data-test="custom"');
    expect(custom).toContain("saved-entry");
    expect(custom).toContain("retained");
  });
  test("toolViews card data remains available in the default tool renderer", () => {
    installChatRenderers([
      {
        id: "decorate",
        kind: "tool",
        component: ({ DefaultRenderer }) => (
          <aside>
            <DefaultRenderer />
          </aside>
        ),
      },
    ] satisfies ChatRenderer[]);
    const html = renderMarkup(() => (
      <DisclosureScope id="card" reveal={1}>
        <ToolBlock
          call={{
            id: "t",
            name: "unknown",
            arguments: {},
          }}
          state={{
            status: "done",
          }}
          live={false}
          card={{
            title: "Existing card",
            body: [
              {
                type: "text",
                text: "Existing content",
              },
            ],
          }}
        />
      </DisclosureScope>
    ));
    expect(html).toContain("Existing card");
    expect(html).toContain("Existing content");
  });
  test("web search tools share one row that shimmers only while searching", async () => {
    const { isWebSearch } = await import("./ToolBlock");
    expect(
      [
        "web_search",
        "websearch",
        "codex_search",
        "mcp__exa__web_search",
        "search_web",
      ].every(isWebSearch),
    ).toBe(true);
    expect(["grep", "tool_search", "find", "research"].some(isWebSearch)).toBe(
      false,
    );
    const search = (live: boolean) =>
      renderMarkup(() => (
        <ToolBlock
          call={{
            id: "ws",
            name: "web_search",
            arguments: { queries: ["solid", "tauri"] },
          }}
          state={
            live
              ? undefined
              : {
                  status: "done",
                  result: {
                    content: [
                      {
                        type: "text",
                        text: "1. Solid docs — https://docs.solidjs.com/",
                      },
                    ],
                  },
                }
          }
          live={live}
        />
      ));
    const running = search(true),
      done = search(false);
    expect(running).toMatch(
      /class="tool-target thinking-shimmer"[^>]*>solid · tauri<\/code>/,
    );
    expect(running).toContain('class="web-source skeleton"');
    expect(done).toMatch(/class="tool-target"[^>]*>solid · tauri<\/code>/);
    expect(done).not.toContain("skeleton");
    // History renders do not replay the arrival animation.
    expect(done).toContain(
      '<div class="web-sources"><a class="web-source" href="https://docs.solidjs.com/"',
    );
    expect(done).toContain('<span class="web-source-title">Solid docs</span>');
    expect(done).toContain("1 site");
    expect(done).not.toContain('class="tool-output"');
  });
  test("web search uses skeletons instead of batch progress text", () => {
    const running = (text: string) =>
      renderMarkup(() => (
        <ToolBlock
          call={{
            id: "ws",
            name: "codex_search",
            arguments: { queries: ["solid", "tauri"] },
          }}
          state={{
            status: "running",
            result: {
              content: [{ type: "text", text }],
              details: { partial: true },
            },
          }}
          live
        />
      ));
    for (const counter of [
      "Searching 0/2 in progress",
      "Searching 2/2 complete",
    ]) {
      const html = running(counter);
      expect(html).toContain('class="web-source skeleton"');
      expect(html).not.toContain(counter);
      expect(html).not.toContain('class="tool-output"');
    }
    expect(running("Streamed search answer")).toContain(
      "Streamed search answer",
    );
  });
  test("codex_search and pi-web-access render real result shapes with the same chips", async () => {
    const { codexSearch, webSearch } = await import(
      "../stories/chat-renderer/tool-data"
    );
    for (const fixture of [codexSearch, webSearch]) {
      const done = renderMarkup(() => <ToolBlock {...fixture.tool} />);
      expect(done).toContain(
        '<span class="web-source-title">Solid 2.0 RFC: Async</span>',
      );
      expect(done).toContain(
        'href="https://github.com/solidjs/solid/discussions"',
      );
      expect(done).not.toContain('class="tool-output"');
      const running = renderMarkup(() => (
        <ToolBlock {...fixture.tool} live state={undefined} />
      ));
      expect(running).toContain('class="web-source skeleton"');
      expect(running).toContain('class="tool-target thinking-shimmer"');
    }
    const single = renderMarkup(() => (
      <ToolBlock
        call={{
          id: "single",
          name: "web_search",
          arguments: { query: "solid" },
        }}
        live
      />
    ));
    expect(single).toMatch(
      /class="tool-target thinking-shimmer"[^>]*>solid<\/code>/,
    );
  });
  test("web search chips keep partial failures and do not conceal full errors", () => {
    for (const name of ["codex_search", "web_search"]) {
      const result =
        name === "codex_search"
          ? {
              content: [{ type: "text", text: "raw answer" }],
              details: {
                successes: [
                  {
                    citations: [
                      { title: "Solid docs", url: "https://docs.solidjs.com/" },
                    ],
                  },
                ],
                failures: [
                  { query: "tauri", kind: "timeout", message: "Timed out" },
                ],
              },
            }
          : {
              content: [{ type: "text", text: "raw answer" }],
              structuredContent: {
                queries: [
                  {
                    query: "solid",
                    error: null,
                    results: [
                      { title: "Solid docs", url: "https://docs.solidjs.com/" },
                    ],
                  },
                  { query: "tauri", error: "Timed out", results: [] },
                ],
              },
            };
      const partial = renderMarkup(() => (
        <ToolBlock
          call={{ id: name, name, arguments: { queries: ["solid", "tauri"] } }}
          state={{ status: "done", result }}
          live={false}
        />
      ));
      expect(partial).toContain(
        '<span class="web-source-title">Solid docs</span>',
      );
      expect(partial).toContain("tauri: Timed out");
      expect(partial).not.toContain("raw answer");
    }
    const failed = renderMarkup(() => (
      <ToolBlock
        call={{
          id: "failed",
          name: "web_search",
          arguments: { query: "solid" },
        }}
        state={{
          status: "error",
          result: {
            content: [
              {
                type: "text",
                text: "Missing key: https://brave.com/search/api/",
              },
            ],
          },
        }}
        live={false}
      />
    ));
    expect(failed).toContain("Missing key");
    expect(failed).toContain('class="tool-output"');
    expect(failed).not.toContain('class="web-source"');
  });
  test("codemode shows its first script line in the shared row and the script with output", () => {
    const html = renderMarkup(() => (
      <DisclosureScope id="codemode" reveal={1}>
        <ToolBlock
          call={{
            id: "cm",
            name: "codemode",
            arguments: {
              code: '// @options: {"timeout_ms": 1000}\n\nreturn 42;',
            },
          }}
          state={{
            status: "done",
            result: { content: [{ type: "text", text: "script output 42" }] },
          }}
          live={false}
        />
      </DisclosureScope>
    ));
    expect(html).toContain('<span class="tool-verb">CodeMode</span>');
    expect(html).toMatch(/class="tool-target"[^>]*>return 42;<\/code>/);
    expect(html).toContain("timeout_ms");
    expect(html).toContain("script output 42");
  });
  test("Markdown code fences and file writes use syntax tokens without changing inline code", async () => {
    const { highlightCode } = await import("./syntax-highlighting");
    const code = 'const greeting = "hello";';
    await highlightCode(`${code}\n`, "ts");
    await highlightCode(code, "ts");
    const html = renderMarkup(() => (
      <Markdown text={`Inline \`literal\`\n\n\`\`\`ts\n${code}\n\`\`\``} />
    ));
    expect(html).toContain("<code>literal</code>");
    expect(html).toContain(
      '<pre><code class="language-ts"><span class="syntax-token"',
    );
    const write = renderMarkup(() => (
      <ToolBlock
        call={{
          id: "write",
          name: "write",
          arguments: {
            path: "greeting.ts",
            content: code,
          },
        }}
        state={{
          status: "done",
        }}
        live={false}
      />
    ));
    expect(write).toContain(
      '<pre class="tool-code"><span class="syntax-token"',
    );
    const unknown = renderMarkup(() => (
      <Markdown text={"```unknown\nliteral\n```"} />
    ));
    expect(unknown).toContain(
      '<code class="language-unknown">literal\n</code>',
    );
  });
  test("file reads highlight TSX and CSS in standalone rows and exploration groups", async () => {
    const { highlightCode, languageFromPath } = await import(
      "./syntax-highlighting"
    );
    const files = [
      {
        path: "C:\\work\\kit.tsx",
        text: 'const View = () => <div title="hello">{42}</div>;\r\n\r\n',
      },
      {
        path: "src/styles.css",
        text: "/* theme */\n.view { color: red; }\n",
      },
    ];
    const calls = files.map((file, index) => ({
      type: "toolCall" as const,
      id: `read-${index}`,
      name: "read",
      arguments: {
        path: file.path,
        offset: 60,
        limit: 120,
      },
    }));
    const tools = Object.fromEntries(
      files.map((file, index) => [
        calls[index].id,
        {
          status: "done" as const,
          result: {
            content: [
              {
                type: "text",
                text: file.text,
              },
            ],
          },
        },
      ]),
    );
    for (const [index, file] of files.entries()) {
      await highlightCode(file.text, languageFromPath(file.path));
      const html = renderMarkup(() => (
        <DisclosureScope id="read" reveal={1}>
          <ToolBlock
            call={calls[index]}
            state={tools[calls[index].id]}
            live={false}
          />
        </DisclosureScope>
      ));
      expect(html).toContain('<pre><span class="syntax-token"');
      expect(html).toContain("L60–179");
      expect(html.replace(/<\/?span\b[^>]*>/g, "")).toContain(
        renderMarkup(() => <pre>{file.text}</pre>),
      );
      const group = renderMarkup(() => (
        <DisclosureScope id="reads" reveal={1}>
          <ToolGroup
            calls={calls}
            tools={tools}
            live={false}
            target={{
              toolCallId: calls[index].id,
              serial: 1,
            }}
          />
        </DisclosureScope>
      ));
      expect(group).toContain('<pre><span class="syntax-token"');
      expect(group.replace(/<\/?span\b[^>]*>/g, "")).toContain(
        renderMarkup(() => <pre>{file.text}</pre>),
      );
    }
  });
  test("read errors, unknown files and other tool output stay literal; read images survive", async () => {
    const { highlightCode } = await import("./syntax-highlighting");
    const text = 'const value = "<unsafe>";';
    await highlightCode(text, "ts");
    for (const [name, path, status, output] of [
      ["read", "file.unknown", "done", text],
      ["read", "file.ts", "error", text],
      ["grep", "file.ts", "done", text],
      ["read", "file.ts", "done", "x".repeat(100_001)],
    ] as const) {
      const html = renderMarkup(() => (
        <DisclosureScope id="plain" reveal={1}>
          <ToolBlock
            call={{
              id: "plain",
              name,
              arguments: {
                path,
              },
            }}
            state={{
              status,
              result: {
                content: [
                  {
                    type: "text",
                    text: output,
                  },
                ],
              },
            }}
            live={false}
          />
        </DisclosureScope>
      ));
      expect(html).not.toContain("syntax-token");
      expect(html).toContain(renderMarkup(() => <pre>{output}</pre>));
    }
    const image = renderMarkup(() => (
      <DisclosureScope id="image-read" reveal={1}>
        <ToolBlock
          call={{
            id: "image-read",
            name: "read",
            arguments: {
              path: "image.png",
            },
          }}
          state={{
            status: "done",
            result: {
              content: [
                {
                  type: "text",
                  text: "Read image file [image/png]",
                },
                {
                  type: "image",
                  mimeType: "image/png",
                  data: "YWJj",
                },
              ],
            },
          }}
          live={false}
        />
      </DisclosureScope>
    ));
    expect(image).toContain("Read image file [image/png]");
    expect(image).toContain("image-preview");
    expect(image).toContain("data:image/png;base64,YWJj");
  });
  test("Grep groups files and highlights matches without dropping notices or literal failures", () => {
    const text = [
      "src/a.ts-1- // context greeting",
      "src/a.ts:2:   greeting(greeting);",
      "src/b.ts:9: greeting;",
      "[3 matches limit reached]",
    ].join("\n");
    const render = (status: "done" | "error") =>
      renderMarkup(() => (
        <ToolBlock
          call={{
            id: "grep",
            name: "grep",
            arguments: {
              pattern: "greeting",
              path: "src",
            },
          }}
          state={{
            status,
            result: {
              content: [
                {
                  type: "text",
                  text,
                },
              ],
            },
          }}
          live={false}
        />
      ));
    const html = render("done");
    expect(html.match(/class="tool-grep-file"/g)).toHaveLength(2);
    expect(html.match(/<mark>greeting<\/mark>/g)).toHaveLength(3);
    expect(html).toContain('class="tool-grep-line tool-grep-context"');
    expect(html).toContain("  <mark>greeting</mark>");
    expect(html).toContain("[3 matches limit reached]");
    expect(html).toContain('data-tool-call-id="grep"');
    expect(render("error")).not.toContain("tool-grep-file");
    expect(render("error")).toContain(text);
  });
  test("Bash ANSI output and EDIT code retain their built-in shell and diff structure", async () => {
    const { highlightCode } = await import("./syntax-highlighting");
    const output = "\u001b[32mPASS\u001b[0m";
    await highlightCode(output, "ansi");
    const shell = renderMarkup(() => (
      <ToolBlock
        call={{
          id: "ansi",
          name: "bash",
          arguments: {
            command: "echo result",
          },
        }}
        state={{
          status: "done",
          result: {
            content: [
              {
                type: "text",
                text: output,
              },
            ],
          },
        }}
        live={false}
      />
    ));
    expect(shell).toContain(
      '<pre class="tool-term-output"><span><span class="syntax-token"',
    );
    expect(shell).not.toContain("\u001b");
    await highlightCode("const x = 1;", "ts");
    await highlightCode("const x = 2;", "ts");
    const edit = renderMarkup(() => (
      <ToolBlock
        call={{
          id: "edit",
          name: "edit",
          arguments: {
            path: "file.ts",
          },
        }}
        state={{
          status: "done",
          result: {
            details: {
              diff: "-1 const x = 1;\n+1 const x = 2;",
            },
          },
        }}
        live={false}
      />
    ));
    expect(edit).toContain(
      '<pre class="tool-diff"><span class="del">-1 <span class="syntax-token"',
    );
    expect(edit).toContain('<span class="add">+1 <span class="syntax-token"');
  });
  test("large content renders completely with the original Markdown and pre structure", () => {
    const text = "x".repeat(132_000);
    const markdown = renderMarkup(() => (
      <Markdown text={`# Large\n\n${text}`} />
    ));
    expect(markdown).toBe(`<h1>Large</h1>\n<p>${text}</p>`);
    expect(renderMarkup(() => <MessageContent content={text} />)).toBe(
      `<div class="message-content literal"><pre>${text}</pre></div>`,
    );
    expect(renderMarkup(() => <ToolResultContent result={text} />)).toBe(
      `<pre>${text}</pre>`,
    );
  });
  test("grouped calls keep direct details children, complete content and search identity", () => {
    const calls = Array.from(
      {
        length: 105,
      },
      (_, index) => ({
        type: "toolCall" as const,
        id: `call-${index}`,
        name: "read",
        arguments: {
          path: `file-${index}`,
        },
      }),
    );
    const html = renderMarkup(() => (
      <DisclosureScope id="group" reveal={1}>
        <ToolGroup
          calls={calls}
          tools={{}}
          live={false}
          target={{
            toolCallId: "call-104",
            serial: 1,
          }}
        />
      </DisclosureScope>
    ));
    expect(html).toContain('<div class="tool-group-body"><details ');
    expect(html.match(/data-tool-call-id="call-/g)).toHaveLength(105);
    expect(html).toMatch(
      /<details [^>]*data-tool-call-id="call-104"[^>]*open=""><summary>/,
    );
    expect(html).not.toMatch(
      /<details [^>]*data-tool-call-id="call-0"[^>]*open=/,
    );
    expect(html).not.toContain("text-range");
  });
  test("bash, grep, edit, write and thinking start open but respect saved closed state", () => {
    for (const status of ["running", "done", "error"] as const) {
      for (const name of [
        "bash",
        "edit",
        "write",
        "powershell",
        "read",
        "grep",
        "find",
        "ls",
        "unknown",
      ]) {
        const tool = () => (
          <ToolBlock
            call={{
              id: name,
              name,
              arguments: {
                path: "file.ts",
                command: "echo hello",
                content: "hello",
              },
            }}
            state={{
              status,
            }}
            live={status === "running"}
          />
        );
        const html = renderMarkup(() => tool());
        expect(html.split(">")[0].includes('open=""')).toBe(
          ["bash", "grep", "edit", "write"].includes(name),
        );
        const closed = renderMarkup(() => (
          <DisclosureScope
            id="saved"
            values={{
              [`/saved/tool:${name}/body`]: false,
            }}
          >
            {tool()}
          </DisclosureScope>
        ));
        expect(closed.split(">")[0]).not.toContain('open=""');
      }
    }
    const thinking = () => (
      <ThinkingBlock text="Reason" label="Thinking" active={false} />
    );
    expect(renderMarkup(() => thinking()).split(">")[0]).toContain('open=""');
    expect(
      renderMarkup(() => (
        <DisclosureScope
          id="saved"
          values={{
            "/saved/body": false,
          }}
        >
          {thinking()}
        </DisclosureScope>
      )).split(">")[0],
    ).not.toContain('open=""');
  });
  test("closed tool bodies, groups and thinking do not render their payloads", () => {
    const text = "hidden payload".repeat(10_000);
    for (const name of [
      "read",
      "grep",
      "powershell",
      "unknown",
      "write",
      "edit",
    ]) {
      const html = renderMarkup(() => (
        <DisclosureScope
          id="closed"
          values={{
            [`/closed/tool:${name}/body`]: false,
          }}
        >
          <ToolBlock
            call={{
              id: name,
              name,
              arguments: {
                path: "file.ts",
                command: "echo fixture",
                content: text,
              },
            }}
            state={{
              status: "done",
              result: {
                content: [
                  {
                    type: "text",
                    text,
                  },
                ],
                details: {
                  diff: text,
                },
              },
            }}
            live={false}
          />
        </DisclosureScope>
      ));
      expect(html).toContain("<summary>");
      expect(html).not.toContain('class="tool-body"');
      expect(html).not.toContain('class="tool-term-output"');
      expect(html).not.toContain('class="syntax-token"');
    }
    let renders = 0;
    installChatRenderers([
      {
        id: "counter",
        kind: "tool",
        component: () => {
          renders++;
          return <span>body</span>;
        },
      },
    ]);
    const group = renderMarkup(() => (
      <ToolGroup
        calls={[
          {
            type: "toolCall",
            id: "child",
            name: "read",
            arguments: {},
          },
        ]}
        tools={{}}
        live={false}
      />
    ));
    expect(group).not.toContain('class="tool-group-body"');
    expect(renders).toBe(0);
    const thinking = renderMarkup(() => (
      <DisclosureScope
        id="closed"
        values={{
          "/closed/body": false,
        }}
      >
        <ThinkingBlock text={text} label="Thinking" active={false} />
      </DisclosureScope>
    ));
    expect(thinking).not.toContain(text);
    expect(thinking).not.toContain('class="thinking-body"');
  });
  test("native details retain saved expansion without adding markup wrappers", () => {
    const html = renderMarkup(() => (
      <DisclosureScope
        id="saved"
        values={{
          "/saved/tool:read/body": true,
        }}
      >
        <ToolBlock
          call={{
            id: "read",
            name: "read",
            arguments: {
              path: "file.ts",
            },
          }}
          state={{
            status: "done",
          }}
          live={false}
        />
      </DisclosureScope>
    ));
    expect(html).toMatch(
      /^<details [^>]*data-tool-call-id="read"[^>]*open=""><summary>/,
    );
    expect(html).toContain('</summary><div class="tool-body">');
  });
}
