export const CODEX_SUBAGENT_COMPLETION = "pi-codex-subagent-completion";
export const ARCHIMEDES_SESSION_NAME = "@pi-archimedes/session-name";

/** pi packages verified with pig. `verified` is the version tested with pig, not a pin. */
export const SUPPORTED_EXTENSIONS: readonly {
  name: string;
  verified: string;
  description: string;
}[] = [
  {
    name: "pig-subagent",
    verified: "1.2.0",
    description:
      "Runs read-only subagents in separate conversations, with progress shown in pig.",
  },
  {
    name: "pi-ask-user",
    verified: "0.17.2",
    description:
      "Collects choices and free-text answers through pig's native question panel.",
  },
  {
    name: "pi-schedule-prompt",
    verified: "0.5.1",
    description:
      "Schedules one-shot and recurring prompts while the session is open, with schedules shown in pig.",
  },
  {
    name: ARCHIMEDES_SESSION_NAME,
    verified: "2.15.0",
    description:
      "Automatically names chats from the first exchange, with a title model picker in pig's settings.",
  },
  {
    name: "pi-lens",
    verified: "4.5.1",
    description:
      "Adds code diagnostics, symbol navigation, and structural search and replacement, with result previews in pig.",
  },
  {
    name: "context-mode",
    verified: "2.2.1",
    description:
      "Saves context through sandboxed code execution, full-text search, and session continuity.",
  },
  {
    name: "pi-codex-search",
    verified: "0.1.6",
    description:
      "Searches the web using your existing Codex subscription login, with source links shown in pig.",
  },
  {
    name: "pi-web-access",
    verified: "0.48.0",
    description:
      "Adds web search and content retrieval, with source links shown in pig.",
  },
  {
    name: "pi-codex-tools",
    verified: "0.4.2",
    description:
      "Adds Codex-style apply_patch editing for OpenAI models that support grammar-based tools.",
  },
  {
    name: "@dietrichgebert/ponytail",
    verified: "5.3.3",
    description:
      "Adds coding guidance and review skills that favor code reuse and minimal changes.",
  },
  {
    name: "@izhimu/pi-rtk",
    verified: "0.2.0",
    description:
      "Rewrites supported shell commands through RTK to reduce model-facing output, requiring RTK on PATH.",
  },
];

export function supportedExtension(name: string) {
  return SUPPORTED_EXTENSIONS.find((pkg) => pkg.name === name);
}
