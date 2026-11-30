import { parse as parseScript } from "@babel/parser";
import postcss, { type AnyNode, type Rule } from "postcss";
import selectorParser from "postcss-selector-parser";

export type UiStyleIssue = {
  file: string;
  line: number;
  column: number;
  rule: string;
  message: string;
};

const cardTokens = new Set([
  "--ds-tile",
  "--ds-tile-hover",
  "--ds-tool-row-bg",
  "--ds-bg-hover",
  "--ds-bg-active",
]);
const cardClass = /^(?:[\w-]+-card|ui-card|session-panel|response-error)$/;
function isCardSubject(selector: selectorParser.Selector): boolean {
  // Only the subject, not ancestors or conditions such as :has() / :not().
  const nodes = selector.nodes;
  const lastCombinator = nodes.reduce(
    (last, node, index) => (node.type === "combinator" ? index : last),
    -1,
  );
  return nodes.slice(lastCombinator + 1).some((node) => {
    if (node.type === "class") return cardClass.test(node.value);
    if (node.type === "attribute")
      return node.attribute === "data-ui-surface" && node.value === "card";
    if (node.type === "pseudo" && [":is", ":where"].includes(node.value))
      return node.nodes.some(isCardSubject);
    return false;
  });
}
const isCardSelector = (selector: string) =>
  selectorParser().astSync(selector).nodes.some(isCardSubject);

function selectors(rule: Rule): string[] {
  let parent: AnyNode | undefined = rule.parent;
  while (parent && parent.type !== "rule") parent = parent.parent;
  if (!parent || parent.type !== "rule") return rule.selectors;
  return selectors(parent).flatMap((ancestor) =>
    rule.selectors.map((selector) =>
      selector.includes("&")
        ? selector.replaceAll("&", ancestor)
        : `${ancestor} ${selector}`,
    ),
  );
}

/** Deliberately a small, project-specific policy, not a general CSS linter. */
export function lintUiCss(source: string, file: string): UiStyleIssue[] {
  const issues: UiStyleIssue[] = [];
  const root = postcss.parse(source, { from: file });
  const central = file.replaceAll("\\", "/").endsWith("/mainview/styles.css");
  root.walkDecls((decl) => {
    const report = (rule: string, message: string) => {
      issues.push({
        file,
        line: decl.source?.start?.line ?? 1,
        column: decl.source?.start?.column ?? 1,
        rule,
        message,
      });
    };
    const property = decl.prop.toLowerCase();
    const value = decl.value.trim();
    if (
      ["scrollbar-width", "scrollbar-color"].includes(property) &&
      value.toLowerCase() !== "auto" &&
      !(
        property === "scrollbar-width" &&
        value === "none" &&
        decl.parent?.type === "rule" &&
        decl.parent.selector === ".turn-rail-ticks"
      )
    )
      report(
        "native-scrollbar-override",
        `${property}: ${value} bypasses shared track insets; use the shared WebKit thumb styling.`,
      );

    let parent: AnyNode | undefined = decl.parent;
    while (parent && parent.type !== "rule") parent = parent.parent;
    if (!parent || parent.type !== "rule") return;
    const targets = selectors(parent);
    if (targets.some((selector) => selector.includes("::-webkit-scrollbar"))) {
      const centralGeometry =
        central &&
        targets.every((selector) =>
          /^::-webkit-scrollbar[\w:-]*$/.test(selector),
        );
      const thumbColor =
        targets.every((selector) =>
          selector.includes("::-webkit-scrollbar-thumb"),
        ) && ["background", "background-color"].includes(property);
      if (!centralGeometry && !thumbColor)
        report(
          "shared-scrollbar-geometry",
          "Scrollbar geometry belongs in mainview/styles.css; local rules may only change thumb colour.",
        );
    }
    if (property === "--scrollbar-size" && !(central && targets.includes("*")))
      report(
        "shared-scrollbar-size",
        "Do not override the shared scrollbar size; corner compensation uses it in both axes.",
      );

    if (cardTokens.has(property)) {
      // Keep approved surface tokens translucent too; an opaque token must not
      // silently invalidate every otherwise compliant card.
      const hex = /^#([\da-f]{4}|[\da-f]{8})$/i.exec(value)?.[1];
      const alpha = hex
        ? Number.parseInt(
            hex.length === 4 ? hex[3].repeat(2) : hex.slice(6),
            16,
          )
        : undefined;
      if (alpha === undefined || alpha <= 0 || alpha >= 255)
        report(
          "translucent-card-token",
          `${property} must be a nonzero, translucent #RGBA or #RRGGBBAA colour.`,
        );
    }
    if (!targets.some(isCardSelector)) return;
    if (["background", "background-color"].includes(property)) {
      const token = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
      if (!token || !cardTokens.has(token))
        report(
          "card-surface-token",
          "Normal cards must use an approved translucent surface token (e.g. var(--ds-tile)).",
        );
    }
    if (
      (property === "opacity" && Number(value) !== 1) ||
      (property === "filter" && /opacity\s*\(/i.test(value))
    )
      report(
        "card-content-opacity",
        "Do not fade the entire card; put alpha on its background token, not its text and icons.",
      );
  });
  return issues;
}

type Ast = { type: string; [key: string]: unknown };
const isNode = (value: unknown): value is Ast =>
  !!value && typeof value === "object" && "type" in value;
function visit(node: Ast, fn: (node: Ast) => void) {
  fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const child of value) if (isNode(child)) visit(child, fn);
    } else if (isNode(value)) visit(value, fn);
  }
}

