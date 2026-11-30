import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "storybook-solidjs-vite";

export default {
  stories: ["../src/stories/**/*.stories.tsx"],
  framework: {
    name: "storybook-solidjs-vite",
    options: {
      docgen: false,
      builder: {
        viteConfigPath: fileURLToPath(
          new URL("./vite.config.ts", import.meta.url),
        ),
      },
    },
  },
} satisfies StorybookConfig;
