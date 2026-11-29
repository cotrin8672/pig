/** @jsxImportSource @solidjs/web */
import { createEffect, createSignal, For } from "solid-js";
import { FontPicker } from "./FontPicker";
import { getTranslationDictionary, useTranslationDictionary } from "./i18n";
import { SettingsCard } from "./patterns/SettingsCard";
import { SettingsRow } from "./patterns/SettingsRow";
import { rpc, updateSettings } from "./rpc";
import { showError, useStore } from "./store";
export function FontSettings() {
  const translationDictionary = useTranslationDictionary();
  const settings = useStore((state) => state.settings);
  const [fonts, setFonts] = createSignal<string[]>([]);
  createEffect(
    () => [],
    () => {
      let cancelled = false;
      // Each visit reads again, including fonts installed while pig was running.
      void rpc.request.listFontFamilies().then(
        (families) => {
          if (cancelled) return;
          setFonts(families);
        },
        (error) => {
          console.error("Cannot list installed fonts:", error);
          if (!cancelled)
            showError(
              getTranslationDictionary()["Could not load installed fonts."],
            );
        },
      );
      return () => {
        cancelled = true;
      };
    },
  );
  return (
    <SettingsCard class="font-settings">
      {
        <For
          each={
            [
              ["fontFamily", translationDictionary()["Interface font"]],
              ["codeFontFamily", translationDictionary()["Code font"]],
            ] as const
          }
          keyed={([field, label]) => field}
        >
          {(_item, _index) => (
            <SettingsRow
              setting={
                _item()[0] === "fontFamily" ? "interface-font" : "code-font"
              }
              label={_item()[1]}
            >
              <FontPicker
                label={_item()[1]}
                value={settings()[_item()[0]]}
                fonts={fonts()}
                onChange={(family) =>
                  updateSettings({
                    [_item()[0]]: family,
                  })
                }
              />
            </SettingsRow>
          )}
        </For>
      }
    </SettingsCard>
  );
}
