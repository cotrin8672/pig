import { describe, expect, test } from "bun:test";
import { checkUiStyles } from "./check-ui-styles";
import { lintUiCss, lintUiTsx } from "./ui-style-rules";

const css = (source: string, file = "src/mainview/feature.css") =>
  lintUiCss(source, file).map((issue) => issue.rule);
const tsx = (source: string) =>
  lintUiTsx(source, "src/mainview/Feature.tsx").map((issue) => issue.rule);

describe("UI style policy", () => {
  test("identity list keys use native For identity instead of a key callback", () => {
    expect(
      tsx(
        "<For each={items} keyed={item => item}>{item => <div>{item()}</div>}</For>",
      ),
    ).toEqual(["identity-list-key"]);
    expect(tsx("<For each={items}>{item => <div>{item}</div>}</For>")).toEqual(
      [],
    );
    expect(
      tsx(
        "<For each={items} keyed={item => item.id}>{item => <div>{item().id}</div>}</For>",
      ),
    ).toEqual([]);
    expect(
      tsx(
        "<For each={items} keyed={async item => item}>{item => <div>{item()}</div>}</For>",
      ),
    ).toEqual([]);
  });
  test("unused list parameters do not allocate reactive indexes", () => {
    expect(
      tsx("<For each={items}>{(item, _index) => <div>{item}</div>}</For>"),
    ).toEqual(["unused-list-parameter"]);
    for (const source of [
      "<For each={items}>{(item, index) => <div>{item}{index()}</div>}</For>",
      "<For each={items} keyed={false}>{(item, index) => <div>{item()}{index}</div>}</For>",
      "<For each={items}>{() => <div/>}</For>",
      "<Show when={identity()} keyed>{_boundary => <div/>}</Show>",
    ])
      expect(tsx(source)).toEqual([]);
  });
  test("identity-only boundaries do not allocate a one-item list and object", () => {
    expect(
      tsx(
        "<For each={[{key: id()}]} keyed={item => item.key}>{() => <div/>}</For>",
      ),
    ).toEqual(["singleton-key-projection"]);
    expect(
      tsx(
        "<For each={[{key: id(), value: data()}]} keyed={item => item.key}>{item => <div>{item().value}</div>}</For>",
      ),
    ).toEqual([]);
    expect(
      tsx("<Show when={'id:' + id()} keyed>{key => <div/>}</Show>"),
    ).toEqual([]);
  });
  test("single effect dependencies use a scalar memo or their existing accessor", () => {
    expect(
      tsx(
        "createEffect(createMemo(() => [value()], {equals: shallow}), () => update());",
      ),
    ).toEqual(["single-effect-dependency-array"]);
    expect(
      tsx(
        "createEffect(value, () => update()); createEffect(createMemo(() => value()), () => update());",
      ),
    ).toEqual([]);
    expect(
      tsx(
        "createEffect(createMemo(() => [a(), b()], {equals: shallow}), () => update());",
      ),
    ).toEqual([]);
  });
  test("one-shot setup uses onSettled instead of an empty effect computation", () => {
    expect(tsx("createEffect(() => [], () => subscribe());")).toEqual([
      "native-once-settled",
    ]);
    expect(
      tsx("onSettled(() => subscribe()); createEffect(value, () => update());"),
    ).toEqual([]);
    expect(
      tsx("createEffect(() => [], () => update(), { defer: true });"),
    ).toEqual([]);
  });
  test("JSX children reject redundant braces without banning expressions or JSX props", () => {
    for (const source of [
      "<div>{<For each={items}>{item => <Row item={item()}/>}</For>}</div>",
      "<>{<Row/>}</>",
      "<div>{<><Row/></>}</div>",
    ])
      expect(tsx(source)).toEqual(["redundant-jsx-expression"]);
    for (const source of [
      "<div><For each={items}>{item => <Row item={item()}/>}</For></div>",
      "<Card icon={<Icon/>}/>",
      "<div>{visible() && <Row/>}{content()}</div>",
    ])
      expect(tsx(source)).toEqual([]);
  });

  test("effect apply and settled callbacks return cleanup rather than registering another owner", () => {
    expect(tsx("onSettled(() => { onCleanup(release); });")).toEqual([
      "effect-cleanup-return",
    ]);
    expect(tsx("createEffect(value, () => { onCleanup(release); });")).toEqual([
      "effect-cleanup-return",
    ]);
    expect(
      tsx("onSettled(() => release); createEffect(value, () => release);"),
    ).toEqual([]);
  });

  test("native JSX lists use owned For rows without imposing React keys on data", () => {
    expect(tsx("<div>{items.map(item => <Row item={item}/>)}</div>")).toEqual([
      "native-jsx-list",
    ]);
    expect(tsx("<div>{items?.map(item => <Row item={item}/>)}</div>")).toEqual([
      "native-jsx-list",
    ]);
    expect(
      tsx(
        "<For each={items} keyed={item => item.id}>{item => <Row item={item()}/>}</For>",
      ),
    ).toEqual([]);
    expect(
      tsx("const rows = items.map(item => [item.path, <Icon/>]);"),
    ).toEqual([]);
    expect(
      tsx('<pre>{lines.map(line => line + "\\n").join("")}</pre>'),
    ).toEqual([]);
  });

  test("native ref callbacks do not register cleanup in a forbidden owner scope", () => {
    expect(
      tsx(
        "<div ref={element => { createEffect(createMemo(() => value()), () => element.focus()); }} />",
      ),
    ).toEqual(["ref-cleanup-owner", "ref-cleanup-owner"]);
    expect(
      tsx("<div ref={element => { onCleanup(() => element.remove()); }} />"),
    ).toEqual(["ref-cleanup-owner"]);
    expect(
      tsx(
        "<SearchField ref={element => { search = element; onCleanup(clearSearch); }} />",
      ),
    ).toEqual(["ref-cleanup-owner"]);
    expect(
      tsx(
        "function View() { let element; onCleanup(() => element?.remove()); return <div ref={node => element = node} />; }",
      ),
    ).toEqual([]);
    expect(tsx('<div ref={bindElement} data-note="onCleanup" />')).toEqual([]);
  });

  test("native tooltip attributes are rejected without banning component headings", () => {
    for (const source of [
      '<button title="New chat" aria-label="New chat" />',
      "<span title={path}>Project</span>",
      '<ConfirmButton title="Deletes history">Delete</ConfirmButton>',
    ])
      expect(tsx(source)).toEqual(["native-tooltip"]);
    expect(
      tsx('<button aria-label="New chat" aria-description="Create a chat" />'),
    ).toEqual([]);
    expect(
      tsx(
        '<ContentPage title="Settings"><Donut title="Usage" /></ContentPage>',
      ),
    ).toEqual([]);
    expect(
      lintUiTsx('<button\n  title="New chat" />', "feature.tsx")[0],
    ).toMatchObject({ file: "feature.tsx", line: 2, column: 3 });
  });

  test("normal cards use translucent tokens, not opaque paint or group opacity", () => {
    expect(css(".new-card { background: var(--ds-tile) }")).toEqual([]);
    for (const value of [
      "#fff",
      "rgb(0 0 0)",
      "var(--ds-bg-secondary)",
      "transparent",
    ])
      expect(css(`.new-card { background: ${value} }`)).toContain(
        "card-surface-token",
      );
    expect(
      css(".session-panel { background-color: #fff; opacity: .8 }"),
    ).toEqual(["card-surface-token", "card-content-opacity"]);
    expect(
      css('.response-error, [data-ui-surface="card"] { background: red }'),
    ).toEqual(["card-surface-token"]);
    expect(
      css(".new-card:hover { background: var(--ds-tile-hover); opacity: 1 }"),
    ).toEqual([]);
  });

  test("CSS AST handles nested rules, media queries, comments and card descendants", () => {
    expect(
      css(
        "/* .new-card { background: red } */ .new-card button { background: transparent; opacity: .5 }",
      ),
    ).toEqual([]);
    expect(
      css(
        "@media (width < 500px) { .new-card { &:hover { background: red } } }",
      ),
    ).toEqual(["card-surface-token"]);
    expect(
      css(".new-card { @media (width < 500px) { background: red } }"),
    ).toEqual(["card-surface-token"]);
    expect(css(".new-card { & button { background: transparent } }")).toEqual(
      [],
    );
    expect(
      css("button:has(.new-card), button:not(.new-card) { background: red }"),
    ).toEqual([]);
    expect(
      css(
        ':is(.new-card, .other), [data-ui-surface = "card"] { background: red }',
      ),
    ).toEqual(["card-surface-token"]);
    expect(css(".new-card { filter: opacity(.5) }")).toEqual([
      "card-content-opacity",
    ]);
    const [issue] = lintUiCss(
      ".new-card {\n  background: red;\n}",
      "feature.css",
    );
    expect(issue).toMatchObject({ file: "feature.css", line: 2, column: 3 });
  });

  test("approved tokens cannot quietly become opaque or completely transparent", () => {
    for (const color of ["#ffffff08", "#fff8"])
      expect(css(`:root { --ds-tile: ${color} }`)).toEqual([]);
    for (const color of ["#fff", "#ffffffff", "#ffffff00", "rgb(0 0 0)"])
      expect(css(`:root { --ds-tile: ${color} }`)).toEqual([
        "translucent-card-token",
      ]);
  });

  test("local native and WebKit geometry overrides are rejected, thumb colour is allowed", () => {
    expect(
      css(".list { scrollbar-width: thin; scrollbar-color: red transparent }"),
    ).toEqual(["native-scrollbar-override", "native-scrollbar-override"]);
    expect(
      css(".list { scrollbar-width: auto; scrollbar-color: auto }"),
    ).toEqual([]);
    expect(css(".turn-rail-ticks { scrollbar-width: none }")).toEqual([]);
    expect(css(".turn-rail-ticks, .list { scrollbar-width: none }")).toEqual([
      "native-scrollbar-override",
    ]);
    expect(css(".list::-webkit-scrollbar-track { margin: 0 }")).toEqual([
      "shared-scrollbar-geometry",
    ]);
    expect(
      css(".list::-webkit-scrollbar-thumb { border: 0; width: 2px }"),
    ).toEqual(["shared-scrollbar-geometry", "shared-scrollbar-geometry"]);
    expect(
      css(
        ".list:hover::-webkit-scrollbar-thumb { background-color: transparent }",
      ),
    ).toEqual([]);
    expect(css(".list { --scrollbar-size: 1px }")).toEqual([
      "shared-scrollbar-size",
    ]);
    const central = "src/mainview/styles.css";
    expect(
      css(
        "* { --scrollbar-size: 8px } ::-webkit-scrollbar-track { margin: 4px }",
        central,
      ),
    ).toEqual([]);
    expect(css(".list::-webkit-scrollbar { width: 1px }", central)).toEqual([
      "shared-scrollbar-geometry",
    ]);
  });

  test("inline JSX cannot bypass card paint policy; layout styles are fine", () => {
    for (const style of [
      '{background: "red"}',
      "{opacity: .5}",
      "{...paint}",
      "paint",
      '{[key]: "red"}',
    ])
      expect(tsx(`<div className="example-card" style={${style}} />`)).toEqual([
        "card-inline-paint",
      ]);
    expect(
      tsx(
        `<div className={\`example-card \${active ? "active" : ""}\`} style={{backgroundColor: "red"}} />`,
      ),
    ).toEqual(["card-inline-paint"]);
    expect(tsx('<div data-ui-surface="card" style={{opacity: .5}} />')).toEqual(
      ["card-inline-paint"],
    );
    expect(tsx('<div class="example-card" style={{opacity: .5}} />')).toEqual([
      "card-inline-paint",
    ]);
    expect(
      tsx(
        '<div className="example-card" style={{width: 200, marginTop: 8}} />',
      ),
    ).toEqual([]);
    expect(
      tsx('<div className="other" style={{background: "red"}} />'),
    ).toEqual([]);
    expect(tsx(`const example = '<div className="example-card" />';`)).toEqual(
      [],
    );
  });

  test("current production CSS and JSX comply", async () => {
    expect(await checkUiStyles()).toEqual([]);
  });
});
