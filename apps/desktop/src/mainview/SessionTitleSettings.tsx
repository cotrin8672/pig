import { createMemo, Show } from "solid-js";
import { defaultAccountModels, modelKey } from "../shared/models";
import { npmName } from "../shared/packages";
import { ARCHIMEDES_SESSION_NAME } from "../shared/supported-extensions";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { SettingsCard } from "./patterns/SettingsCard";
import { rpc } from "./rpc";
import { useStore } from "./store";
import { ModelSelect } from "./UtilityModelSettings";
import { sessionTitlePreference } from "./ui-mutations";

const setting = "session-title-model";
export function SessionTitleSettings() {
  const translationDictionary = useTranslationDictionary();
  const bootstrap = useStore((s) => s.bootstrap);
  const installed = useStore((s) =>
    s.installed.some(
      (pkg) =>
        pkg.scope === "user" &&
        (pkg.name === ARCHIMEDES_SESSION_NAME ||
          npmName(pkg.source) === ARCHIMEDES_SESSION_NAME),
    ),
  );
  return (
    <Show
      when={installed()}
      fallback={
        <SettingsCard
          class="utility-model-select"
          data-setting={attributeValue(setting)}
          tabindex={-1}
          aria-labelledby={attributeValue(`${setting}-label`)}
          aria-describedby={attributeValue(`${setting}-hint`)}
        >
          <strong id={`${setting}-label`}>
            {translationDictionary().sessionTitleModel}
          </strong>
          <p id={`${setting}-hint`} class="settings-hint">
            {translationDictionary().sessionTitleInstall}
          </p>
        </SettingsCard>
      }
    >
      {(_visible) => {
        const models = createMemo(() => defaultAccountModels(bootstrap()));
        const reference = createMemo(
          () => bootstrap().sessionTitleModel ?? null,
        );
        const value = createMemo(() => {
          const configuredModel = reference();
          return configuredModel
            ? (models().find(
                (model) =>
                  modelKey(model).toLowerCase() ===
                  configuredModel.toLowerCase(),
              ) ?? configuredModel)
            : null;
        });
        return (
          <>
            <ModelSelect
              label={translationDictionary().sessionTitleModel}
              setting={setting}
              models={models()}
              value={value()}
              emptyLabel={translationDictionary().sessionTitleChatModel}
              onChange={(model) => {
                void sessionTitlePreference.change(
                  setting,
                  useStore.getState().bootstrap.sessionTitleModel ?? null,
                  model ? modelKey(model) : null,
                  (sessionTitleModel) =>
                    useStore.setState((s) => ({
                      bootstrap: {
                        ...s.bootstrap,
                        sessionTitleModel,
                      },
                    })),
                  () =>
                    rpc.request.setSessionTitleModel({
                      model,
                    }),
                );
              }}
            />
            <p class="settings-hint">
              {translationDictionary().sessionTitleDisclosure}
            </p>
          </>
        );
      }}
    </Show>
  );
}
