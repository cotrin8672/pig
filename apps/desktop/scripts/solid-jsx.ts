import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { PluginItem } from "@babel/core";
import { solidOptions } from "./solid-options";

let resolvedRequire: ReturnType<typeof createRequire> | undefined;
let compiler:
  | { babel: typeof import("@babel/core"); plugin: PluginItem }
  | undefined;
let clientModules: Record<string, string> | undefined;

function packageRequire(): ReturnType<typeof createRequire> {
  if (resolvedRequire) return resolvedRequire;
  // Source scripts and staged bun/*.js both live one level below the app root.
  const root = fileURLToPath(new URL("../", import.meta.url));
  const manifestFile = join(root, "package.json");
  if (!existsSync(join(root, "sdk-runtime-manifest.json"))) {
    const manifest: unknown = JSON.parse(readFileSync(manifestFile, "utf8"));
    if (
      !manifest ||
      typeof manifest !== "object" ||
      !("name" in manifest) ||
      manifest.name !== "@pig/desktop"
    )
      throw new Error("Cannot locate pig's staged compiler runtime");
  }
  resolvedRequire = createRequire(manifestFile);
  return resolvedRequire;
}

function getCompiler() {
  if (!compiler) {
    const resolveFromApp = packageRequire();
    compiler = {
      babel: resolveFromApp("./node_modules/@babel/core"),
      plugin: resolveFromApp("./node_modules/@solidjs/babel-plugin"),
    };
  }
  return compiler;
}
const tsxFile = /\.tsx$/;
const dependencyFile = /[/\\]node_modules[/\\]/;
const serverRuntime =
  /(?:^|[/\\])(?:solid-js|@solidjs[/\\]web)[/\\]dist[/\\]server(?:\.(?:dev|observe))?\.js$/;
const reactImport = /^(?:react|react-dom)(?:\/.*)?$/;
const reactRuntimeFile = /[/\\]node_modules[/\\](?:react|react-dom)[/\\]/;

function clientRuntime(id: string): string | undefined {
  if (serverRuntime.test(id))
    throw new Error(
      `SSR runtime imported by native UI: ${id}\nImport "solid-js" / "@solidjs/web" directly; do not use import.meta.resolve().`,
    );
  if (!clientModules) {
    const resolveFromApp = packageRequire();
    const solidDirectory = dirname(
      resolveFromApp.resolve("./node_modules/solid-js/package.json"),
    );
    const webDirectory = dirname(
      resolveFromApp.resolve("./node_modules/@solidjs/web/package.json"),
    );
    clientModules = {
      "solid-js": realpathSync(join(solidDirectory, "dist/solid.js")),
      "solid-js/internal": realpathSync(
        join(solidDirectory, "dist/internal.js"),
      ),
      "@solidjs/web": realpathSync(join(webDirectory, "dist/web.js")),
    };
  }
  return Object.hasOwn(clientModules, id) ? clientModules[id] : undefined;
}
function compile(source: string, filename: string, generate: "dom" | "ssr") {
  const { babel, plugin } = getCompiler();
  const result = babel.transformSync(source, {
    filename,
    babelrc: false,
    configFile: false,
    sourceType: "unambiguous",
    parserOpts: {
      plugins: ["typescript", "jsx"],
      createImportExpressions: true,
    },
    plugins: [
      [plugin, { moduleName: "@solidjs/web", generate, ...solidOptions }],
    ],
    ast: true,
    sourceMaps: true,
  });
  if (result?.code == null || !result.ast)
    throw new Error(`No Solid output for ${filename}`);
  return { code: result.code, map: result.map, ast: result.ast };
}

export { clientRuntime as solidClientRuntime, compile as compileSolidJsx };

/** Generated Vite entries live outside node_modules' normal resolution tree. */
export function solidClientAliases() {
  return ["solid-js", "solid-js/internal", "@solidjs/web"].map((id) => ({
    find: new RegExp(`^${id}$`),
    replacement: clientRuntime(id)!.replaceAll("\\", "/"),
  }));
}

export function solidBunPlugin(
  generate: "dom" | "ssr" = "dom",
): import("bun").BunPlugin {
  return {
    name: "pig-solid-jsx",
    setup(build) {
      // Bun has no "solid" condition: built icons load the patched JSX source like Vite.
      build.onLoad(
        {
          filter:
            /[/\\]@lucide[/\\]solid[/\\]dist[/\\](?:source[/\\].*\.jsx|esm[/\\](?:Icon|icons[/\\][\w-]+)\.mjs)$/,
        },
        ({ path }) => {
          const source = path.replace(
            /esm([/\\](?:Icon|icons[/\\][\w-]+))\.mjs$/,
            "source$1.jsx",
          );
          return {
            loader: "js",
            contents: compile(readFileSync(source, "utf8"), path, generate)
              .code,
          };
        },
      );
      build.onResolve(
        {
          filter:
            /^storybook-solidjs-vite(?:\/next|\/renderer\/solid-(?:legacy|next))?$/,
        },
        ({ path }) => ({
          path: packageRequire().resolve(
            path === "storybook-solidjs-vite"
              ? `${path}/next`
              : path.replace(/solid-legacy$/, "solid-next"),
          ),
        }),
      );
      build.onResolve({ filter: /\.svg\?raw$/ }, ({ path, importer }) => ({
        path: Bun.resolveSync(path.slice(0, -4), dirname(importer)),
        namespace: "svg-raw",
      }));
      const rawSvg = ({ path }: { path: string }) => ({
        loader: "js" as const,
        contents: `export default ${JSON.stringify(readFileSync(path.replace(/\?raw$/, ""), "utf8"))};`,
      });
      build.onLoad({ filter: /\.svg$/, namespace: "svg-raw" }, rawSvg);
      if (generate === "ssr") {
        // Bun's runtime can resolve ?raw to the installed file before onResolve.
        build.onLoad(
          {
            filter:
              /[/\\]@lobehub[/\\]icons-static-svg[/\\]icons[/\\][^/\\]+\.svg(?:\?raw)?$/,
          },
          rawSvg,
        );
      }
      if (generate === "dom") {
        build.onResolve(
          { filter: /^(?:solid-js(?:\/internal)?|@solidjs\/web)$/ },
          ({ path }) => {
            const runtime = clientRuntime(path);
            if (!runtime) throw new Error(`Missing native UI runtime: ${path}`);
            return { path: runtime };
          },
        );
        build.onResolve({ filter: serverRuntime }, ({ path }) => {
          clientRuntime(path);
          return undefined;
        });
        build.onResolve({ filter: reactImport }, ({ path }) => {
          throw new Error(`React import in native UI fixture: ${path}`);
        });
        build.onLoad({ filter: reactRuntimeFile }, ({ path }) => {
          throw new Error(`React runtime in native UI fixture: ${path}`);
        });
      }
      build.onLoad({ filter: tsxFile }, ({ path }) => {
        if (dependencyFile.test(path)) return undefined;
        return {
          loader: "ts",
          contents: compile(readFileSync(path, "utf8"), path, generate).code,
        };
      });
    },
  };
}
