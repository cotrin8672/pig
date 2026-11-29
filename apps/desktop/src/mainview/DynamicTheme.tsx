/** @jsxImportSource @solidjs/web */
import { createEffect, createMemo } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { applyThemeTokens } from "./dynamic-theme";
import { useStore } from "./store";

/** CSS updates recolour existing DOM without re-tokenizing code or remounting chats. */
export function DynamicTheme() {
  const seed = useStore((state) => state.appearance.themeColor);
  createEffect(
    createMemo(() => [seed()], {
      equals: shallow,
    }),
    () => {
      const _current = seed();
      return applyThemeTokens(document.documentElement.style, _current);
    },
  );
  return null;
}
