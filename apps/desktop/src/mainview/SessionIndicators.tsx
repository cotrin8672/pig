import { Dynamic } from "@solidjs/web";
import { createMemo, For, Show } from "solid-js";
import type { ExtensionStatus } from "../shared/extension-ui";
import type { SessionAddress } from "../shared/runtime-contract";
import { ComposerCountButton } from "./ComposerCountButton";
import { useComposerTray } from "./ComposerTray";
import { addressKey } from "./chat-snapshot";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { AppWindow, type LucideIcon, Tag } from "./lucide";
import { useStore } from "./store";
import "./session-indicators.css";
type Section = "status" | "widgets";
const icons: Record<Section, LucideIcon> = {
  status: Tag,
  widgets: AppWindow,
};
const count = (status: ExtensionStatus | undefined, section: Section) =>
  (section === "status" ? status?.statuses : status?.widgets)?.length ?? 0;

/**
 * Session-wide extension state (`setStatus` / `setWidget`) as counters in the
 * composer toolbar. Contents open in the composer tray, under waiting messages.
 */
export function SessionIndicators(_props: { address: SessionAddress }) {
  const translationDictionary = useTranslationDictionary();
  const status = useStore(
    (s) => s.extensionStatuses[addressKey(_props.address)],
  );
  const sections = createMemo(() =>
    (["status", "widgets"] as const).filter((key) => count(status(), key) > 0),
  );
  const { shown, trigger, Panel } = useComposerTray(sections);
  return (
    <Show when={sections().length}>
      {(_visible) => {
        const labels = createMemo<Record<Section, string>>(() => ({
          status: translationDictionary().sessionStatuses,
          widgets: translationDictionary().sessionWidgets,
        }));
        return (
          <div class="session-indicators">
            {
              <For each={sections()} keyed={(key) => key}>
                {(_item, _index) => (
                  <ComposerCountButton
                    {...trigger(_item())}
                    icon={icons[_item()]}
                    count={count(status(), _item())}
                    aria-label={attributeValue(
                      translationDictionary().sessionIndicator(
                        labels()[_item()],
                        count(status(), _item()),
                      ),
                    )}
                  />
                )}
              </For>
            }
            <Panel
              class="session-indicator-panel"
              aria-label={labels()[shown() ?? sections()[0]]}
            >
              <Show when={shown()}>
                {(section) => (
                  <section>
                    <h3>
                      <Dynamic
                        component={icons[section()]}
                        size={13}
                        aria-hidden="true"
                      />
                      {labels()[section()]}
                      <span>{count(status(), section())}</span>
                    </h3>
                    {section() === "status" ? (
                      <dl class="session-indicator-statuses">
                        <For
                          each={status()?.statuses ?? []}
                          keyed={(item) => item.key}
                        >
                          {(item) => (
                            <div>
                              <dt>{item().key}</dt>
                              <dd>{item().text}</dd>
                            </div>
                          )}
                        </For>
                      </dl>
                    ) : (
                      <For
                        each={status()?.widgets ?? []}
                        keyed={(widget) => widget.key}
                      >
                        {(widget) => (
                          <figure class="session-indicator-widget">
                            <figcaption>{widget().key}</figcaption>
                            <pre>{widget().lines.join("\n")}</pre>
                          </figure>
                        )}
                      </For>
                    )}
                  </section>
                )}
              </Show>
            </Panel>
          </div>
        );
      }}
    </Show>
  );
}
