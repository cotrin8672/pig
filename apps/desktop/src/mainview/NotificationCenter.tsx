import Bell from "@lucide/solid/icons/bell";
import CheckCheck from "@lucide/solid/icons/check-check";
import CircleAlert from "@lucide/solid/icons/circle-exclamation-point";
import Trash2 from "@lucide/solid/icons/trash";
import { Dynamic } from "@solidjs/web";
import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";
import type { NoticeRecord } from "../shared/notification-history";
import { sessionLink } from "../shared/session-links";
import { CountBadge } from "./CountBadge";
import { IndicatorDot } from "./IndicatorDot";
import { useTranslationDictionary } from "./i18n";
import { usePicker } from "./Picker";
import { SegmentedControl } from "./primitives/SegmentedControl";
import { openChatLink } from "./rpc";
import {
  clearNotices,
  dismissNotice,
  markNoticeRead,
  showError,
  useStore,
} from "./store";
import { useTooltip } from "./Tooltip";
import "./notifications.css";

export function NotificationCenter() {
  const translationDictionary = useTranslationDictionary();
  const { ref, close, open, present, toggle } = usePicker();
  const tooltip = useTooltip();
  const titleId = createUniqueId();
  const [unreadOnly, setUnreadOnly] = createSignal(false);
  const history = useStore((s) => (s.clearingNotices ? [] : s.noticeHistory));
  const snapshots = useStore((s) => s.snapshots);
  const language = useStore((s) => s.settings.language);
  const unread = createMemo(
    () => history().filter((notice) => !notice.read).length,
  );
  const visible = createMemo(() =>
    history()
      .filter((notice) => !unreadOnly() || !notice.read)
      .reverse(),
  );

  function select(notice: NoticeRecord) {
    markNoticeRead(notice.id);
    dismissNotice(notice.id);
    if (notice.session) {
      close();
      void openChatLink(sessionLink(notice.session.id)).catch(showError);
    }
  }

  return (
    <details
      ref={ref}
      class="notification-center window-no-drag"
      data-closing={present() && !open() ? "" : undefined}
      onToggle={toggle}
    >
      <summary
        class="picker-trigger notification-bell"
        aria-label={`${translationDictionary().Notifications} (${unread()})`}
        {...tooltip(() => ({
          tier: "label",
          side: "top",
          label: translationDictionary().Notifications,
        }))}
      >
        <Bell size={16} aria-hidden="true" />
        <CountBadge count={unread()} decorative />
      </summary>
      <section
        class="notification-panel"
        aria-labelledby={titleId}
        inert={!open()}
      >
        <div class="notification-heading">
          <strong id={titleId}>{translationDictionary().Notifications}</strong>
          <button
            type="button"
            aria-label={translationDictionary()["Mark all as read"]}
            disabled={!unread()}
            onClick={() => markNoticeRead()}
          >
            <CheckCheck size={15} />
          </button>
          <button
            type="button"
            aria-label={translationDictionary()["Clear notifications"]}
            disabled={!history().length}
            onClick={clearNotices}
          >
            <Trash2 size={15} />
          </button>
        </div>
        <SegmentedControl
          class="notification-filters"
          aria-label={translationDictionary()["Notification filter"]}
          value={unreadOnly()}
          onChange={setUnreadOnly}
          options={[
            { value: false, label: translationDictionary().All },
            {
              value: true,
              label: unread()
                ? `${translationDictionary().Unread} (${unread()})`
                : translationDictionary().Unread,
            },
          ]}
        />
        <div class="notification-history">
          <For
            each={visible()}
            keyed={(notice) => notice.id}
            fallback={
              <div class="notification-empty">
                <Bell size={22} aria-hidden="true" />
                <strong>
                  {unreadOnly()
                    ? translationDictionary()["No unread notifications"]
                    : translationDictionary()["No notifications"]}
                </strong>
                <span>
                  {
                    translationDictionary()[
                      "Chat activity and app notifications appear here."
                    ]
                  }
                </span>
              </div>
            }
          >
            {(notice) => {
              const created = createMemo(() => new Date(notice().createdAt));
              const alert = () =>
                notice().level === "error" || notice().level === "warning";
              return (
                <button
                  type="button"
                  class={`notification-entry ${notice().read ? "read" : "unread"}`}
                  onClick={() => select(notice())}
                >
                  <Dynamic
                    component={alert() ? CircleAlert : Bell}
                    size={15}
                    class={alert() ? notice().level : undefined}
                    aria-hidden="true"
                  />
                  <span class="notification-entry-content">
                    <span class="notification-entry-message">
                      {notice().message}
                    </span>
                    <Show when={notice().session}>
                      {(session) => (
                        <span class="notification-entry-title">
                          {snapshots()[session().id]?.info.title ||
                            notice().title ||
                            translationDictionary()["Back to chat"]}
                        </span>
                      )}
                    </Show>
                    <time datetime={created().toISOString()}>
                      {created().toLocaleString(language(), {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  </span>
                  <Show when={!notice().read}>
                    <IndicatorDot
                      state="unread"
                      label={translationDictionary().Unread}
                    />
                  </Show>
                </button>
              );
            }}
          </For>
        </div>
      </section>
    </details>
  );
}
