import { expect, test } from "bun:test";
import {
  FRAGMENT_UNITS,
  fragmentPacket,
  packetFragments,
} from "./packet-fragments";

test("ordered fragments preserve UTF-16 pairs, reject gaps and never splice two transfers", () => {
  const source =
    "x".repeat(FRAGMENT_UNITS - 1) + "🦊" + "あ".repeat(FRAGMENT_UNITS);
  const [first, middle, last] = [...fragmentPacket(source, 1)];
  expect(first[4].length).toBe(FRAGMENT_UNITS - 1);
  const reader = packetFragments();
  reader.push([...first]);
  expect(() => reader.push([...last])).toThrow();
  expect(() => reader.push([...middle])).toThrow();
  let complete: string[] | undefined;
  for (const part of fragmentPacket(source, 2))
    complete = reader.push([...part]);
  expect(complete?.join("") === source).toBe(true);
});
