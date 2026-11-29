import "./keycap.css";

const arrows: Readonly<Record<string, string>> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
};
export function Keycap(props: { children: string }) {
  return (
    <kbd class="ui-keycap">
      {Object.hasOwn(arrows, props.children)
        ? arrows[props.children]
        : props.children}
    </kbd>
  );
}
