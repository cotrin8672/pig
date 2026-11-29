import { createEffect, createMemo, Show } from "solid-js";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { SettingsCard } from "./patterns/SettingsCard";
import { SettingsRow } from "./patterns/SettingsRow";
import { Button } from "./primitives/Button";
import { Switch } from "./primitives/Switch";
import { rpc, updateSettings } from "./rpc";
import { showError, useStore } from "./store";
export function AppUpdateSettings() {
  const translationDictionary = useTranslationDictionary();
  const state = useStore((s) => s.appUpdate);
  const includeNightly = useStore((s) => s.settings.includeNightly);
  createEffect(
    () => [],
    () => {
      void rpc.request
        .getAppUpdate()
        .then((appUpdate) => {
          // An update event may arrive while the initial request is in flight.
          useStore.setState((s) =>
            s.appUpdate
              ? {}
              : {
                  appUpdate,
                },
          );
        })
        .catch(showError);
    },
  );
  return (
    <Show when={state()}>
      {(appUpdate) => {
        const busy = createMemo(() => {
          const current = appUpdate();
          return (
            current.status === "checking" || current.status === "preparing"
          );
        });
        const available = createMemo(() => Boolean(appUpdate().latest));
        const status = createMemo(() => {
          const current = appUpdate();
          return (
            current.error ??
            {
              idle:
                current.method === "disabled"
                  ? translationDictionary().appUpdateUnknown
                  : "",
              checking: translationDictionary().appUpdateChecking,
              current: translationDictionary().appUpdateCurrent,
              available: current.latest
                ? translationDictionary().appUpdateAvailable(current.latest)
                : "",
              preparing: translationDictionary().appUpdatePreparing,
              error: "",
            }[current.status]
          );
        });
        return (
          <SettingsCard
            aria-label={attributeValue(translationDictionary().appUpdateTitle)}
          >
            {appUpdate().method === "installer" && (
              <SettingsRow
                label={translationDictionary().appUpdateIncludeNightly}
              >
                <label>
                  <Switch
                    aria-label={attributeValue(
                      translationDictionary().appUpdateIncludeNightly,
                    )}
                    checked={includeNightly()}
                    disabled={busy()}
                    onChange={(event) =>
                      updateSettings({
                        includeNightly: event.currentTarget.checked,
                      })
                    }
                  />
                </label>
              </SettingsRow>
            )}
            <SettingsRow
              class="app-update"
              setting="app-update"
              label={
                <>
                  <div>
                    pig{" "}
                    <span class="app-update-version">
                      {appUpdate().version}
                    </span>
                  </div>
                  <div
                    class="app-update-status"
                    data-error={attributeValue(
                      appUpdate().error ? "" : undefined,
                    )}
                    role={appUpdate().error ? "alert" : "status"}
                    aria-live="polite"
                  >
                    {status()}
                  </div>
                </>
              }
            >
              {appUpdate().method !== "disabled" && (
                <Button
                  variant={available() ? "primary" : "secondary"}
                  disabled={busy()}
                  onClick={() =>
                    available()
                      ? rpc.send.installAppUpdate()
                      : rpc.send.checkAppUpdate()
                  }
                >
                  {available()
                    ? translationDictionary().appUpdateRestart
                    : translationDictionary().appUpdateCheck}
                </Button>
              )}
            </SettingsRow>
          </SettingsCard>
        );
      }}
    </Show>
  );
}
