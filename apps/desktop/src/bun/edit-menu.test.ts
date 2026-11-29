import { expect, test } from "bun:test";
import { googleSearchUrl } from "./edit-menu";

test("Google search URLs encode, collapse whitespace and cap the query", () => {
  expect(googleSearchUrl(" FolderSymlink \n lucide&x ")).toBe(
    "https://www.google.com/search?q=FolderSymlink%20lucide%26x",
  );
  expect(googleSearchUrl("   ")).toBeUndefined();
  expect(googleSearchUrl(42)).toBeUndefined();
  const long = googleSearchUrl("あ".repeat(600)) ?? "";
  expect(decodeURIComponent(long.split("q=")[1])).toHaveLength(500);
});
