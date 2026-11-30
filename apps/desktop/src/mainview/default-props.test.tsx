import { expect, test } from "bun:test";
import { renderMarkup } from "../../scripts/ssr-markup";
import { ChatTextArea } from "./ChatTextArea";
import { ProviderIcon } from "./ProviderIcon";
import { LazyDetails } from "./patterns/LazyDetails";

test("textarea defaults survive omitted and explicitly undefined props", () => {
  expect(renderMarkup(() => <ChatTextArea />)).toContain('rows="1"');
  expect(renderMarkup(() => <ChatTextArea rows={undefined} />)).toContain(
    'rows="1"',
  );
  expect(renderMarkup(() => <ChatTextArea rows={3} />)).toContain('rows="3"');
});

test("provider defaults and fallback classes do not need a props proxy", () => {
  for (const provider of ["openai", "unknown-provider"]) {
    for (const props of [{}, { size: undefined }, { size: 0 }]) {
      const html = renderMarkup(() => (
        <ProviderIcon provider={provider} {...props} />
      ));
      const size = props.size ?? 24;
      expect(html).toContain(`width="${size}"`);
      expect(html).toContain(`height="${size}"`);
      expect(html.includes("provider-fallback-icon")).toBe(
        provider === "unknown-provider",
      );
    }
  }
});

test("unnamed disclosures retain the persisted body key", () => {
  for (const props of [{}, { name: undefined }]) {
    expect(
      renderMarkup(() => (
        <LazyDetails {...props} summary={<summary>Summary</summary>}>
          {() => <p>Body</p>}
        </LazyDetails>
      )),
    ).toContain('data-disclosure="body"');
  }
});
