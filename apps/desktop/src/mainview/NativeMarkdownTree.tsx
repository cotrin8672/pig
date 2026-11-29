import {
  dynamic,
  isServer,
  type JSX,
  MathMLElements,
  SVGElements,
} from "@solidjs/web";
import type { Element, Root, RootContent } from "hast";
import {
  createMemo,
  createRenderEffect,
  For,
  Match,
  Show,
  Switch,
  untrack,
} from "solid-js";
import { hastAttributes } from "./hast-attributes";
import { updateSyntaxText } from "./syntax-text";

export type ExtraProps = { node?: Element };
type NormalizedProps = {
  class?: string;
  href?: string;
  src?: string;
  alt?: string;
  id?: string;
};
export type Components = {
  [K in keyof JSX.IntrinsicElements]?: (
    props: Omit<JSX.IntrinsicElements[K], keyof NormalizedProps> &
      NormalizedProps &
      ExtraProps,
  ) => JSX.Element;
};
type Shared = { components?: Components; namespace?: string };
type RuntimeComponent = (
  props: ExtraProps & { children?: JSX.Element; [key: string]: unknown },
) => JSX.Element;
const HTML = "http://www.w3.org/1999/xhtml";
const SVG = "http://www.w3.org/2000/svg";
const MATH = "http://www.w3.org/1998/Math/MathML";

/** Keep the actual Text and edit only its changed interval. */
export function MarkdownText(props: { value: string }): JSX.Element {
  if (isServer) return <>{props.value}</>;
  const node = document.createTextNode("");
  createRenderEffect(
    () => props.value,
    (value) => updateSyntaxText(node, value),
  );
  return node;
}

function siblingSlots(nodes: readonly RootContent[]) {
  const counts = new Map<string, number>();
  return nodes.map((node) => {
    const kind =
      node.type === "element" ? `element:${node.tagName}` : node.type;
    const index = counts.get(kind) ?? 0;
    counts.set(kind, index + 1);
    return { key: `${kind}:${index}`, node };
  });
}

function HastChildren(props: Shared & { nodes: readonly RootContent[] }) {
  const slots = createMemo(() => siblingSlots(props.nodes));
  return (
    <For each={slots()} keyed={(slot) => slot.key}>
      {(slot) => (
        <HastNode
          node={slot().node}
          components={props.components}
          namespace={props.namespace}
        />
      )}
    </For>
  );
}

function HastNode(props: Shared & { node: RootContent }) {
  return (
    <Switch>
      <Match when={props.node.type === "text" ? props.node : undefined}>
        {(node) => <MarkdownText value={node().value} />}
      </Match>
      <Match when={props.node.type === "element" ? props.node : undefined}>
        {(node) => (
          <HastElement
            node={node()}
            components={props.components}
            namespace={props.namespace}
          />
        )}
      </Match>
    </Switch>
  );
}

function HastElement(props: Shared & { node: Element }) {
  const namespace = createMemo(() =>
    props.node.tagName === "svg"
      ? SVG
      : props.node.tagName === "math"
        ? MATH
        : (props.namespace ?? HTML),
  );
  const attributes = createMemo(() =>
    hastAttributes(props.node, namespace() === SVG),
  );
  const custom = createMemo(
    () =>
      props.components?.[props.node.tagName as keyof Components] as
        | RuntimeComponent
        | undefined,
  );
  const Custom = dynamic(custom);
  const Tag = dynamic(() => props.node.tagName);
  const xmlns = createMemo(() => {
    const explicit = attributes().xmlns;
    if (typeof explicit === "string") return explicit;
    const tag = props.node.tagName;
    const inferred = SVGElements.has(tag)
      ? SVG
      : MathMLElements.has(tag)
        ? MATH
        : HTML;
    return namespace() === inferred ? undefined : namespace();
  });
  // Sibling slots keep tags stable; only code needs a primitive child memo.
  const codeLiteral = untrack(() => props.node.tagName === "code")
    ? createMemo(
        () => {
          const children = props.node.children,
            first = children[0];
          return children.length === 1 && first?.type === "text"
            ? first.value
            : undefined;
        },
        { lazy: true },
      )
    : () => undefined;
  // Resolve children inside custom link contexts, not before their creation.
  const contents = (literalCode = false): JSX.Element => {
    const literal = literalCode ? codeLiteral() : undefined;
    if (literal !== undefined) return literal;
    return (
      <HastChildren
        nodes={props.node.children}
        components={props.components}
        namespace={props.node.tagName === "foreignObject" ? HTML : namespace()}
      />
    );
  };
  return (
    <Show
      when={custom()}
      fallback={
        <Tag {...attributes()} xmlns={xmlns()}>
          {contents()}
        </Tag>
      }
    >
      <Custom {...attributes()} node={props.node}>
        {contents(true)}
      </Custom>
    </Show>
  );
}

export function NativeMarkdownTree(props: {
  tree: Root;
  components?: Components;
}) {
  return (
    <HastChildren
      nodes={props.tree.children}
      components={props.components}
      namespace={HTML}
    />
  );
}
