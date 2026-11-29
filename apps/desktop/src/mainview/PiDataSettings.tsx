import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import type { PiDataReport } from "../shared/pi-data";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { SettingsCard } from "./patterns/SettingsCard";
import { SettingsRow } from "./patterns/SettingsRow";
import { rpc } from "./rpc";
import { showError } from "./store";

/** Where Pi data resolves from. */
export function PiDataSettings() {
  const translationDictionary = useTranslationDictionary();
  const [report, setReport] = createSignal<PiDataReport>();
  createEffect(
    () => [],
    () => {
      let live = true;
      void rpc.request
        .getPiData()
        .then((next) => {
          if (live) setReport(next);
        })
        .catch(showError);
      return () => {
        live = false;
      };
    },
  );
  return (
    <Show when={report()}>
      {(current) => {
        const rows = createMemo(() => {
          const value = current();
          return [
            [translationDictionary().piDataAgentDir, value.agentDir],
            [translationDictionary().piDataSessions, value.sessionDir],
            [translationDictionary().piDataModels, value.modelsFile],
          ];
        });
        const authError = createMemo(() => {
          const state = current().authState;
          return state !== "ok" && state !== "missing" ? state : undefined;
        });
        return (
          <>
            <h3 class="settings-group-title">
              {translationDictionary().piDataTitle}
            </h3>
            <SettingsCard data-setting="pi-data">
              {
                <For each={rows()} keyed={([label, value]) => label}>
                  {(_item, _index) => (
                    <SettingsRow label={_item()[0]}>
                      <code
                        class="settings-path"
                        aria-description={attributeValue(_item()[1])}
                      >
                        {_item()[1]}
                      </code>
                    </SettingsRow>
                  )}
                </For>
              }
            </SettingsCard>
            <Show when={authError()}>
              {(state) => (
                <p class="settings-hint error" role="alert">
                  auth.json: {translationDictionary().piDataState(state())}
                </p>
              )}
            </Show>
          </>
        );
      }}
    </Show>
  );
}
