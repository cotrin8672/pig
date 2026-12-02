import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";
import type { UtilityModelInfo } from "../shared/rpc-schema";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { ProviderIcon } from "./ProviderIcon";
import { ProviderDetail } from "./Providers";
import { SettingsCard } from "./patterns/SettingsCard";
import { SearchField } from "./primitives/SearchField";
import { Select } from "./primitives/Select";
import { updateSettings } from "./rpc";
import { useStore } from "./store";
import "./settings.css";
type Selection = { provider: string; id: string } | null;
const selectionKey = (model: Selection) =>
  model ? JSON.stringify([model.provider, model.id]) : "";
export function ModelSelect(props: {
  label: string;
  /** Search palette target id, see settings-search.ts. */
  setting?: string;
  models: UtilityModelInfo[];
  value: Selection | string;
  onChange: (value: Selection) => void;
  emptyLabel?: string;
}) {
  const translationDictionary = useTranslationDictionary();
  const id = createUniqueId();
  const providers = useStore((s) => s.bootstrap.providers);
  const [query, setQuery] = createSignal("");
  const key = createMemo(() => {
    const value = props.value;
    return typeof value === "string"
      ? JSON.stringify(value)
      : selectionKey(value);
  });
  const available = createMemo(
    () =>
      !props.value ||
      props.models.some((model) => selectionKey(model) === key()),
  );
  const q = createMemo(() => query().trim().toLowerCase());
  const name = (provider: string) =>
    providers().find((p) => p.id === provider)?.name ?? provider;
  const unavailableLabel = createMemo(() => {
    if (available()) return undefined;
    const value = props.value;
    return value
      ? typeof value === "string"
        ? value
        : `${name(value.provider)} / ${value.id}`
      : undefined;
  });
  const visible = createMemo(() =>
    props.models.filter(
      (model) =>
        selectionKey(model) === key() ||
        `${model.name} ${model.id} ${name(model.provider)}`
          .toLowerCase()
          .includes(q()),
    ),
  );
  const groups = createMemo(() => [
    ...new Set(visible().map((model) => model.provider)),
  ]);
  return (
    <SettingsCard class="utility-model-select" data-setting={props.setting}>
      <label for={id}>{props.label}</label>
      <SearchField
        aria-label={translationDictionary()["Search models"]}
        placeholder={translationDictionary()["Search models"]}
        value={query()}
        onInput={(event) => setQuery(event.currentTarget.value)}
      />
      <Select
        id={id}
        value={key()}
        onChange={(event) => {
          const value = event.currentTarget.value,
            model = props.models.find((item) => selectionKey(item) === value);
          props.onChange(
            model ? { provider: model.provider, id: model.id } : null,
          );
        }}
      >
        <option value="">
          {props.emptyLabel ?? translationDictionary().None}
        </option>
        <Show when={unavailableLabel()}>
          {(label) => (
            <option value={key()} disabled>
              {label()} — {translationDictionary()["Model unavailable"]}
            </option>
          )}
        </Show>

        <For each={groups()}>
          {(item) => (
            <optgroup label={name(item)}>
              <For
                each={visible().filter((model) => model.provider === item)}
                keyed={(model) => selectionKey(model)}
              >
                {(item) => (
                  <option value={selectionKey(item())}>
                    {item().name} ({item().id})
                  </option>
                )}
              </For>
            </optgroup>
          )}
        </For>
      </Select>
      {!available() && typeof props.value !== "string" && (
        <p class="settings-hint" role="status">
          {
            translationDictionary()[
              "Reconnect the provider to use the saved model."
            ]
          }
        </p>
      )}
      {!props.models.length && (
        <p class="settings-hint">
          {translationDictionary()["No connected models for this task."]}
        </p>
      )}
      {!!props.models.length && !visible().length && (
        <p class="settings-hint">
          {translationDictionary()["No matching models"]}
        </p>
      )}
    </SettingsCard>
  );
}
export function ImageModelSettings(props: { onConnect: () => void }) {
  const translationDictionary = useTranslationDictionary();
  const models = useStore((s) => s.bootstrap.imageModels);
  const selected = useStore((s) => s.settings.imageGenerationModel ?? null);
  return (
    <>
      <ModelSelect
        label={translationDictionary()["Image generation model"]}
        models={models() ?? []}
        value={selected()}
        onChange={(imageGenerationModel) =>
          updateSettings({ imageGenerationModel })
        }
      />
      <p class="settings-hint">
        {
          translationDictionary()[
            "Choose an image generation model from connected providers."
          ]
        }
      </p>
      <button
        class="utility-provider-link"
        type="button"
        onClick={() => props.onConnect()}
      >
        {translationDictionary()["Connect a provider"]}
      </button>
    </>
  );
}
export function ClassificationSettings() {
  const translationDictionary = useTranslationDictionary();
  const currentBootstrap = useStore((s) => s.bootstrap);
  const model = useStore((s) => s.settings.classificationModel ?? null);
  const [selected, setSelected] = createSignal<string>();
  const candidates = createMemo(() => {
    const bootstrap = currentBootstrap();
    return bootstrap.providers
      .filter((p) => bootstrap.classificationProviders.includes(p.id))
      .sort(
        (a, b) =>
          Number(b.configured) - Number(a.configured) ||
          a.name.localeCompare(b.name),
      );
  });
  const current = createMemo(
    () =>
      candidates().find((p) => p.id === (selected() ?? model()?.provider)) ??
      candidates()[0],
  );
  return (
    <>
      <ModelSelect
        label={translationDictionary()["Classification model"]}
        models={currentBootstrap().classificationModels}
        value={model()}
        onChange={(classificationModel) =>
          updateSettings({ classificationModel })
        }
      />
      <p class="settings-hint">
        {
          translationDictionary()[
            "Connect a classification provider, then choose a model such as Jev. Credentials are shared with Providers."
          ]
        }
      </p>
      <nav
        class="classification-providers"
        aria-label={translationDictionary()["Classification providers"]}
      >
        <For each={candidates()} keyed={(provider) => provider.id}>
          {(item) => (
            <button
              type="button"
              aria-pressed={attributeValue(current()?.id === item().id)}
              onClick={() => setSelected(item().id)}
            >
              <ProviderIcon provider={item().id} size={16} />
              {item().name}
              {item().configured && (
                <span
                  class="provider-dot"
                  role="img"
                  aria-label={translationDictionary().Connected}
                />
              )}
            </button>
          )}
        </For>
      </nav>
      <Show
        when={current()}
        fallback={
          <p class="settings-hint">
            {translationDictionary()["No classification providers available."]}
          </p>
        }
      >
        {(provider) => (
          <SettingsCard class="utility-provider">
            <For each={[provider()]} keyed={(entry) => entry.id}>
              {(entry) => (
                <ProviderDetail provider={entry()}>{false}</ProviderDetail>
              )}
            </For>
          </SettingsCard>
        )}
      </Show>
    </>
  );
}
