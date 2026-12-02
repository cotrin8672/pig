import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import postcss from "postcss";

test("opening and closing share the 120ms collapse token", () => {
  const tokens = new Map<string, string>();
  postcss
    .parse(readFileSync(new URL("./tokens.css", import.meta.url), "utf8"))
    .walkDecls(/^--motion-duration-/, (declaration) => {
      tokens.set(declaration.prop, declaration.value);
    });
  expect(tokens.get("--motion-duration-collapse")).toBe("120ms");
  for (const name of ["popover", "exit"])
    expect(tokens.get(`--motion-duration-${name}`)).toBe(
      "var(--motion-duration-collapse)",
    );
});
