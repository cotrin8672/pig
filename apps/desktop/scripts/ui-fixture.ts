import { mkdtemp, realpath, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { build } from "vite";
import { renderWorkerFixturePlugin } from "./render-worker-fixture";
import { solidBunPlugin } from "./solid-jsx";
import { solidOptions } from "./solid-options";
import { fixtureBrowser } from "./ui-browser";

export const fixtureEdge =
  process.env.PIG_UI_BROWSER ??
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

/** Absolute import specifier for a module, for generated fixture sources. */
export const fixtureImport = (url: URL | string) =>
  JSON.stringify(fileURLToPath(url));

/**
 * `./rpc` replacement: requests are answered by `window.__requests[method]`
 * (default `{}`), messages are dropped, and app-level helpers are no-ops.
 */
const rpcStub = `
const noop=()=>{};export const rpc={request:new Proxy({},{get:(_,method)=>async params=>window.__requests?.[method]?window.__requests[method](params):method==='remoteHosts'?[]:{}}),send:new Proxy({},{get:()=>noop})};
export const ensureSessionRuntime=()=>Promise.resolve();
export const sends={subscribe:()=>noop,getTick:()=>0,read:()=>undefined,optimistic:()=>[],pendingSteering:()=>[],queued:()=>[],retained:()=>[],send:async()=>{}};
export const updateAppearance=noop,updateSettings=noop,updateUiPreferences=noop,refreshSessions=noop,refresh=()=>Promise.resolve(),requestSelection=(_address,request)=>request(),connectRuntime=noop,initRuntimeConnection=noop,cancelOpening=noop,openChat=noop,openRemoteDraft=noop,startOpeningChat=noop,showPendingOpen=noop,forkChat=noop,initSessionLinks=noop,initSessionReadTracking=noop,reconnectRuntime=noop;
export const openChatLink=async url=>window.__requests?.openChatLink?.(url);
export const regenerate=async (...args)=>window.__requests?.regenerate?.(...args);
`;
const fixtureErrorBootstrap = `
(()=>{
  const fail=error=>{
    const message=String(error?.stack??error);
    window.__renderError??=message;
    window.__fixture=message;
  };
  window.addEventListener('error',event=>{
    if(event instanceof ErrorEvent||event.target instanceof HTMLScriptElement)
      fail(event.error??event.message??'Fixture script error');
  },true);
  window.addEventListener('unhandledrejection',event=>fail(event.reason));
})();
`;

/**
 * Builds `source` (TSX run in the page) with the app's CSS, opens it in
 * headless Edge and waits for `window.__fixture` to become "pass" or an error.
 *
 * Pixel checks: the page sets `window.__capture = true`; the runner replaces it
 * with a PNG data URL of the viewport, which the page can draw into a canvas.
 * An optional window.__fixtureDispose releases native owners after the final capture.
 */
export async function runUiFixture<Result = void>(
  name: string,
  source: string,
  options: {
    realRpc?: boolean;
    /** Exercise installed native signal-runtime development guards. */
    development?: boolean;
    virtualTurns?: boolean;
    nativeCompiler?: boolean;
    viewport?: { width: number; height: number };
    timezone?: string;
    sampleHeap?: boolean;
  } = {},
) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), `pig-${name}-ui-`)));
  let passed = false;
  try {
    const entry = join(dir, "fixture.tsx");
    await Bun.write(
      entry,
      `(async()=>{try{${source}
        if(window.__renderError)throw Error(window.__renderError);
        window.__fixture='pass';}catch(error){window.__fixture=String(error?.stack??error)+(window.__renderError?'\\nRender error: '+window.__renderError:'');}})();`,
    );
    const cssFiles = new Set<string>();
    const compiled = await Bun.build({
      entrypoints: [entry],
      target: "browser",
      format: "esm",
      minify: true,
      ...(options.development ? { conditions: ["development"] } : {}),
      define: {
        "process.env.NODE_ENV": JSON.stringify(
          options.development ? "development" : "production",
        ),
        __VIRTUAL_TURNS__: String(
          options.virtualTurns ?? process.env.VITE_VIRTUAL_TURNS !== "0",
        ),
      },
      plugins: [
        ...(options.nativeCompiler
          ? [
              {
                name: "production-solid-transform",
                setup(builder: Bun.PluginBuilder) {
                  const require = createRequire(import.meta.url);
                  const compiler = createRequire(
                    require.resolve("vite-plugin-solid"),
                  )("@solidjs/compiler");
                  builder.onLoad({ filter: /\.tsx$/ }, async ({ path }) => ({
                    loader: "ts",
                    contents: compiler.transform(await Bun.file(path).text(), {
                      filename: path,
                      generate: "dom",
                      moduleName: "@solidjs/web",
                      ...solidOptions,
                    }).code,
                  }));
                },
              },
            ]
          : []),
        solidBunPlugin(),
        await renderWorkerFixturePlugin(),
        {
          name: "isolated-host",
          setup(b) {
            if (options.realRpc) {
              b.onLoad(
                { filter: /[\\/]mainview[\\/]rpc-transport\.ts$/ },
                () => ({
                  loader: "js",
                  contents: `export function createRendererRpc(handlers) {
                    window.__rpcHandlers = handlers;
                    return {
                      request: new Proxy({}, {get: (_, method) => async params => {
                        if (!window.__requests?.[method]) throw Error('Unmocked RPC: ' + String(method));
                        return window.__requests[method](params);
                      }}),
                      send: new Proxy({}, {get: (_, method) => params => window.__messages?.[method]?.(params)}),
                    };
                }`,
                }),
              );
            }
            b.onLoad({ filter: /\.css$/ }, ({ path }) => {
              cssFiles.add(path);
              return { loader: "js", contents: "" };
            });
            if (!options.realRpc)
              b.onLoad({ filter: /[\\/]mainview[\\/]rpc\.ts$/ }, () => ({
                loader: "ts",
                contents: rpcStub,
              }));
          },
        },
      ],
    });
    if (!compiled.success)
      throw new Error(compiled.logs.map(String).join("\n"));
    await Bun.write(join(dir, "fixture.js"), await compiled.outputs[0].text());
    if (!cssFiles.size) await Bun.write(join(dir, "fixture.css"), "");
    else {
      const css = join(dir, "source.css");
      await Bun.write(
        css,
        [...cssFiles]
          .map(
            (path) => `@import ${JSON.stringify(path.replaceAll("\\", "/"))};`,
          )
          .join("\n"),
      );
      const styles = await build({
        configFile: false,
        root: dir,
        logLevel: "silent",
        plugins: [tailwindcss()],
        build: {
          write: false,
          assetsInlineLimit: Infinity,
          rollupOptions: { input: css },
        },
      });
      if (Array.isArray(styles) || !("output" in styles))
        throw new Error("Invalid stylesheet build");
      const asset = styles.output.find(
        (a) => a.type === "asset" && a.fileName.endsWith(".css"),
      );
      if (asset?.type !== "asset") throw new Error("Missing stylesheet");
      await Bun.write(join(dir, "fixture.css"), asset.source);
    }
    const html = join(dir, "index.html");
    await Bun.write(
      html,
      `<!doctype html><meta charset="utf-8"><script>${fixtureErrorBootstrap}</script><link rel="stylesheet" href="fixture.css"><div id="root"></div><script type="module" src="fixture.js"></script>`,
    );
    const browser = await fixtureBrowser(
      fixtureEdge,
      dir,
      pathToFileURL(html).href,
      options.viewport,
      options.timezone,
    );
    try {
      const heaps: Record<
        string,
        { usedSize: number; backingStorageSize?: number }
      > = {};
      let result: string | undefined;
      // A deadline, not a tick count: slow CI runners take ~30s for the
      // animation fixtures before the page reports.
      const deadline = Date.now() + 120_000;
      while (!result && Date.now() < deadline) {
        const state = await browser.evaluate<{
          result?: string;
          capture: boolean;
          heap?: string;
          input?: {
            method:
              | "Input.dispatchMouseEvent"
              | "Input.insertText"
              | "Input.dispatchKeyEvent";
            params: Record<string, unknown>;
          };
        }>(
          "({result:window.__fixture,capture:window.__capture===true,input:window.__fixtureInput,heap:window.__fixtureHeap})",
        );
        result = state.result;
        if (options.sampleHeap && state.heap) {
          await browser.command("HeapProfiler.collectGarbage");
          heaps[state.heap] = await browser.command("Runtime.getHeapUsage");
          await browser.evaluate("delete window.__fixtureHeap");
        }
        if (state.input) {
          await browser.command(state.input.method, state.input.params);
          await browser.evaluate("delete window.__fixtureInput");
        }
        if (state.capture) {
          const png = (await browser.screenshot()).toString("base64");
          await browser.evaluate(
            `window.__capture=${JSON.stringify(`data:image/png;base64,${png}`)}`,
          );
        } else if (!result) await Bun.sleep(25);
      }
      await Bun.write(join(dir, "fixture.png"), await browser.screenshot());
      if (result !== "pass") {
        await Bun.write(
          join(dir, "failure.json"),
          JSON.stringify(
            await browser.evaluate(
              "window.__fixtureFailure ?? {metrics:window.__fixtureMetrics}",
            ),
          ),
        );
        throw new Error(result ?? "fixture did not finish");
      }
      const metrics = await browser.evaluate("window.__fixtureMetrics ?? null");
      if (metrics) console.info(`${name} metrics:`, JSON.stringify(metrics));
      if (options.sampleHeap)
        console.info("%s heap (bytes): %s", name, JSON.stringify(heaps));
      const output = await browser.evaluate<Result>("window.__fixtureResult");
      passed = true;
      return output;
    } finally {
      try {
        await browser.evaluate("window.__fixtureDispose?.()");
      } finally {
        await browser.close();
      }
    }
  } finally {
    if (passed && !process.env.PIG_KEEP_UI_FIXTURE)
      await rm(dir, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 200,
      }).catch(() => {});
    else console.error(`${name} rendering fixture retained: ${dir}`);
  }
}

