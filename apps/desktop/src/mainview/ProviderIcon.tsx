// SVG artwork: LobeHub Icons (MIT); see licenses/lobehub-icons.txt.
import azure from "@lobehub/icons-static-svg/icons/azure-color.svg?raw";
import baseten from "@lobehub/icons-static-svg/icons/baseten.svg?raw";
import bedrock from "@lobehub/icons-static-svg/icons/bedrock-color.svg?raw";
import cerebras from "@lobehub/icons-static-svg/icons/cerebras-color.svg?raw";
import claude from "@lobehub/icons-static-svg/icons/claude-color.svg?raw";
import cloudflare from "@lobehub/icons-static-svg/icons/cloudflare-color.svg?raw";
import deepseek from "@lobehub/icons-static-svg/icons/deepseek-color.svg?raw";
import fireworks from "@lobehub/icons-static-svg/icons/fireworks-color.svg?raw";
import githubCopilot from "@lobehub/icons-static-svg/icons/githubcopilot.svg?raw";
import google from "@lobehub/icons-static-svg/icons/google-color.svg?raw";
import groq from "@lobehub/icons-static-svg/icons/groq.svg?raw";
import huggingFace from "@lobehub/icons-static-svg/icons/huggingface-color.svg?raw";
import kimi from "@lobehub/icons-static-svg/icons/kimi-color.svg?raw";
import ling from "@lobehub/icons-static-svg/icons/ling-color.svg?raw";
import meta from "@lobehub/icons-static-svg/icons/meta-color.svg?raw";
import minimax from "@lobehub/icons-static-svg/icons/minimax-color.svg?raw";
import mistral from "@lobehub/icons-static-svg/icons/mistral-color.svg?raw";
import moonshot from "@lobehub/icons-static-svg/icons/moonshot.svg?raw";
import nvidia from "@lobehub/icons-static-svg/icons/nvidia-color.svg?raw";
import openai from "@lobehub/icons-static-svg/icons/openai.svg?raw";
import opencode from "@lobehub/icons-static-svg/icons/opencode.svg?raw";
import openrouter from "@lobehub/icons-static-svg/icons/openrouter.svg?raw";
import qwen from "@lobehub/icons-static-svg/icons/qwen-color.svg?raw";
import together from "@lobehub/icons-static-svg/icons/together-color.svg?raw";
import typesafe from "@lobehub/icons-static-svg/icons/typesafeai.svg?raw";
import vercel from "@lobehub/icons-static-svg/icons/vercel.svg?raw";
import vertexAI from "@lobehub/icons-static-svg/icons/vertexai-color.svg?raw";
import xai from "@lobehub/icons-static-svg/icons/xai.svg?raw";
import xiaomi from "@lobehub/icons-static-svg/icons/xiaomimimo.svg?raw";
import zai from "@lobehub/icons-static-svg/icons/zai.svg?raw";
import Box from "@lucide/solid/icons/box";
import { Dynamic } from "@solidjs/web";
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";
import { createMemo, createUniqueId, Show } from "solid-js";
import { hastAttributes } from "./hast-attributes";
import "./provider-icon.css";

function providerSvg(markup: string) {
  const root = fromHtmlIsomorphic(markup, { fragment: true }).children[0];
  if (root?.type !== "element" || root.tagName !== "svg")
    throw new Error("Invalid provider SVG asset");
  const attributes = hastAttributes(root, true);
  const body = markup.slice(
    markup.indexOf(">") + 1,
    markup.lastIndexOf("</svg>"),
  );
  return (props: { size?: number | string }) => {
    const suffix = createUniqueId();
    const contents = body
      .replaceAll(/id="([^"]+)"/g, (_, id) => `id="${id}-${suffix}"`)
      .replaceAll(/url\(#([^)]+)\)/g, (_, id) => `url(#${id}-${suffix})`);
    return (
      // biome-ignore lint/a11y/noSvgWithoutTitle: The trusted SVG body includes its original title.
      <svg
        {...attributes}
        width={props.size ?? "1em"}
        height={props.size ?? "1em"}
        aria-hidden="true"
        innerHTML={contents}
      />
    );
  };
}

// Keys match a provider id exactly or as a prefix before "-" (regional/plan variants).
// Order matters: "google-vertex" must precede "google".
const icons: [string, ReturnType<typeof providerSvg>][] = [
  ["amazon-bedrock", providerSvg(bedrock)],
  ["ant-ling", providerSvg(ling)],
  ["anthropic", providerSvg(claude)],
  ["azure", providerSvg(azure)],
  ["baseten", providerSvg(baseten)],
  ["cerebras", providerSvg(cerebras)],
  ["cloudflare", providerSvg(cloudflare)],
  ["deepseek", providerSvg(deepseek)],
  ["fireworks", providerSvg(fireworks)],
  ["github-copilot", providerSvg(githubCopilot)],
  ["google-vertex", providerSvg(vertexAI)],
  ["google", providerSvg(google)],
  ["groq", providerSvg(groq)],
  ["huggingface", providerSvg(huggingFace)],
  ["kimi", providerSvg(kimi)],
  ["meta", providerSvg(meta)],
  ["minimax", providerSvg(minimax)],
  ["mistral", providerSvg(mistral)],
  ["moonshotai", providerSvg(moonshot)],
  ["nvidia", providerSvg(nvidia)],
  ["openai", providerSvg(openai)],
  ["opencode", providerSvg(opencode)],
  ["openrouter", providerSvg(openrouter)],
  ["qwen", providerSvg(qwen)],
  ["together", providerSvg(together)],
  ["typesafe", providerSvg(typesafe)],
  ["vercel", providerSvg(vercel)],
  ["xai", providerSvg(xai)],
  ["xiaomi", providerSvg(xiaomi)],
  ["zai", providerSvg(zai)],
];
export function ProviderIcon(props: {
  provider: string;
  size?: number;
  /** Account colour slot (`accountColorSlot`): a pale disc behind the brand icon. */
  accountColor?: string;
}) {
  const Icon = createMemo(
    () =>
      icons.find(
        ([key]) =>
          props.provider === key || props.provider.startsWith(`${key}-`),
      )?.[1],
  );
  const icon = () => (
    <Dynamic
      component={Icon() ?? Box}
      size={props.size ?? 24}
      aria-hidden="true"
      class={Icon() ? undefined : "provider-fallback-icon"}
    />
  );
  return (
    <Show when={props.accountColor} fallback={icon()}>
      {(color) => (
        <span class="provider-account-mark" data-pc-color={color()}>
          {icon()}
        </span>
      )}
    </Show>
  );
}
export const providerIconIds = icons.map(([id]) => id);
