import { expect, test } from "bun:test";
import { createComponent, renderToString } from "@solidjs/web";
import type { Root, RootContent } from "hast";
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";
import reference from "./fixtures/provider-icons-reference.json";
import * as native from "./provider-icons";

const cases: readonly [keyof typeof native, string, "Color" | "Mono"][] = [
  ["Azure", "Azure", "Color"],
  ["Baseten", "Baseten", "Mono"],
  ["Bedrock", "Bedrock", "Color"],
  ["Cerebras", "Cerebras", "Color"],
  ["Claude", "Claude", "Color"],
  ["Cloudflare", "Cloudflare", "Color"],
  ["DeepSeek", "DeepSeek", "Color"],
  ["Fireworks", "Fireworks", "Color"],
  ["GithubCopilot", "GithubCopilot", "Mono"],
  ["Google", "Google", "Color"],
  ["Groq", "Groq", "Mono"],
  ["HuggingFace", "HuggingFace", "Color"],
  ["Kimi", "Kimi", "Color"],
  ["AntLing", "Ling", "Color"],
  ["Meta", "Meta", "Color"],
  ["Minimax", "Minimax", "Color"],
  ["Mistral", "Mistral", "Color"],
  ["Moonshot", "Moonshot", "Mono"],
  ["Nvidia", "Nvidia", "Color"],
  ["OpenAI", "OpenAI", "Mono"],
  ["OpenCode", "OpenCode", "Mono"],
  ["OpenRouter", "OpenRouter", "Mono"],
  ["Qwen", "Qwen", "Color"],
  ["Together", "Together", "Color"],
  ["TypeSafe", "TypeSafeAI", "Mono"],
  ["Vercel", "Vercel", "Mono"],
  ["VertexAI", "VertexAI", "Color"],
  ["XAI", "XAI", "Mono"],
  ["Xiaomi", "XiaomiMiMo", "Mono"],
  ["ZAI", "ZAI", "Mono"],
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
  for (const [name] of cases) {
    for (const size of [14, 24]) {
      const actual = renderToString(() =>
        createComponent(native[name], { size }),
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
    createComponent(native.Azure, { size: 14 }),
    createComponent(native.Azure, { size: 24 }),
    createComponent(native.Bedrock, { size: 14 }),
  ]);
  const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
  expect(ids.length).toBeGreaterThan(0);
  expect(new Set(ids).size).toBe(ids.length);
  for (const [, id] of markup.matchAll(/url\(#([^)]+)\)/g))
    expect(ids).toContain(id);
});
