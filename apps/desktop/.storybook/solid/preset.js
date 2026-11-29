const { dirname, resolve } = require("node:path");

exports.core = (configuration = {}) => ({
  ...configuration,
  builder: {
    name: dirname(require.resolve("@storybook/builder-vite/package.json")),
    options: { viteConfigPath: resolve(__dirname, "../vite.config.ts") },
  },
});

exports.previewAnnotations = (entries = []) => [
  ...entries,
  resolve(__dirname, "renderer.tsx"),
];