/** Page-side helpers shared by fixtures (inlined into the fixture source). */
export const fixtureHelpers = `
const check=(ok,message)=>{if(!ok)throw Error(message)};
const wait=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
const until=async(predicate,message)=>{const end=performance.now()+4000;while(!predicate()){check(performance.now()<end,message);await wait();}};
const captureImage=async()=>{window.__capture=true;await until(()=>typeof window.__capture==='string','screenshot capture');
  const image=new Image();image.src=window.__capture;delete window.__capture;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);return ctx.getImageData(0,0,image.width,image.height);};
/** Viewport pixels via the runner's screenshot; returns (x,y)=>[r,g,b,a]. */
const capturePixels=async()=>{const {data,width}=await captureImage();
  return (x,y)=>{const i=(Math.round(y)*width+Math.round(x))*4;return [data[i],data[i+1],data[i+2],data[i+3]];};};
/** Standard deviation of luminance along a horizontal line. */
const lineDeviation=(pixel,x,y,width)=>{const values=[];for(let i=0;i<width;i++){const [r,g,b]=pixel(x+i,y);values.push(0.2126*r+0.7152*g+0.0722*b);}
  const mean=values.reduce((a,b)=>a+b,0)/values.length;return Math.sqrt(values.reduce((a,v)=>a+(v-mean)**2,0)/values.length);};
`;
