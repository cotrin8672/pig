import Check from "@lucide/solid/icons/check";
import CircleAlert from "@lucide/solid/icons/circle-exclamation-point";
import Info from "@lucide/solid/icons/info";
import TriangleAlert from "@lucide/solid/icons/triangle-exclamation-point";
import X from "@lucide/solid/icons/x";
import { Dynamic } from "@solidjs/web";
import { For, Show } from "solid-js";
import type { Notice } from "../shared/rpc-schema";
import { sessionLink } from "../shared/session-links";
import { useTranslationDictionary } from "./i18n";
import { openChatLink } from "./rpc";
import { dismissNotice, markNoticeRead, showError, useStore } from "./store";

const icons = {
  info: Info,
  success: Check,
  warning: TriangleAlert,
  error: CircleAlert,
};

export function Notifications() {
  const translationDictionary = useTranslationDictionary();
  const notices = useStore((s) => (s.clearingNotices ? [] : s.notices));
  const snapshots = useStore((s) => s.snapshots);
  function select(notice: Notice & { id: string }) {
    if (!notice.session) return;
    markNoticeRead(notice.id);
    dismissNotice(notice.id);
    void openChatLink(sessionLink(notice.session.id)).catch(showError);
  }
  return (
    <section
      class="notifications"
      aria-label={translationDictionary().Notifications}
    >
      <For each={notices()} keyed={(notice) => notice.id}>
        {(notice) => (
          <div
            class={`toast ${notice().level}`}
            role={
              notice().level === "error" || notice().level === "warning"
                ? "alert"
                : "status"
            }
          >
            <Dynamic
              component={icons[notice().level]}
              size={14}
              aria-hidden="true"
            />
            <div class="notification-content">
              <div aria-description={notice().message}>{notice().message}</div>
              <Show when={notice().session}>
                {(session) => (
                  <button
                    type="button"
                    class="notification-session"
                    aria-description={snapshots()[session().id]?.info.title}
                    onClick={() => select(notice())}
                  >
                    {snapshots()[session().id]?.info.title ||
                      translationDictionary()["Back to chat"]}
                  </button>
                )}
              </Show>
            </div>
            <button
              type="button"
              aria-label={translationDictionary()["Dismiss notification"]}
              onClick={() => dismissNotice(notice().id)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </For>
    </section>
  );
}
