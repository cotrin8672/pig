import { readFile, stat } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { compileSolidJsx, solidClientRuntime } from "../../scripts/solid-jsx";

const SOURCE_LIMIT = 1024 * 1024;
const BUNDLE_LIMIT = 4 * 1024 * 1024;
const bridge = 'globalThis[Symbol.for("pig.chat-renderers")]';

function assertStaticImports(ast: unknown) {
  const pending: unknown[] = [ast];
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== "object") continue;
    const node = value as {
      type?: string;
      callee?: { type?: string; name?: string };
    };
    if (
      node.type === "ImportExpression" ||
      (node.type === "CallExpression" &&
        node.callee?.type === "Identifier" &&
        node.callee.name === "require")
    )
      throw new Error(
        "Dynamic imports/require are unsupported in chat renderers",
      );
    for (const child of Object.values(value)) pending.push(child);
  }
}

export interface ChatRendererBundle {
  file: string;
  source: string | null;
  error?: string;
}

function sharedRuntimeModule(member: string, names: readonly string[]) {
  return [
    `const value = ${bridge}?.${member};`,
    `if (!value) throw new Error("Missing native chat renderer runtime: ${member}");`,
    ...names.map((name) =>
      name === "default"
        ? "export default value.default;"
        : `export const ${name} = value.${name};`,
    ),
  ].join("\n");
}

async function sharedRuntimeModules(): Promise<Record<string, string>> {
  const modules: Record<string, string> = {
    "@pig/chat-renderers": sharedRuntimeModule("api", ["defineChatRenderers"]),
  };
  const scanner = new Bun.Transpiler({ loader: "js" });
  for (const [specifier, member] of [
    ["solid-js", "solid"],
    ["solid-js/internal", "solidInternal"],
    ["@solidjs/web", "web"],
  ]) {
    const runtimeFile = solidClientRuntime(specifier);
    if (!runtimeFile)
      throw new Error(`Missing native runtime path: ${specifier}`);
    const names = [
      ...new Set(scanner.scan(await readFile(runtimeFile, "utf8")).exports),
    ].sort();
    if (
      !names.length ||
      names.some(
        (name) => name !== "default" && !/^[A-Za-z_$][\w$]*$/.test(name),
      )
    )
      throw new Error(`Unsupported native runtime exports: ${specifier}`);
    modules[specifier] = sharedRuntimeModule(member, names);
  }
  return modules;
}
const reactRuntimeFile = /[/\\]node_modules[/\\](?:react|react-dom)[/\\]/;
const solidRuntimeFile =
  /[/\\]node_modules[/\\](?:solid-js|@solidjs[/\\](?:web|signals))[/\\]/;

// This is explicitly trusted, user-global local code, not a sandbox. Compile
// only: never import/evaluate the user's module in the host. The frontend owns
// execution and last-good retention. Exports reference the actual app runtime.
export class ChatRendererLoader {
  readonly file: string;

  constructor(file: string) {
    this.file = resolve(file);
  }

  async load(): Promise<ChatRendererBundle> {
    const file = this.file;
    try {
      try {
        if ((await stat(file)).size > SOURCE_LIMIT)
          throw new Error("Chat renderer source exceeds 1 MiB");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT")
          return { file, source: null };
        throw error;
      }
      const virtualModules = await sharedRuntimeModules();
      const result = await Bun.build({
        entrypoints: [file],
        target: "browser",
        format: "esm",
        splitting: false,
        sourcemap: "none",
        throw: false,
        packages: "bundle",
        plugins: [
          {
            name: "chat-renderers",
            setup(build) {
              build.onResolve({ filter: /.*/ }, (args) => {
                if (args.kind === "dynamic-import")
                  throw new Error(
                    "Dynamic imports are unsupported in chat renderers",
                  );
                if (/^(?:react|react-dom)(?:\/|$)/.test(args.path))
                  throw new Error(`Unsupported React import: ${args.path}`);
                // Shared runtime references must remain ESM.
                if (Object.hasOwn(virtualModules, args.path))
                  return {
                    path: `${args.path}.mjs`,
                    namespace: "chat-renderers",
                  };
                if (
                  /^(?:solid-js|@solidjs\/(?:web|signals))(?:\/|$)/.test(
                    args.path,
                  )
                )
                  throw new Error(
                    `Unsupported Solid runtime import: ${args.path}`,
                  );
                if (/\.(?:css|scss|sass|less)(?:[?#]|$)/i.test(args.path))
                  throw new Error(`CSS imports are unsupported: ${args.path}`);
              });
              build.onLoad(
                { filter: /.*/, namespace: "chat-renderers" },
                (args) => ({
                  contents: virtualModules[args.path.slice(0, -4)] ?? "",
                  loader: "js",
                }),
              );
              build.onLoad(
                { filter: /.*/, namespace: "file" },
                async (args) => {
                  if (reactRuntimeFile.test(args.path))
                    throw new Error(
                      `Unsupported React runtime file: ${args.path}`,
                    );
                  if (solidRuntimeFile.test(args.path))
                    throw new Error(
                      `Solid runtime files must be shared with the frontend: ${args.path}`,
                    );
                  const extension = extname(args.path).toLowerCase();
                  const loaders = {
                    ".js": "jsx",
                    ".jsx": "jsx",
                    ".mjs": "js",
                    ".cjs": "js",
                    ".ts": "ts",
                    ".tsx": "tsx",
                    ".json": "json",
                  } as const;
                  const loader = loaders[extension as keyof typeof loaders];
                  if (!loader)
                    throw new Error(
                      `Assets/imports are unsupported: ${args.path}`,
                    );
                  if ((await stat(args.path)).size > SOURCE_LIMIT)
                    throw new Error("Chat renderer source exceeds 1 MiB");
                  const contents = await readFile(args.path, "utf8");
                  if (Buffer.byteLength(contents) > SOURCE_LIMIT)
                    throw new Error("Chat renderer source exceeds 1 MiB");
                  if (loader === "json") return { contents, loader };
                  const compiled = compileSolidJsx(contents, args.path, "dom");
                  assertStaticImports(compiled.ast);
                  const normalized = new Bun.Transpiler({
                    loader: "ts",
                    target: "browser",
                    minifyWhitespace: true,
                  }).transformSync(compiled.code);
                  return { contents: normalized, loader: "js" };
                },
              );
            },
          },
        ],
      });
      if (!result.success)
        throw new Error(result.logs.map((log) => log.message).join("\n"));
      const output = result.outputs[0];
      if (
        result.outputs.length !== 1 ||
        !output ||
        output.type !== "text/javascript;charset=utf-8"
      )
        throw new Error(
          "Chat renderers must produce a single JavaScript output; CSS/assets are unsupported",
        );
      if (output.size > BUNDLE_LIMIT)
        throw new Error("Chat renderer bundle exceeds 4 MiB");
      const source = await output.text();
      assertStaticImports(compileSolidJsx(source, file, "dom").ast);
      const imports = new Bun.Transpiler({ loader: "js" }).scan(source).imports;
      if (imports.length)
        throw new Error(
          "Unresolved imports are unsupported in chat renderer bundles",
        );
      return { file, source };
    } catch (error) {
      return {
        file,
        source: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
