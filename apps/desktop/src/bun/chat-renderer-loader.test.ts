import { afterEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { solidBunPlugin } from "../../scripts/solid-jsx";
import { ChatRendererLoader } from "./chat-renderer-loader";

const roots: string[] = [];
const key = Symbol.for("pig.chat-renderers");
const globals = globalThis as typeof globalThis & Record<symbol, unknown>;
const previous = globals[key];
afterEach(async () => {
  if (previous === undefined) delete globals[key];
  else globals[key] = previous;
  for (const root of roots.splice(0))
    await rm(root, { recursive: true, force: true });
});

async function fixture(source?: string) {
  const root = await mkdtemp(
    join(process.env.PI_SCRATCH_DIR || tmpdir(), "pig-renderers-test-"),
  );
  roots.push(root);
  const file = join(root, "chat-renderers.tsx");
  if (source !== undefined) await writeFile(file, source);
  return { root, file, loader: new ChatRendererLoader(file) };
}

type NativeRuntime = {
  solid: typeof import("solid-js");
  solidInternal: typeof import("solid-js/internal");
  web: typeof import("@solidjs/web");
  api: typeof import("@pig/chat-renderers");
};
let nativeRuntimePromise: Promise<NativeRuntime> | undefined;
function nativeRuntime(): Promise<NativeRuntime> {
  if (!nativeRuntimePromise)
    nativeRuntimePromise = (async () => {
      const apiFile = fileURLToPath(import.meta.resolve("@pig/chat-renderers"));
      const { file } = await fixture(`
      export * as solid from "solid-js";
      export * as solidInternal from "solid-js/internal";
      export * as web from "@solidjs/web";
      export * as api from ${JSON.stringify(apiFile)};
    `);
      const result = await Bun.build({
        entrypoints: [file],
        target: "browser",
        format: "esm",
        define: { "process.env.NODE_ENV": '"production"' },
        plugins: [solidBunPlugin()],
      });
      if (!result.success || result.outputs.length !== 1)
        throw new Error(result.logs.map(String).join("\n"));
      const source = await result.outputs[0].text();
      return import(
        `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
      );
    })();
  return nativeRuntimePromise;
}
async function evaluate(source: string | null) {
  if (source === null) throw new Error("Expected a compiled renderer bundle");
  globals[key] = await nativeRuntime();
  return import(
    `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
  );
}

test("missing fixed file returns null without discovering other config", async () => {
  const { root, file, loader } = await fixture();
  await writeFile(join(root, "config.tsx"), "throw new Error('not this file')");
  expect(await loader.load()).toEqual({ file, source: null });
});

test("the shipped Solid renderer example compiles and exports its native definition", async () => {
  const { file, loader } = await fixture();
  await writeFile(
    file,
    await Bun.file(
      new URL(
        "../../../../examples/chat-renderers/chat-renderers.tsx",
        import.meta.url,
      ),
    ).text(),
  );
  const compiled = await loader.load();
  const module = await evaluate(compiled.source);
  expect(module.default).toMatchObject([{ id: "lens-result", kind: "tool" }]);
  expect(typeof module.default[0].component).toBe("function");
});

test("bundles TSX and relative modules, returns fresh browser ESM", async () => {
  const { root, loader } = await fixture(`
    import { defineChatRenderers } from '@pig/chat-renderers';
    import { Child } from './child';
    export default defineChatRenderers([{
      id: "relative", kind: "markdown", component: () => <Child />
    }]);
  `);
  await writeFile(
    join(root, "child.tsx"),
    "export const Child = () => 'first';",
  );
  const first = await loader.load();
  expect(first.error).toBeUndefined();
  expect(first.source).toContain("first");
  const module = await evaluate(first.source);
  const runtime = await nativeRuntime();
  expect(runtime.web.isServer).toBe(false);
  const renderText = (component: () => import("solid-js").Element) =>
    runtime.solid.createRoot((dispose) => {
      try {
        return runtime.solid.flatten(component());
      } finally {
        dispose();
      }
    });
  expect(renderText(module.default[0].component)).toBe("first");
  expect(
    new Bun.Transpiler({ loader: "js" }).scan(first.source ?? "").imports,
  ).toEqual([]);
  await writeFile(
    join(root, "child.tsx"),
    "export const Child = () => 'second';",
  );
  const second = await loader.load();
  expect(second.error).toBeUndefined();
  expect(second.source).toContain("second");
  const updatedModule = await evaluate(second.source);
  expect(renderText(updatedModule.default[0].component)).toBe("second");
});

test("native imports share actual frontend exports, owner and signal scheduling", async () => {
  const { loader } = await fixture(`
    import { createSignal, createMemo, getOwner } from "solid-js";
    import { template, createComponent } from "@solidjs/web";
    import { sharedConfig } from "solid-js/internal";
    import { defineChatRenderers } from '@pig/chat-renderers';
    const definitions = [];
    export default {
      createSignal, createMemo, getOwner, template, createComponent, sharedConfig,
      defineChatRenderers, identity: defineChatRenderers(definitions) === definitions,
      probe() {
        const [count, setCount] = createSignal(1);
        const doubled = createMemo(() => count() * 2);
        return { count, setCount, doubled, owner: getOwner() };
      }
    };
  `);
  const result = await loader.load();
  expect(result.error).toBeUndefined();
  const { default: value } = await evaluate(result.source);
  const runtime = await nativeRuntime();
  expect(value.createSignal).toBe(runtime.solid.createSignal);
  expect(value.createMemo).toBe(runtime.solid.createMemo);
  expect(value.getOwner).toBe(runtime.solid.getOwner);
  expect(value.template).toBe(runtime.web.template);
  expect(value.createComponent).toBe(runtime.web.createComponent);
  expect(value.sharedConfig).toBe(runtime.solidInternal.sharedConfig);
  expect(value.defineChatRenderers).toBe(runtime.api.defineChatRenderers);
  expect(value.identity).toBe(true);
  runtime.solid.createRoot((dispose) => {
    try {
      const probe = value.probe();
      expect(probe.owner).toBe(runtime.solid.getOwner());
      expect(probe.doubled()).toBe(2);
      probe.setCount(3);
      runtime.solid.flush();
      expect(probe.count()).toBe(3);
      expect(probe.doubled()).toBe(6);
    } finally {
      dispose();
    }
  });
  expect(result.source).not.toContain("function createSignal(");
  expect(result.source).not.toContain("function template(");
  expect(result.source).not.toContain("jsxRuntime");
  expect(
    new Bun.Transpiler({ loader: "js" }).scan(result.source ?? "").imports,
  ).toEqual([]);
});

test("compilation never evaluates config or its relative dependencies in the host", async () => {
  const { root, loader } = await fixture(`
    import './side-effect';
    throw new Error('MUST_NOT_EVALUATE');
    export default <div />;
  `);
  await writeFile(
    join(root, "side-effect.ts"),
    "throw new Error('NO_HOST_IMPORT');",
  );
  const result = await loader.load();
  expect(result.error).toBeUndefined();
  expect(result.source).toContain("MUST_NOT_EVALUATE");
  expect(result.source).toContain("NO_HOST_IMPORT");
});

test("syntax failures return error/null and recovery and removal work", async () => {
  const { file, loader } = await fixture("export default <div>;");
  const result = await loader.load();
  expect(result.source).toBeNull();
  expect(result.error).toBeTruthy();
  await writeFile(file, "export default <div />;");
  expect((await loader.load()).source).toBeString();
  await rm(file);
  expect(await loader.load()).toEqual({ file, source: null });
});

test("rejects source over 1 MiB, including relative modules", async () => {
  const { root, file, loader } = await fixture(" ".repeat(1024 * 1024 + 1));
  expect(await loader.load()).toMatchObject({
    source: null,
    error: expect.stringContaining("1 MiB"),
  });
  await writeFile(file, "export { default } from './large';");
  await writeFile(join(root, "large.ts"), " ".repeat(1024 * 1024 + 1));
  expect(await loader.load()).toMatchObject({
    source: null,
    error: expect.stringContaining("1 MiB"),
  });
});

test("rejects a bundle over 4 MiB even when individual sources fit", async () => {
  const { root, file, loader } = await fixture();
  const imports: string[] = [];
  for (let i = 0; i < 5; i++) {
    await writeFile(
      join(root, `part${i}.ts`),
      `export default '${"x".repeat(900_000)}';`,
    );
    imports.push(`import part${i} from './part${i}';`);
  }
  await writeFile(
    file,
    `${imports.join("\n")}\nexport default [part0, part1, part2, part3, part4];`,
  );
  expect(await loader.load()).toMatchObject({
    source: null,
    error: expect.stringContaining("4 MiB"),
  });
});

for (const [specifier, message] of [
  ["react", "Unsupported React"],
  ["react/jsx-runtime", "Unsupported React"],
  ["react/jsx-dev-runtime", "Unsupported React"],
  ["react-dom", "react-dom"],
  ["react-dom/client", "react-dom"],
  ["react-dom/server", "react-dom"],
  ["react/unsupported", "Unsupported React"],
  ["solid-js/store", "Unsupported Solid runtime"],
  ["@solidjs/signals", "Unsupported Solid runtime"],
  ["./style.css", "CSS"],
  ["./icon.svg", "unsupported"],
  ["./image.png", "unsupported"],
  ["does-not-exist-pig-renderers", "resolve"],
  ["https://example.com/module.js", "resolve"],
]) {
  test(`rejects unsupported import ${specifier}`, async () => {
    const { root, loader } = await fixture(
      `import value from '${specifier}'; export default value;`,
    );
    await writeFile(join(root, "style.css"), "body {}");
    await writeFile(join(root, "icon.svg"), "<svg />");
    await writeFile(join(root, "image.png"), "image");
    const result = await loader.load();
    expect(result.source).toBeNull();
    expect(result.error).toContain(message);
  });
}

for (const expression of [
  "import('./child')",
  "import /* comment */ ('./child')",
  "import(globalThis.moduleName)",
  "require(globalThis.moduleName)",
]) {
  test(`rejects dynamic import/require: ${expression}`, async () => {
    const { loader } = await fixture(`export default ${expression};`);
    const result = await loader.load();
    expect(result.source).toBeNull();
    expect(result.error).toContain("unsupported");
  });
}

test("bundles resolvable third-party browser imports without externals", async () => {
  const { root, loader } = await fixture(
    "export { value as default } from 'renderer-helper';",
  );
  const directory = join(root, "node_modules", "renderer-helper");
  await mkdir(directory, { recursive: true });
  await writeFile(
    join(directory, "package.json"),
    JSON.stringify({ name: "renderer-helper", main: "index.js" }),
  );
  await writeFile(
    join(directory, "index.js"),
    "export const value = 'bundled-helper';",
  );
  const result = await loader.load();
  expect(result.error).toBeUndefined();
  expect((await evaluate(result.source)).default).toBe("bundled-helper");
});

test("import-like text in strings, templates, JSX and comments is not a dynamic import", async () => {
  const { loader } = await fixture(`
    // import('this is just a comment')
    const literal = "import(";
    const template = \`require( text\`;
    export default () => <pre>{literal + template + /import[(]/.source}</pre>;
  `);
  const bundle = await loader.load();
  expect(bundle.error).toBeUndefined();
  expect(bundle.source).not.toBeNull();
});
