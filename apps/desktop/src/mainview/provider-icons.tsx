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
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";
import { createUniqueId } from "solid-js";
import { hastAttributes } from "./hast-attributes";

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

export const Azure = providerSvg(azure);
export const Baseten = providerSvg(baseten);
export const Bedrock = providerSvg(bedrock);
export const Cerebras = providerSvg(cerebras);
export const Claude = providerSvg(claude);
export const Cloudflare = providerSvg(cloudflare);
export const DeepSeek = providerSvg(deepseek);
export const Fireworks = providerSvg(fireworks);
export const GithubCopilot = providerSvg(githubCopilot);
export const Google = providerSvg(google);
export const Groq = providerSvg(groq);
export const HuggingFace = providerSvg(huggingFace);
export const Kimi = providerSvg(kimi);
export const AntLing = providerSvg(ling);
export const Meta = providerSvg(meta);
export const Minimax = providerSvg(minimax);
export const Mistral = providerSvg(mistral);
export const Moonshot = providerSvg(moonshot);
export const Nvidia = providerSvg(nvidia);
export const OpenAI = providerSvg(openai);
export const OpenCode = providerSvg(opencode);
export const OpenRouter = providerSvg(openrouter);
export const Qwen = providerSvg(qwen);
export const Together = providerSvg(together);
export const TypeSafe = providerSvg(typesafe);
export const Vercel = providerSvg(vercel);
export const VertexAI = providerSvg(vertexAI);
export const XAI = providerSvg(xai);
export const Xiaomi = providerSvg(xiaomi);
export const ZAI = providerSvg(zai);
