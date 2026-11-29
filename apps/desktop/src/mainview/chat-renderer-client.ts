/** @jsxImportSource @solidjs/web */
import * as rendererApi from "@pig/chat-renderers";
import * as webRuntime from "@solidjs/web";
import * as solidRuntime from "solid-js";
import * as solidInternalRuntime from "solid-js/internal";
import {
  installChatRenderers,
  rendererLoadError,
  rendererSnapshot,
} from "./chat-renderer-registry";

const nativeRuntime = Object.freeze({
  solid: solidRuntime,
  solidInternal: solidInternalRuntime,
  web: webRuntime,
  api: rendererApi,
});
type Bundle = {
  file: string;
  source: string | null;
  error?: string;
};
let request = 0;
let lastSource: string | null | undefined;
async function importRendererModule(source: string): Promise<{
  default: unknown;
}> {
  Object.assign(globalThis, {
    [Symbol.for("pig.chat-renderers")]: nativeRuntime,
  });
  const url = URL.createObjectURL(
    new Blob([source], {
      type: "text/javascript",
    }),
  );
  try {
    return await import(/* @vite-ignore */ url);
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** Failed or stale reloads leave the last working renderer set installed. */
export async function reloadChatRenderers(
  fetchBundle: () => Promise<Bundle>,
  loadModule = importRendererModule,
): Promise<boolean> {
  const revision = ++request;
  let file = "";
  try {
    const bundle = await fetchBundle();
    if (revision !== request) return false;
    file = bundle.file;
    if (bundle.error) throw new Error(bundle.error);
    if (bundle.source !== null && bundle.source === lastSource) {
      installChatRenderers(rendererSnapshot().renderers, file);
      return true;
    }
    const value =
      bundle.source === null ? [] : (await loadModule(bundle.source)).default;
    if (revision !== request) return false;
    installChatRenderers(value, file);
    lastSource = bundle.source;
    return true;
  } catch (error) {
    if (revision === request) rendererLoadError(file, error);
    return false;
  }
}
