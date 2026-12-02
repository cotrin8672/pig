import {
  dynamic,
  isServer,
  type JSX,
  MathMLElements,
  SVGElements,
} from "@solidjs/web";
import type { Element, Root, RootContent, Text } from "hast";
import {
  type Accessor,
  createContext,
  createMemo,
  createRenderEffect,
  For,
  untrack,
  useContext,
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
const MarkdownComponents = createContext<Accessor<Components | undefined>>(
  () => undefined,
);
type Shared = { namespace?: string };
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
      {(slot) => {
        // Slot identity fixes the node kind for this owner's lifetime.
        const type = untrack(slot).node.type;
        if (type === "text")
          return <MarkdownText value={(slot().node as Text).value} />;
        if (type === "element")
          return (
            <HastElement
              node={slot().node as Element}
              namespace={props.namespace}
            />
          );
        return null;
      }}
    </For>
  );
}

function HastElement(props: Shared & { node: Element }) {
  const components = useContext(MarkdownComponents);
  const tag = untrack(() => props.node.tagName);
  const namespace = createMemo(() =>
    tag === "svg" ? SVG : tag === "math" ? MATH : (props.namespace ?? HTML),
  );
  const attributes = createMemo(() =>
    hastAttributes(props.node, namespace() === SVG),
  );
  const custom = createMemo(
    () =>
      components()?.[props.node.tagName as keyof Components] as
        | RuntimeComponent
        | undefined,
  );
  const Tag = dynamic(() => custom() ?? tag);
  const xmlns = createMemo(() => {
    const explicit = attributes().xmlns;
    if (typeof explicit === "string") return explicit;
    const inferred = SVGElements.has(tag)
      ? SVG
      : MathMLElements.has(tag)
        ? MATH
        : HTML;
    return namespace() === inferred ? undefined : namespace();
  });
  // Sibling slots keep tags stable; only code needs a primitive child memo.
  const codeLiteral =
    tag === "code"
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
        namespace={tag === "foreignObject" ? HTML : namespace()}
      />
    );
  };
  return (
    <Tag
      {...attributes()}
      {...(custom() ? { node: props.node } : { xmlns: xmlns() })}
    >
      {contents(!!custom())}
    </Tag>
  );
}

export function NativeMarkdownTree(props: {
  tree: Root;
  components?: Components;
}) {
  return (
    <MarkdownComponents value={() => props.components}>
      <HastChildren nodes={props.tree.children} namespace={HTML} />
    </MarkdownComponents>
  );
}
