import ChartColumn from "@lucide/solid/icons/chart-column";
import Puzzle from "@lucide/solid/icons/puzzle";
import Settings from "@lucide/solid/icons/settings";
import Settings2 from "@lucide/solid/icons/settings-2";
import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import appIcon from "../../../assets/icon.svg";
import { useTranslationDictionary } from "../../mainview/i18n";
import { MainViewport } from "../../mainview/MainViewport";
import { NotificationCenter } from "../../mainview/NotificationCenter";
import { Notifications } from "../../mainview/Notifications";
import { navigate } from "../../mainview/navigation";
import { ProviderUsage } from "../../mainview/ProviderUsage";
import { SidebarSessions } from "../../mainview/SidebarSessions";
import { useStore } from "../../mainview/store";

/** App's sidebar is inline today: compose its real children without moving production code. */
export default function SidebarPreview(
  props: {
    extraIcon?: JSX.Element;
    afterStatistics?: JSX.Element;
    sessionsAfter?: JSX.Element;
    main?: JSX.Element;
  } = {},
) {
  const translationDictionary = useTranslationDictionary();
  const page = useStore((state) => state.page);
  const connected = useStore((state) => state.bootstrap.models.length > 0);
  return (
    <div class="app-shell current-ui-screen">
      <aside id="app-sidebar" class="sidebar">
        <header class="window-drag-region">
          <strong class="sidebar-brand">
            <img src={appIcon} alt="" width={20} height={20} />
            pig
          </strong>
        </header>
        <SidebarSessions after={props.sessionsAfter} />
        <ProviderUsage />
        <div class="sidebar-footer">
          <button
            type="button"
            class={`sidebar-icon ${page() === "settings" ? "active" : ""}`}
            aria-label={translationDictionary().Settings}
            title={translationDictionary().Settings}
            onClick={() =>
              navigate(page() === "settings" ? "chat" : "settings")
            }
          >
            <Settings size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            class={`sidebar-icon ${page() === "providers" ? "active" : ""}`}
            aria-label={`${translationDictionary().Providers}: ${connected() ? translationDictionary().Connected : translationDictionary()["Not connected"]}`}
            title={`${translationDictionary().Providers}: ${connected() ? translationDictionary().Connected : translationDictionary()["Not connected"]}`}
            onClick={() =>
              navigate(page() === "providers" ? "chat" : "providers")
            }
          >
            <Settings2 size={16} aria-hidden="true" />
            <span
              class={`sidebar-provider-dot ${connected() ? "connected" : ""}`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            class={`sidebar-icon ${page() === "extensions" ? "active" : ""}`}
            aria-label={translationDictionary().Extensions}
            title={translationDictionary().Extensions}
            onClick={() =>
              navigate(page() === "extensions" ? "chat" : "extensions")
            }
          >
            <Puzzle size={16} aria-hidden="true" />
          </button>
          {props.extraIcon ?? (
            <button
              type="button"
              class={`sidebar-icon ${page() === "statistics" ? "active" : ""}`}
              aria-label={translationDictionary().Statistics}
              title={translationDictionary().Statistics}
              onClick={() =>
                navigate(page() === "statistics" ? "chat" : "statistics")
              }
            >
              <ChartColumn size={16} aria-hidden="true" />
            </button>
          )}
          {props.afterStatistics}
          <NotificationCenter />
        </div>
      </aside>
      <Show when={props.main}>
        {(main) => <MainViewport>{main()}</MainViewport>}
      </Show>
      <Notifications />
    </div>
  );
}
