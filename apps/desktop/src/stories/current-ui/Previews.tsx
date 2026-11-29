import type { JSX } from "@solidjs/web";
import { createEffect, createMemo, Loading, lazy } from "solid-js";
import { applyThemeTokens } from "../../mainview/dynamic-theme";
import { useStore } from "../../mainview/store";
import type { PreviewArgs } from "./fixtures";
import "./preview.css";
import { Spinner } from "../../mainview/primitives/Spinner";

// Story modules share this entry, but must not eagerly load each other's UI.
export const DesktopPreview = lazy(() => import("./DesktopPreview"));
export const ChatScreenPreview = lazy(() => import("./ChatScreenPreview"));
export const SidebarPreview = lazy(() => import("./SidebarPreview"));

export function PreviewTheme(props: {
  args: PreviewArgs;
  children: JSX.Element;
}) {
  createEffect(
    createMemo(
      () => ({
        themeColor: props.args.themeColor,
        language: props.args.language,
      }),
      {
        equals: (previous, next) =>
          previous.themeColor === next.themeColor &&
          previous.language === next.language,
      },
    ),
    ({ themeColor, language }) => {
      useStore.setState((state) => ({
        appearance: { ...state.appearance, themeColor },
        settings: { ...state.settings, language },
      }));
      applyThemeTokens(document.documentElement.style, themeColor);
      document.documentElement.lang = language;
    },
  );
  return (
    <Loading
      fallback={
        <div
          class="current-ui-loading"
          role="status"
          aria-label="プレビューを読み込み中"
        >
          <Spinner size={20} />
        </div>
      }
    >
      {props.children}
    </Loading>
  );
}
