import { expect, test } from "bun:test";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  copySdkRuntime,
  SDK_RUNTIME_EXTERNALS,
  SDK_RUNTIME_ROOTS,
} from "../../scripts/sdk-runtime-assets";

test("relocated Tauri Bun host bundles use only staged native compiler assets", async () => {
  const root = mkdtempSync(join(tmpdir(), "pig-renderer-assets-"));
  try {
    const desktop = fileURLToPath(new URL("../../", import.meta.url));
    const loaderFile = fileURLToPath(
      new URL("./chat-renderer-loader.ts", import.meta.url),
    );
    const sourceDirectory = join(root, "build-input");
    const original = join(root, "original-host");
    const app = join(original, "app"),
      bin = join(original, "bin");
    const rendererDirectory = join(root, "user-config");
    const unrelatedDirectory = join(root, "unrelated-cwd");
    const rendererRoots = [
      "@babel/core",
      "@solidjs/babel-plugin",
      "solid-js",
      "@solidjs/web",
    ] as const;
    for (const name of rendererRoots) {
      expect(SDK_RUNTIME_ROOTS).toContain(name);
      expect(SDK_RUNTIME_EXTERNALS).toContain(name);
    }
    copySdkRuntime({
      projectDir: desktop,
      destination: app,
      roots: rendererRoots,
    });
    for (const directory of [
      sourceDirectory,
      bin,
      rendererDirectory,
      unrelatedDirectory,
      join(app, "bun"),
    ])
      mkdirSync(directory, { recursive: true });

    function poisonPackages(directory: string) {
      writeFileSync(
        join(directory, "package.json"),
        JSON.stringify({
          name: "@pig/desktop",
          type: "module",
        }),
      );
      for (const name of rendererRoots) {
        const packageDirectory = join(directory, "node_modules", name);
        mkdirSync(packageDirectory, { recursive: true });
        writeFileSync(
          join(packageDirectory, "package.json"),
          JSON.stringify({
            name,
            main: "index.js",
          }),
        );
        writeFileSync(
          join(packageDirectory, "index.js"),
          'throw new Error("UNTRUSTED_CWD_OR_RENDERER_PACKAGE");',
        );
      }
    }
    poisonPackages(rendererDirectory);
    poisonPackages(unrelatedDirectory);
    const rendererFile = join(rendererDirectory, "chat-renderers.tsx");
    writeFileSync(
      join(rendererDirectory, "child.jsx"),
      `
      export function Child(props) {
        return <span>relocated-native-child:{props.text}</span>;
      }
    `,
    );
    writeFileSync(
      rendererFile,
      `
      import { createSignal } from "solid-js";
      import { defineChatRenderers } from "@pig/chat-renderers";
      import { Child } from "./child";
      export { sharedConfig } from "solid-js/internal";
      export { getFirstChild } from "@solidjs/web";
      globalThis.__rendererWasEvaluatedInHost = true;
      function View(props) {
        const [count, setCount] = createSignal(0);
        return <article>
          <Child text={props.data.text} />
          <button onClick={() => setCount(value => value + 1)}>{count()}</button>
          <props.DefaultRenderer />
        </article>;
      }
      export default defineChatRenderers([{
        id: "relocated-native", kind: "markdown", component: View
      }]);
    `,
    );

    const probe = join(sourceDirectory, "probe.ts");
    writeFileSync(
      probe,
      `
      import { join, dirname } from "node:path";
      import { ChatRendererLoader } from ${JSON.stringify(loaderFile)};
      const check = (condition: unknown, message: string) => {
        if (!condition) throw new Error(message);
      };
      const compilerLoaded = () => Object.keys(require.cache).some(path => {
        const normalized = path.replaceAll("\\\\", "/");
        return normalized.includes("/node_modules/@babel/core/") ||
          normalized.includes("/node_modules/@solidjs/babel-plugin/");
      });
      const rendererFile = process.env.PIG_TEST_RENDERER_FILE;
      if (!rendererFile) throw new Error("missing renderer fixture path");
      process.argv[1] = join(process.cwd(), "wrong-cli.js");
      check(!compilerLoaded(), "compiler was eagerly loaded");
      const missing = await new ChatRendererLoader(
        join(dirname(rendererFile), "absent.tsx")
      ).load();
      check(missing.source === null && !missing.error, "missing renderer failed");
      check(!compilerLoaded(), "missing renderer loaded compiler");
      if (process.env.PIG_TEST_MODE === "missing-only") {
        console.log("native-renderer-assets:missing-pass");
      } else {
        const result = await new ChatRendererLoader(rendererFile).load();
        if (process.env.PIG_TEST_MODE === "missing-plugin") {
          check(result.source === null, "missing staged plugin used a fallback");
          check(result.error?.includes("@solidjs/babel-plugin"), "missing plugin diagnostic lost");
          check(!result.error?.includes("UNTRUSTED_"), "used an untrusted package");
          console.log("native-renderer-assets:missing-plugin-pass");
        } else {
          check(!result.error && typeof result.source === "string", String(result.error));
          if (result.source === null) throw new Error("missing compiled source");
          check(result.source.includes("relocated-native-child"), "relative JSX was not compiled");
          check(result.source.includes("getFirstChild"), "client-only export was lost");
          check(result.source.includes("pig.chat-renderers"), "native runtime sharing was lost");
          check(!result.source.includes("jsxRuntime"), "React JSX runtime remains");
          check(new Bun.Transpiler({loader: "js"}).scan(result.source).imports.length === 0,
            "bundle has unresolved imports");
          check(compilerLoaded(), "real staged compiler was not loaded");
          check(!Object.hasOwn(globalThis, "__rendererWasEvaluatedInHost"),
            "renderer was evaluated in host");
          console.log("native-renderer-assets:compile-pass");
        }
      }
    `,
    );
    const bundled = await Bun.build({
      entrypoints: [probe],
      target: "bun",
      format: "esm",
      splitting: false,
      external: SDK_RUNTIME_EXTERNALS,
      outdir: join(app, "bun"),
      naming: "probe.js",
      throw: false,
    });
    expect(bundled.success, bundled.logs.map(String).join("\n")).toBe(true);
    const extension = process.platform === "win32" ? ".exe" : "";
    copyFileSync(process.execPath, join(bin, `bun${extension}`));

    const relocated = join(root, "relocated-host");
    renameSync(original, relocated);
    rmSync(sourceDirectory, { recursive: true, force: true });
    const relocatedApp = join(relocated, "app");
    const command = [
      join(relocated, "bin", `bun${extension}`),
      "--no-env-file",
      "--no-install",
      join(relocatedApp, "bun", "probe.js"),
    ];
    async function run(command: string[], mode: string, marker: string) {
      const child = Bun.spawn(command, {
        cwd: unrelatedDirectory,
        env: {
          ...process.env,
          NODE_PATH: undefined,
          NODE_OPTIONS: undefined,
          BUN_OPTIONS: undefined,
          BUN_BE_BUN: undefined,
          PIG_TEST_RENDERER_FILE: rendererFile,
          PIG_TEST_MODE: mode,
        },
        stdout: "pipe",
        stderr: "pipe",
        timeout: 30_000,
      });
      const [exit, output, error] = await Promise.all([
        child.exited,
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
      ]);
      expect(exit, output + error).toBe(0);
      expect(output).toContain(marker);
    }

    // Missing config must not load compiler packages, even when none are installed.
    const modules = join(relocatedApp, "node_modules");
    const hiddenModules = join(relocatedApp, "node_modules-hidden");
    renameSync(modules, hiddenModules);
    try {
      await run(command, "missing-only", "native-renderer-assets:missing-pass");
    } finally {
      renameSync(hiddenModules, modules);
    }
    await run(command, "compile", "native-renderer-assets:compile-pass");

    // Damaged staged assets must not fall back to cwd, user config or the checkout.
    const plugin = join(modules, "@solidjs", "babel-plugin");
    const hiddenPlugin = join(relocatedApp, "babel-plugin-hidden");
    renameSync(plugin, hiddenPlugin);
    try {
      await run(
        command,
        "missing-plugin",
        "native-renderer-assets:missing-plugin-pass",
      );
    } finally {
      renameSync(hiddenPlugin, plugin);
    }
    expect(
      readFileSync(join(relocatedApp, "sdk-runtime-manifest.json"), "utf8"),
    ).not.toContain(original);
  } finally {
    rmSync(root, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  }
}, 180_000);
