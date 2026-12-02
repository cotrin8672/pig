import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import solid from "vite-plugin-solid";
import { solidOptions } from "./scripts/solid-options";
import { workerPlugins } from "./scripts/worker-build";

export default defineConfig({
  define: { __VIRTUAL_TURNS__: process.env.VITE_VIRTUAL_TURNS !== "0" },
  plugins: [
    solid({ solid: solidOptions }),
    tailwindcss(),
    {
      name: "native-ui-runtime",
      generateBundle() {
        const react = [...this.getModuleIds()].filter((id) =>
          /\/node_modules\/(?:react|react-dom)\//.test(
            id.replaceAll("\\", "/"),
          ),
        );
        if (react.length)
          this.error(
            `React runtime imported by the native UI:\n${react.join("\n")}`,
          );
      },
    },
  ],
  root: fileURLToPath(new URL("./src/mainview", import.meta.url)),
  base: "./",
  worker: { plugins: workerPlugins },
  build: {
    outDir: "../../build/tauri-webview",
    emptyOutDir: true,
  },
});
