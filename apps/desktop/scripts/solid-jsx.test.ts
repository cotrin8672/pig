import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { solidBunPlugin, solidClientAliases } from "./solid-jsx";

test("Vite fixtures resolve each native runtime exactly, without prefix aliases", () => {
  const aliases = solidClientAliases();
  for (const id of ["solid-js", "solid-js/internal", "@solidjs/web"]) {
    const matching = aliases.filter((alias) => alias.find.test(id));
    expect(matching).toHaveLength(1);
    expect(existsSync(matching[0].replacement)).toBe(true);
    expect(aliases.some((alias) => alias.find.test(`${id}/unknown`))).toBe(
      false,
    );
  }
});

test("temporary fixtures use native DOM JSX and reject React or SSR browser runtimes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "pig-native-compiler-"));
  const entry = join(directory, "fixture.tsx");
  const buildFixture = async (source: string, development = false) => {
    await writeFile(entry, source);
    return Bun.build({
      entrypoints: [entry],
      target: "browser",
      format: "esm",
      ...(development ? { conditions: ["development"] } : {}),
      define: {
        "process.env.NODE_ENV": JSON.stringify(
          development ? "development" : "production",
        ),
      },
      throw: false,
      plugins: [solidBunPlugin()],
    });
  };
  try {
    const native = await buildFixture(
      'import { render } from "@solidjs/web"; render(() => <p>native marker</p>, document.body);',
    );
    expect(native.success, native.logs.map(String).join("\n")).toBe(true);
    expect(await native.outputs[0].text()).toContain("native marker");
    const framework = await buildFixture(
      'const { mount } = await import("storybook-solidjs-vite/renderer/solid-next"); const { createJSXDecorator } = await import("storybook-solidjs-vite"); console.log(mount, createJSXDecorator);',
    );
    expect(framework.success, framework.logs.map(String).join("\n")).toBe(true);
    expect(await framework.outputs[0].text()).not.toContain(
      'import("storybook-solidjs-vite/',
    );
    const development = await buildFixture(
      'import { render } from "@solidjs/web"; import { onCleanup } from "solid-js"; render(() => <span ref={() => onCleanup(() => {})}/>, document.body);',
      true,
    );
    expect(development.success, development.logs.map(String).join("\n")).toBe(
      true,
    );
    expect(await development.outputs[0].text()).toContain(
      "CLEANUP_IN_FORBIDDEN_SCOPE",
    );
    const react = await buildFixture(
      'import { createElement } from "react"; console.log(createElement("p"));',
    );
    expect(react.success).toBe(false);
    expect(react.logs.map(String).join("\n")).toContain(
      "React import in native UI fixture",
    );
    const server = await buildFixture(
      `import ${JSON.stringify(fileURLToPath(import.meta.resolve("solid-js")))};`,
    );
    expect(server.success).toBe(false);
    expect(server.logs.map(String).join("\n")).toContain(
      "SSR runtime imported by native UI",
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
