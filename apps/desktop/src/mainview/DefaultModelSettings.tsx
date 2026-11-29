/** @jsxImportSource @solidjs/web */
import { createMemo } from "solid-js";
import { defaultAccountModels } from "../shared/models";
import { useTranslationDictionary } from "./i18n";
import { rpc } from "./rpc";
import { useStore } from "./store";
import { ModelSelect } from "./UtilityModelSettings";
import { defaultModelPreference } from "./ui-mutations";
export function DefaultModelSettings() {
  const translationDictionary = useTranslationDictionary();
  const bootstrap = useStore((s) => s.bootstrap);
  const defaultModel = createMemo(() => bootstrap().defaultModel ?? null);
  return (
    <>
      <ModelSelect
        label={translationDictionary()["Default model"]}
        setting="default-model"
        models={defaultAccountModels(bootstrap())}
        value={defaultModel()}
        emptyLabel={translationDictionary().Automatic}
        onChange={(model) => {
          const confirmed = useStore.getState().bootstrap.defaultModel ?? null;
          void defaultModelPreference.change(
            "default",
            confirmed,
            model,
            (value) =>
              useStore.setState((state) => ({
                bootstrap: {
                  ...state.bootstrap,
                  defaultModel: value,
                },
              })),
            () =>
              rpc.request.setDefaultModel({
                model,
              }),
          );
        }}
      />
      <p class="settings-hint">
        {
          translationDictionary()[
            "Used for new chats. Existing chats keep their model."
          ]
        }
      </p>
    </>
  );
}
