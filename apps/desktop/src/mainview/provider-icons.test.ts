import { expect, test } from "bun:test";
import { createComponent, renderToString } from "@solidjs/web";
import type { Root, RootContent } from "hast";
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";
import reference from "./fixtures/provider-icons-reference.json";
import { ProviderIcon } from "./ProviderIcon";

// [reference name, provider id, upstream component, variant]
const cases: readonly [string, string, string, "Color" | "Mono"][] = [
  ["Azure", "azure", "Azure", "Color"],
  ["Baseten", "baseten", "Baseten", "Mono"],
  ["Bedrock", "amazon-bedrock", "Bedrock", "Color"],
  ["Cerebras", "cerebras", "Cerebras", "Color"],
  ["Claude", "anthropic", "Claude", "Color"],
  ["Cloudflare", "cloudflare", "Cloudflare", "Color"],
  ["DeepSeek", "deepseek", "DeepSeek", "Color"],
  ["Fireworks", "fireworks", "Fireworks", "Color"],
  ["GithubCopilot", "github-copilot", "GithubCopilot", "Mono"],
  ["Google", "google", "Google", "Color"],
  ["Groq", "groq", "Groq", "Mono"],
  ["HuggingFace", "huggingface", "HuggingFace", "Color"],
  ["Kimi", "kimi", "Kimi", "Color"],
  ["AntLing", "ant-ling", "Ling", "Color"],
  ["Meta", "meta", "Meta", "Color"],
  ["Minimax", "minimax", "Minimax", "Color"],
  ["Mistral", "mistral", "Mistral", "Color"],
  ["Moonshot", "moonshotai", "Moonshot", "Mono"],
  ["Nvidia", "nvidia", "Nvidia", "Color"],
  ["OpenAI", "openai", "OpenAI", "Mono"],
  ["OpenCode", "opencode", "OpenCode", "Mono"],
  ["OpenRouter", "openrouter", "OpenRouter", "Mono"],
  ["Qwen", "qwen", "Qwen", "Color"],
  ["Together", "together", "Together", "Color"],
  ["TypeSafe", "typesafe", "TypeSafeAI", "Mono"],
  ["Vercel", "vercel", "Vercel", "Mono"],
  ["VertexAI", "google-vertex", "VertexAI", "Color"],
  ["XAI", "xai", "XAI", "Mono"],
  ["Xiaomi", "xiaomi", "XiaomiMiMo", "Mono"],
  ["ZAI", "zai", "ZAI", "Mono"],
];
const referenceMarkup: Record<string, string> = reference.markup;

function normalized(markup: string) {
  const tree = fromHtmlIsomorphic(markup, { fragment: true });
  const ids = new Map<string, string>();
  function visit(node: Root | RootContent, apply = false) {
    delete node.position;
    if (node.type === "element") {
      const id = node.properties.id;
      if (!apply && typeof id === "string") ids.set(id, `gradient-${ids.size}`);
      if (apply)
        for (const [key, value] of Object.entries(node.properties))
          if (typeof value === "string") {
            let text = key === "id" ? (ids.get(value) ?? value) : value;
            for (const [id, replacement] of ids)
              text = text.replaceAll(`url(#${id})`, `url(#${replacement})`);
            node.properties[key] = text;
          }
    }
    if ("children" in node)
      for (const child of node.children) visit(child, apply);
  }
  visit(tree);
  visit(tree, true);
  return tree;
}

test("all native provider SVGs retain the exact reference geometry, paint, title and accessibility", async () => {
  for (const [name, provider] of cases) {
    for (const size of [14, 24]) {
      const actual = renderToString(() =>
        createComponent(ProviderIcon, { provider, size }),
      );
      const expected = referenceMarkup[`${name}:${size}`];
      if (!expected)
        throw new Error(`Missing provider reference: ${name}:${size}`);
      expect(normalized(actual)).toEqual(normalized(expected));
    }
  }
});

test("provider gradients are scoped to each icon instance", () => {
  const markup = renderToString(() => [
    createComponent(ProviderIcon, { provider: "azure", size: 14 }),
    createComponent(ProviderIcon, { provider: "azure", size: 24 }),
    createComponent(ProviderIcon, { provider: "amazon-bedrock", size: 14 }),
  ]);
  const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
  expect(ids.length).toBeGreaterThan(0);
  expect(new Set(ids).size).toBe(ids.length);
  for (const [, id] of markup.matchAll(/url\(#([^)]+)\)/g))
    expect(ids).toContain(id);
});
