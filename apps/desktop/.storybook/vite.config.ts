import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import solid from "vite-plugin-solid";

export default defineConfig({
  plugins: [solid(), tailwindcss()],
  resolve: {
    dedupe: ["solid-js", "@solidjs/web"],
    alias: [
      {
        find: /^\.\/rpc$/,
        replacement: fileURLToPath(
          new URL("../src/stories/browser-rpc.ts", import.meta.url),
        ),
      },
    ],
  },
});
