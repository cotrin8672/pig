import "./indicator-dot.css";

type State =
  | "idle"
  | "running"
  | "completed"
  | "waiting"
  | "failed"
  | "unread"
  | "connected"
  | "offline";

/** Omit label when the surrounding control already announces the state. */
export function IndicatorDot(props: {
  state: State;
  label?: string;
  class?: string;
}) {
  const face = () =>
    props.state === "unread"
      ? "notification-unread-dot"
      : props.state === "connected" || props.state === "offline"
        ? `connection-dot ${props.state}`
        : `session-dot ${props.state}`;
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: A label sets role=img; an unlabelled dot is aria-hidden.
    <span
      class={props.class ? `${face()} ${props.class}` : face()}
      role={props.label ? "img" : undefined}
      aria-label={props.label || undefined}
      aria-hidden={props.label ? undefined : "true"}
    />
  );
}
