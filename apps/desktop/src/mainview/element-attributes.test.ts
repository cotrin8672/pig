import { expect, test } from "bun:test";
import { attributeValue } from "./element-attributes";

test("native enumerated attributes stringify booleans without widening other values", () => {
  const orientation: "horizontal" = attributeValue("horizontal");
  const amount: 0 = attributeValue(0);
  expect(orientation).toBe("horizontal");
  expect(amount).toBe(0);
  expect(attributeValue(true)).toBe("true");
  expect(attributeValue(false)).toBe("false");
  expect(attributeValue(undefined)).toBeUndefined();
  expect(attributeValue(null)).toBeNull();
  expect(attributeValue("")).toBe("");
});
