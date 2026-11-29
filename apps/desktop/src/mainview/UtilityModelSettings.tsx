/** @jsxImportSource @solidjs/web */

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
type Selection = {
  provider: string;
  id: string;
} | null;
const selectionKey = (model: Selection) =>
  model ? JSON.stringify([model.provider, model.id]) : "";
export function ModelSelect(_props: {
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
    const value = _props.value;
    return typeof value === "string"
      ? JSON.stringify(value)
      : selectionKey(value);
  });
  const available = createMemo(
    () =>
      !_props.value ||
      _props.models.some((model) => selectionKey(model) === key()),
  );
  const q = createMemo(() => query().trim().toLowerCase());
  const name = (provider: string) =>
    providers().find((p) => p.id === provider)?.name ?? provider;
  const unavailableLabel = createMemo(() => {
    if (available()) return undefined;
    const value = _props.value;
    return value
      ? typeof value === "string"
        ? value
        : `${name(value.provider)} / ${value.id}`
      : undefined;
  });
  const visible = createMemo(() =>
    _props.models.filter(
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
    <SettingsCard
      class="utility-model-select"
      data-setting={attributeValue(_props.setting)}
    >
      <label for={id}>{_props.label}</label>
      <SearchField
        aria-label={attributeValue(translationDictionary()["Search models"])}
        placeholder={translationDictionary()["Search models"]}
        value={query()}
        onInput={(event) => setQuery(event.currentTarget.value)}
      />
      <Select
        id={id}
        value={key()}
        onChange={(event) => {
          const value = event.currentTarget.value,
            model = _props.models.find((item) => selectionKey(item) === value);
          _props.onChange(
            model
              ? {
                  provider: model.provider,
                  id: model.id,
                }
              : null,
          );
        }}
      >
        <option value="">
          {_props.emptyLabel ?? translationDictionary().None}
        </option>
        <Show when={unavailableLabel()}>
          {(label) => (
            <option value={key()} disabled>
              {label()} — {translationDictionary()["Model unavailable"]}
            </option>
          )}
        </Show>
        {
          <For each={groups()} keyed={(provider) => provider}>
            {(_item2, _index2) => (
              <optgroup label={name(_item2())}>
                {
                  <For
                    each={visible().filter(
                      (model) => model.provider === _item2(),
                    )}
                    keyed={(model) => selectionKey(model)}
                  >
                    {(_item, _index) => (
                      <option value={selectionKey(_item())}>
                        {_item().name} ({_item().id})
                      </option>
                    )}
                  </For>
                }
              </optgroup>
            )}
          </For>
        }
      </Select>
      {!available() && typeof _props.value !== "string" && (
        <p class="settings-hint" role="status">
          {
            translationDictionary()[
              "Reconnect the provider to use the saved model."
            ]
          }
        </p>
      )}
      {!_props.models.length && (
        <p class="settings-hint">
          {translationDictionary()["No connected models for this task."]}
        </p>
      )}
      {!!_props.models.length && !visible().length && (
        <p class="settings-hint">
          {translationDictionary()["No matching models"]}
        </p>
      )}
    </SettingsCard>
  );
}
export function ImageModelSettings(_props2: { onConnect: () => void }) {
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
          updateSettings({
            imageGenerationModel,
          })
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
        onClick={() => _props2.onConnect()}
      >
        {translationDictionary()["Connect a provider"]}
      </button>
    </>
  );
}
export function ClassificationSettings() {
  const translationDictionary = useTranslationDictionary();
  const _value = useStore((s) => s.bootstrap);
  const model = useStore((s) => s.settings.classificationModel ?? null);
  const [selected, setSelected] = createSignal<string>();
  const candidates = createMemo(() => {
    const bootstrap = _value();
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
        models={_value().classificationModels}
        value={model()}
        onChange={(classificationModel) =>
          updateSettings({
            classificationModel,
          })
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
        aria-label={attributeValue(
          translationDictionary()["Classification providers"],
        )}
      >
        {
          <For each={candidates()} keyed={(provider) => provider.id}>
            {(_item3, _index3) => (
              <button
                type="button"
                aria-pressed={attributeValue(current()?.id === _item3().id)}
                onClick={() => setSelected(_item3().id)}
              >
                <ProviderIcon provider={_item3().id} size={16} />
                {_item3().name}
                {_item3().configured && (
                  <span
                    class="provider-dot"
                    role="img"
                    aria-label={attributeValue(
                      translationDictionary().Connected,
                    )}
                  />
                )}
              </button>
            )}
          </For>
        }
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
