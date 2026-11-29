import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "./solid/types";

export default {
  stories: ["../src/stories/**/*.stories.tsx"],
  framework: {
    name: fileURLToPath(new URL("./solid", import.meta.url)),
    options: {},
  },
} satisfies StorybookConfig;
