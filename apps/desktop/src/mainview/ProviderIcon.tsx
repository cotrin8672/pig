/** @jsxImportSource @solidjs/web */
import { Dynamic } from "@solidjs/web";
import { createMemo, merge } from "solid-js";
import { Box } from "./lucide";
import {
  AntLing,
  Azure,
  Baseten,
  Bedrock,
  Cerebras,
  Claude,
  Cloudflare,
  DeepSeek,
  Fireworks,
  GithubCopilot,
  Google,
  Groq,
  HuggingFace,
  Kimi,
  Meta,
  Minimax,
  Mistral,
  Moonshot,
  Nvidia,
  OpenAI,
  OpenCode,
  OpenRouter,
  Qwen,
  Together,
  TypeSafe,
  Vercel,
  VertexAI,
  XAI,
  Xiaomi,
  ZAI,
} from "./provider-icons";
import "./provider-icon.css";

// Keys match a provider id exactly or as a prefix before "-" (regional/plan variants).
// Order matters: "google-vertex" must precede "google".
const icons: [string, typeof OpenAI][] = [
  ["amazon-bedrock", Bedrock],
  ["ant-ling", AntLing],
  ["anthropic", Claude],
  ["azure", Azure],
  ["baseten", Baseten],
  ["cerebras", Cerebras],
  ["cloudflare", Cloudflare],
  ["deepseek", DeepSeek],
  ["fireworks", Fireworks],
  ["github-copilot", GithubCopilot],
  ["google-vertex", VertexAI],
  ["google", Google],
  ["groq", Groq],
  ["huggingface", HuggingFace],
  ["kimi", Kimi],
  ["meta", Meta],
  ["minimax", Minimax],
  ["mistral", Mistral],
  ["moonshotai", Moonshot],
  ["nvidia", Nvidia],
  ["openai", OpenAI],
  ["opencode", OpenCode],
  ["openrouter", OpenRouter],
  ["qwen", Qwen],
  ["together", Together],
  ["typesafe", TypeSafe],
  ["vercel", Vercel],
  ["xai", XAI],
  ["xiaomi", Xiaomi],
  ["zai", ZAI],
];
export function ProviderIcon(_props: {
  provider: string;
  size?: number;
  /** Account colour slot (`accountColorSlot`): a pale disc behind the brand icon. */
  accountColor?: string;
}) {
  _props = merge(
    {
      size: 24,
    },
    _props,
  );
  const Icon = createMemo(
    () =>
      icons.find(
        ([key]) =>
          _props.provider === key || _props.provider.startsWith(`${key}-`),
      )?.[1],
  );
  const icon = () => (
    <>
      {Icon() ? (
        <Dynamic component={Icon()} size={_props.size} aria-hidden="true" />
      ) : (
        <Box
          size={_props.size}
          aria-hidden="true"
          class="provider-fallback-icon"
        />
      )}
    </>
  );
  return (
    <>
      {_props.accountColor ? (
        <span class="provider-account-mark" data-pc-color={_props.accountColor}>
          {icon()}
        </span>
      ) : (
        icon()
      )}
    </>
  );
}
export const providerIconIds = icons.map(([id]) => id);
