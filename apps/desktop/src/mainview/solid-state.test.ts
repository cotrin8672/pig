import { expect, test } from "bun:test";
import { useStore } from "./store";

test("server-side selectors read the current vanilla state instead of a frozen server signal", () => {
  const previous = useStore.getState();
  const language = useStore((state) => state.settings.language);
  const next = previous.settings.language === "en" ? "ja" : "en";
  try {
    useStore.setState({ settings: { ...previous.settings, language: next } });
    expect(language()).toBe(next);
  } finally {
    useStore.setState(previous, true);
  }
});
