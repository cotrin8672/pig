import { expect, test } from "bun:test";
import { renderMarkup } from "../../../scripts/ssr-markup";
import { ConfirmButton } from "./ConfirmButton";

test("ConfirmButton starts idle with both labels stacked and no announcement", () => {
  const html = renderMarkup(() => (
    <ConfirmButton onConfirm={() => {}} class="primary">
      Install
    </ConfirmButton>
  ));
  expect(html).toContain('type="button"');
  expect(html).toContain('class="confirm-button primary "');
  expect(html).toContain(
    '<span class="confirm-idle" aria-hidden="false">Install</span>',
  );
  expect(html).toContain('class="confirm-armed" aria-hidden="true"');
  expect(html).toContain('<span class="sr-only" aria-live="polite"></span>');
});
test("ConfirmButton shows a custom armed label in place of Confirm", () => {
  const html = renderMarkup(() => (
    <ConfirmButton onConfirm={() => {}} armedLabel={<b>ok</b>}>
      x
    </ConfirmButton>
  ));
  expect(html).toContain(
    '<span class="confirm-armed" aria-hidden="true"><b>ok</b></span>',
  );
});
