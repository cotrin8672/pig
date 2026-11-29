import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { solidJsx } from "../scripts/solid-jsx";

export default defineConfig({
  plugins: [solidJsx(), tailwindcss()],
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