/** Check JSX surfaces and browser-native tooltips. */
export function lintUiTsx(source: string, file: string): UiStyleIssue[] {
  const issues: UiStyleIssue[] = [];
  const tree = parseScript(source, {
    sourceType: "module",
    plugins: ["typescript", "jsx"],
  });
  // SAFETY: Babel nodes have a string type discriminator; visit checks nested values before traversing them.
  visit(tree as unknown as Ast, (node) => {
    if (node.type === "JSXElement" || node.type === "JSXFragment")
      for (const child of node.children as Ast[]) {
        const expression = child.expression as Ast | undefined;
        if (
          child.type !== "JSXExpressionContainer" ||
          !["JSXElement", "JSXFragment"].includes(expression?.type ?? "")
        )
          continue;
        const loc = child.loc as { start: { line: number; column: number } };
        issues.push({
          file,
          line: loc.start.line,
          column: loc.start.column + 1,
          rule: "redundant-jsx-expression",
          message:
            "Render JSX children directly, without redundant expression braces.",
        });
      }
    if (
      node.type === "JSXElement" &&
      ((node.openingElement as Ast).name as Ast)?.name === "For"
    ) {
      const callback = (node.children as Ast[]).find(
        (child) =>
          child.type === "JSXExpressionContainer" &&
          (child.expression as Ast)?.type === "ArrowFunctionExpression",
      )?.expression as Ast | undefined;
      const parameter = (callback?.params as Ast[] | undefined)?.at(-1);
      if (parameter?.type === "Identifier") {
        let used = false;
        // Shadowed names count as uses; only report definitely unused parameters.
        visit(callback?.body as Ast, (part) => {
          if (
            ["Identifier", "JSXIdentifier"].includes(part.type) &&
            part.name === parameter.name
          )
            used = true;
        });
        if (!used) {
          const loc = parameter.loc as {
            start: { line: number; column: number };
          };
          issues.push({
            file,
            line: loc.start.line,
            column: loc.start.column + 1,
            rule: "unused-list-parameter",
            message:
              "Omit unused trailing For parameters; an unused index still allocates a reactive index.",
          });
        }
      }
    }
    if (node.type === "CallExpression") {
      const name = (node.callee as Ast)?.name;
      const args = node.arguments as Ast[];
      const callback =
        name === "onSettled"
          ? args[0]
          : name === "createEffect" || name === "createRenderEffect"
            ? args[1]
            : undefined;
      const compute = args[0] as Ast | undefined;
      const memoBody = (
        (compute?.arguments as Ast[] | undefined)?.[0] as Ast | undefined
      )?.body as Ast | undefined;
      if (
        name === "createEffect" &&
        compute?.type === "CallExpression" &&
        (compute.callee as Ast)?.name === "createMemo" &&
        memoBody?.type === "ArrayExpression" &&
        (memoBody.elements as Ast[]).length === 1 &&
        callback?.type === "ArrowFunctionExpression" &&
        (callback.params as Ast[]).length === 0
      ) {
        const loc = node.loc as { start: { line: number; column: number } };
        issues.push({
          file,
          line: loc.start.line,
          column: loc.start.column + 1,
          rule: "single-effect-dependency-array",
          message:
            "Use the accessor or a scalar memo for one effect dependency, not an extra array projection.",
        });
      }
      if (
        name === "createEffect" &&
        args.length === 2 &&
        compute?.type === "ArrowFunctionExpression" &&
        (compute.params as Ast[]).length === 0 &&
        (compute.body as Ast)?.type === "ArrayExpression" &&
        ((compute.body as Ast).elements as Ast[]).length === 0 &&
        callback?.type === "ArrowFunctionExpression" &&
        (callback.params as Ast[]).length === 0
      ) {
        const loc = node.loc as { start: { line: number; column: number } };
        issues.push({
          file,
          line: loc.start.line,
          column: loc.start.column + 1,
          rule: "native-once-settled",
          message:
            "Use onSettled for one-shot setup, not an effect with an empty dependency array.",
        });
      }
      if (
        isNode(callback) &&
        ["ArrowFunctionExpression", "FunctionExpression"].includes(
          callback.type,
        )
      )
        visit(callback, (call) => {
          if (
            call.type !== "CallExpression" ||
            (call.callee as Ast)?.name !== "onCleanup"
          )
            return;
          const loc = call.loc as { start: { line: number; column: number } };
          issues.push({
            file,
            line: loc.start.line,
            column: loc.start.column + 1,
            rule: "effect-cleanup-return",
            message:
              "Return cleanup from an effect apply/onSettled callback; do not register onCleanup inside it.",
          });
        });
    }
    if (node.type === "JSXExpressionContainer") {
      const expression = node.expression as Ast;
      const callee = expression?.callee as Ast | undefined;
      if (
        ["CallExpression", "OptionalCallExpression"].includes(
          expression?.type,
        ) &&
        ["MemberExpression", "OptionalMemberExpression"].includes(
          callee?.type ?? "",
        ) &&
        ["map", "flatMap"].includes(String((callee?.property as Ast)?.name))
      ) {
        const callback = (expression.arguments as Ast[])[0];
        const body = callback?.body as Ast | undefined;
        if (body && ["JSXElement", "JSXFragment"].includes(body.type)) {
          const loc = expression.loc as {
            start: { line: number; column: number };
          };
          issues.push({
            file,
            line: loc.start.line,
            column: loc.start.column + 1,
            rule: "native-jsx-list",
            message:
              "Render JSX lists with native For and stable identity, not repeated map factories.",
          });
        }
      }
    }
    if (node.type !== "JSXOpeningElement") return;
    const attrs = (node.attributes as Ast[]).filter(
      (attr) => attr.type === "JSXAttribute",
    );
    const attrName = (attr: Ast) => (attr.name as Ast)?.name;
    const tag = (node.name as Ast)?.name;
    if (tag === "For") {
      const each = (
        attrs.find((attr) => attrName(attr) === "each")?.value as Ast
      )?.expression as Ast | undefined;
      const keyed = (
        attrs.find((attr) => attrName(attr) === "keyed")?.value as Ast
      )?.expression as Ast | undefined;
      const item = (each?.elements as Ast[] | undefined)?.[0];
      const properties = item?.properties as Ast[] | undefined;
      if (
        keyed?.type === "ArrowFunctionExpression" &&
        !keyed.async &&
        (keyed.params as Ast[]).length === 1 &&
        ((keyed.params as Ast[])[0] as Ast).type === "Identifier" &&
        (keyed.body as Ast)?.type === "Identifier" &&
        (keyed.body as Ast).name === ((keyed.params as Ast[])[0] as Ast).name
      ) {
        const loc = keyed.loc as {
          start: { line: number; column: number };
        };
        issues.push({
          file,
          line: loc.start.line,
          column: loc.start.column + 1,
          rule: "identity-list-key",
          message:
            "For already keys by value identity; omit the identity callback and use the raw item parameter.",
        });
      }
      if (
        each?.type === "ArrayExpression" &&
        (each.elements as Ast[]).length === 1 &&
        item?.type === "ObjectExpression" &&
        properties?.length === 1 &&
        (properties[0].key as Ast)?.name === "key" &&
        keyed?.type === "ArrowFunctionExpression" &&
        (keyed.body as Ast)?.type === "MemberExpression" &&
        ((keyed.body as Ast).property as Ast)?.name === "key"
      ) {
        const loc = node.loc as { start: { line: number; column: number } };
        issues.push({
          file,
          line: loc.start.line,
          column: loc.start.column + 1,
          rule: "singleton-key-projection",
          message:
            "Use keyed Show for an identity-only boundary; keep falsy identities explicitly truthy.",
        });
      }
    }
    const ref = attrs.find((attr) => attrName(attr) === "ref");
    const callback = (ref?.value as Ast)?.expression;
    if (
      isNode(callback) &&
      ["ArrowFunctionExpression", "FunctionExpression"].includes(callback.type)
    )
      visit(callback, (call) => {
        if (
          call.type !== "CallExpression" ||
          ![
            "onCleanup",
            "onSettled",
            "createEffect",
            "createRenderEffect",
            "createMemo",
          ].includes(String((call.callee as Ast)?.name))
        )
          return;
        const loc = call.loc as { start: { line: number; column: number } };
        issues.push({
          file,
          line: loc.start.line,
          column: loc.start.column + 1,
          rule: "ref-cleanup-owner",
          message:
            "Register reactive computations and cleanup in the owning component or list scope, not inside a native ref callback.",
        });
      });
    const title = attrs.find((attr) => attrName(attr) === "title");
    if (
      title &&
      typeof tag === "string" &&
      (/^[a-z]/.test(tag) || tag === "ConfirmButton")
    ) {
      const loc = title.loc as { start: { line: number; column: number } };
      issues.push({
        file,
        line: loc.start.line,
        column: loc.start.column + 1,
        rule: "native-tooltip",
        message:
          "Do not render native title tooltips. Use the shared Tooltip only when needed; keep accessible labels/descriptions.",
      });
    }
    const classAttr = attrs.find(
      (attr) => attrName(attr) === "className" || attrName(attr) === "class",
    );
    const surface = attrs.find((attr) => attrName(attr) === "data-ui-surface");
    let card = (surface?.value as Ast)?.value === "card";
    if (isNode(classAttr?.value))
      visit(classAttr.value, (value) => {
        const text =
          value.type === "StringLiteral"
            ? value.value
            : value.type === "TemplateElement"
              ? (value.value as { raw: string }).raw
              : undefined;
        if (
          typeof text === "string" &&
          text.split(/\s+/).some((s) => cardClass.test(s))
        )
          card = true;
      });
    if (!card) return;
    const style = attrs.find((attr) => attrName(attr) === "style");
    if (!style) return;
    const expression = (style.value as Ast)?.expression as Ast | undefined;
    const report = () => {
      const loc = style.loc as { start: { line: number; column: number } };
      issues.push({
        file,
        line: loc.start.line,
        column: loc.start.column + 1,
        rule: "card-inline-paint",
        message:
          "Keep card background/opacity in shared CSS. Opaque or dynamic inline paint cannot be verified.",
      });
    };
    if (expression?.type !== "ObjectExpression") return report();
    for (const prop of expression.properties as Ast[]) {
      const key = prop.key as Ast | undefined;
      const name = key?.name ?? key?.value;
      if (
        prop.type === "SpreadElement" ||
        prop.computed ||
        ["background", "backgroundColor", "opacity", "filter"].includes(
          String(name),
        )
      )
        return report();
    }
  });
  return issues;
}
