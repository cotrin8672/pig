/** Enumerated ARIA/data attributes retain false, unlike boolean HTML attributes. */
export function attributeValue<const T>(
  value: T,
): T extends boolean ? `${T}` : T;
export function attributeValue(value: unknown) {
  return typeof value === "boolean" ? String(value) : value;
}
