import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function tauriSmokeProfile(withLargeHistory = false) {
  const home = await mkdtemp(join(tmpdir(), "pig-tauri-smoke-"));
  let requests = 0;
  const model = "pig-smoke-model";
  const chunk = (delta: object, finish_reason: string | null) =>
    `data: ${JSON.stringify({
      id: "pig-smoke",
      object: "chat.completion.chunk",
      created: 1,
      model,
      choices: [{ index: 0, delta, finish_reason }],
    })}\n\n`;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      if (
        request.method !== "POST" ||
        new URL(request.url).pathname !== "/v1/chat/completions"
      )
        return new Response(null, { status: 404 });
      requests++;
      return new Response(
        chunk(
          { role: "assistant", content: "Windows Tauri smoke reply" },
          null,
        ) +
          chunk({}, "stop") +
          "data: [DONE]\n\n",
        { headers: { "Content-Type": "text/event-stream" } },
      );
    },
  });
  const dispose = async () => {
    await server.stop(true);
    await rm(home, {
      recursive: true,
      force: true,
      maxRetries: 8,
      retryDelay: 100,
    });
  };
  try {
    const config = join(home, "config");
    const agent = join(home, "agent");
    await mkdir(join(config, "extensions"), { recursive: true });
    await mkdir(agent, { recursive: true });
    const sessions = join(home, "sessions");
    if (withLargeHistory) {
      await writeFile(
        join(config, "config.ts"),
        `import {defineConfig} from "@pig/config";
        export default defineConfig({apiVersion:1,keymaps:[{keys:"ctrl+shift+9",action:"search.open"}]});`,
      );
      await mkdir(sessions);
      const timestamp = "2026-01-01T00:00:00Z";
      const records = [
        "Short title",
        "あ".repeat(22 * 1024 * 1024),
        "Tail",
      ].map((content, index) => ({
        type: "message",
        id: `msg-${index}`,
        parentId: index ? `msg-${index - 1}` : null,
        timestamp,
        message: { role: "user", content, timestamp: index + 1 },
      }));
      await Bun.write(
        join(sessions, "large.jsonl"),
        [
          {
            type: "session",
            version: 3,
            id: "large-smoke",
            cwd: join(config, "general"),
            timestamp,
          },
          ...records,
        ]
          .map((record) => JSON.stringify(record))
          .join("\n"),
      );
      await Bun.write(
        join(sessions, "readback.jsonl"),
        [
          {
            type: "session",
            version: 3,
            id: "readback-smoke",
            cwd: join(config, "general"),
            timestamp,
          },
          ...Array.from({ length: 150 }, (_, i) => ({
            type: "message",
            id: `r${i}`,
            parentId: i ? `r${i - 1}` : null,
            timestamp,
            message: {
              role: "user",
              content: `Start ${i}\n${"読み返す本文\n".repeat(i === 0 ? 80 : i % 7)}End ${i}`,
              timestamp: i + 1,
            },
          })),
        ]
          .map((record) => JSON.stringify(record))
          .join("\n"),
      );
    }
    const provider = {
      api: "openai-completions",
      apiKey: "test-only",
      baseUrl: `http://127.0.0.1:${server.port}/v1`,
      models: [
        {
          id: model,
          name: model,
          contextWindow: 16384,
          maxTokens: 1024,
          input: ["text"],
          reasoning: false,
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        },
      ],
    };
    await writeFile(
      join(config, "extensions", "fixture.ts"),
      `export default (pi) => pi.registerProvider("pig-smoke", ${JSON.stringify(provider)});\n`,
    );
    return {
      requests: () => requests,
      env: {
        HOME: home,
        USERPROFILE: home,
        APPDATA: join(home, "roaming"),
        LOCALAPPDATA: join(home, "local"),
        WEBVIEW2_USER_DATA_FOLDER: join(home, "webview"),
        PIG_DESKTOP_CONFIG_DIR: config,
        PI_CODING_AGENT_DIR: agent,
        ...(withLargeHistory ? { PI_CODING_AGENT_SESSION_DIR: sessions } : {}),
        PI_OFFLINE: "1",
      },
      dispose,
    };
  } catch (error) {
    await dispose();
    throw error;
  }
}
