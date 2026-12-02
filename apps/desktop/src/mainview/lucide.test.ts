import { expect, test } from "bun:test";
import Bell from "@lucide/solid/icons/bell";
import Copy from "@lucide/solid/icons/copy";
import { renderMarkup } from "../../scripts/ssr-markup";
import { FolderPlusCorner } from "./icons";

test("official Lucide icons keep caller children and explicit accessibility attributes", () => {
  const markup = renderMarkup(() =>
    Bell({ children: "child", "aria-hidden": "true" }),
  );
  expect(markup).toContain(">child</svg>");
  expect(markup).toContain('aria-hidden="true"');
});

test("official Lucide icons keep the reference class names and size", () => {
  const markup = renderMarkup(() => Copy({ size: 14 }));
  expect(markup).toContain('class="lucide lucide-copy"');
  expect(markup).toContain('width="14"');
  expect(renderMarkup(() => FolderPlusCorner({}))).toContain(
    'class="lucide lucide-folder-plus-corner"',
  );
});
