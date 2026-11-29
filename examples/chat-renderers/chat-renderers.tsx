import {
  type ChatRendererProps,
  defineChatRenderers,
} from "@pig/chat-renderers";
import { createMemo, createSignal } from "solid-js";

function LensResult(props: ChatRendererProps<"tool">) {
  const [raw, setRaw] = createSignal(false);
  const details = createMemo(() => {
    const result = props.data.state?.result;
    return result && typeof result === "object" && "details" in result
      ? result.details
      : result;
  });
  return (
    <section
      style={{
        padding: "12px",
        border: "1px solid var(--ds-border-strong)",
        "border-radius": "var(--radius-md)",
      }}
    >
      <strong>{props.data.call.name}</strong>
      <span>
        {" "}
        ·{" "}
        {props.data.state?.status ??
          (props.data.live ? "running" : "interrupted")}
      </span>
      <pre style={{ "white-space": "pre-wrap", "overflow-wrap": "anywhere" }}>
        {JSON.stringify(details(), null, 2) ?? "Waiting for a result…"}
      </pre>
      <button type="button" onClick={() => setRaw((value) => !value)}>
        {raw() ? "Hide standard view" : "Show standard view"}
      </button>
      {raw() && <props.DefaultRenderer />}
    </section>
  );
}

export default defineChatRenderers([
  {
    id: "lens-result",
    kind: "tool",
    // Replace with the exact registered tool name. Package names need not equal tool names.
    match: (data) => data.call.name === "your-lens-tool-name",
    component: LensResult,
  },
]);
/** @jsxImportSource @solidjs/web */
