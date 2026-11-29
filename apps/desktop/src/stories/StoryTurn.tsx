import type { JSX } from "@solidjs/web";

export function StoryTurn(props: {
  speaker?: "assistant" | "user";
  children: JSX.Element;
}) {
  return (
    <div class="response-turn">
      <article class={`message ${props.speaker ?? "assistant"}`}>
        {props.children}
      </article>
    </div>
  );
}
