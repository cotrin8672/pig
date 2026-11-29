/** @jsxImportSource @solidjs/web */

import { createMemo, For } from "solid-js";
import { displayedEffort, effortLabels } from "../shared/effort";
import type { ModelOverride } from "../shared/model-overrides";
import { modelKey } from "../shared/models";
import type { Effort, ModelInfo } from "../shared/rpc-schema";
import { EffortSlider } from "./EffortSlider";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { RotateCcw } from "./lucide";
import { Chip } from "./primitives/Chip";
import { Select } from "./primitives/Select";
import { Switch } from "./primitives/Switch";
import { TextField } from "./primitives/TextField";
import { refresh, rpc } from "./rpc";
import { showError, useStore } from "./store";
import { defaultEfforts, modelOverrides } from "./ui-mutations";

const contextPresets = [128_000, 200_000, 256_000, 500_000, 1_000_000];
const outputPresets = [8_000, 16_000, 32_000, 64_000, 128_000];
// Decimal units like provider docs: 128k = 128000.
export const formatTokens = (n: number) =>
  n >= 1_000_000
    ? `${+(n / 1_000_000).toFixed(2)}M`
    : n >= 1000
      ? `${+(n / 1000).toFixed(1)}k`
      : `${n}`;
function Reset(_props: { onClick: () => void }) {
  const translationDictionary = useTranslationDictionary();
  return (
    <button
      type="button"
      class="model-setting-reset"
      aria-label={attributeValue(translationDictionary()["Reset to default"])}
      onClick={() => _props.onClick()}
    >
      <RotateCcw size={12} />
    </button>
  );
}
function TokenField(_props2: {
  label: string;
  value?: number;
  presets: number[];
  overridden: boolean;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <fieldset class="model-setting">
      <legend>
        {_props2.label}
        {_props2.overridden && (
          <Reset onClick={() => _props2.onChange(undefined)} />
        )}
      </legend>
      <div class="model-setting-chips">
        {
          <For each={_props2.presets} keyed={(preset) => preset}>
            {(_item, _index) => (
              <button
                type="button"
                aria-pressed={attributeValue(_props2.value === _item())}
                onClick={() => _props2.onChange(_item())}
              >
                {formatTokens(_item())}
              </button>
            )}
          </For>
        }
      </div>
      <For each={[_props2.value]}>
        {(initial) => (
          <TextField
            type="number"
            min={1}
            step={1}
            aria-label={attributeValue(_props2.label)}
            ref={(input) => {
              if (initial !== undefined) input.defaultValue = String(initial);
            }}
            onBlur={(event) => {
              const next = Number(event.currentTarget.value);
              if (Number.isInteger(next) && next > 0 && next !== _props2.value)
                _props2.onChange(next);
              else
                event.currentTarget.value =
                  _props2.value === undefined ? "" : String(_props2.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
        )}
      </For>
    </fieldset>
  );
}
export function ModelSettings(_props3: { model: ModelInfo }) {
  const translationDictionary = useTranslationDictionary();
  const override = useStore<ModelOverride>(
    (s) => s.bootstrap.modelOverrides[modelKey(_props3.model)] ?? {},
  );
  function save(patch: Partial<ModelOverride>, replace = false) {
    const { provider, id } = _props3.model;
    const key = modelKey({ provider, id });
    const confirmed = useStore.getState().bootstrap.modelOverrides[key] ?? {};
    const next: ModelOverride = { ...(replace ? {} : confirmed), ...patch };
    for (const [field, value] of Object.entries(next))
      if (value === undefined) Reflect.deleteProperty(next, field);
    // Shown at once; the derived model fields catch up after the write.
    void modelOverrides.change(
      key,
      confirmed,
      next,
      (value) =>
        useStore.setState((state) => ({
          bootstrap: {
            ...state.bootstrap,
            modelOverrides: {
              ...state.bootstrap.modelOverrides,
              [key]: value,
            },
          },
        })),
      async () => {
        await rpc.request.setModelOverride({
          provider,
          id,
          override: next,
        });
        void refresh().catch(showError);
        return next;
      },
    );
  }
  function setDefaultEffort(effort: Effort | null) {
    const model = _props3.model,
      { provider, id } = model;
    const key = modelKey(model);
    const confirmed = model.defaultEffort ?? null;
    const original = {
      defaultEffort: model.defaultEffort,
      effectiveDefaultEffort: model.effectiveDefaultEffort,
    };
    const publish = (value: Effort | null) =>
      useStore.setState((state) => ({
        bootstrap: {
          ...state.bootstrap,
          models: state.bootstrap.models.map((item) =>
            modelKey(item) !== key
              ? item
              : value === confirmed
                ? {
                    ...item,
                    ...original,
                  }
                : value === null
                  ? {
                      ...item,
                      defaultEffort: undefined,
                    }
                  : {
                      ...item,
                      defaultEffort: value,
                      effectiveDefaultEffort: value,
                    },
          ),
        },
      }));
    return defaultEfforts.change(key, confirmed, effort, publish, async () => {
      await rpc.request.setDefaultEffort({
        provider,
        id,
        effort,
      });
      // The inherited level after a reset is recomputed by the host.
      void refresh().catch(showError);
      return effort;
    });
  }
  const contextWindow = createMemo(
    () => override().contextWindow ?? _props3.model.contextWindow,
  );
  const maxTokens = createMemo(
    () => override().maxTokens ?? _props3.model.maxTokens,
  );
  const vision = createMemo(() => {
    const input = override().input;
    return input ? input.includes("image") : !!_props3.model.vision;
  });
  const effortLevels = createMemo(() => _props3.model.effortLevels ?? []);
  const adaptive = createMemo(
    () =>
      override().compat?.forceAdaptiveThinking ??
      _props3.model.adaptiveThinking,
  );
  return (
    <div class="model-settings">
      {/* biome-ignore lint/a11y/noLabelWithoutControl: The native For owns the nested TextField input. */}
      <label class="model-setting">
        <span class="model-setting-label">
          {translationDictionary().Alias}
          {override().name && (
            <Reset
              onClick={() =>
                save({
                  name: undefined,
                })
              }
            />
          )}
        </span>
        <For each={[override().name]}>
          {(initial) => (
            <TextField
              ref={(input) => {
                if (initial !== undefined) input.defaultValue = initial;
              }}
              placeholder={_props3.model.id}
              maxlength={60}
              onBlur={(event) => {
                const name = event.currentTarget.value.trim();
                if (name !== (override().name ?? ""))
                  save({
                    name: name || undefined,
                  });
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          )}
        </For>
      </label>
      <div class="model-setting-pair">
        <TokenField
          label={translationDictionary()["Context window"]}
          value={contextWindow()}
          presets={contextPresets}
          overridden={override().contextWindow !== undefined}
          onChange={(contextWindow) =>
            save({
              contextWindow,
            })
          }
        />
        <TokenField
          label={translationDictionary()["Max output"]}
          value={maxTokens()}
          presets={outputPresets}
          overridden={override().maxTokens !== undefined}
          onChange={(maxTokens) =>
            save({
              maxTokens,
            })
          }
        />
      </div>
      {effortLevels().length > 0 && (
        <fieldset class="model-setting">
          <legend>
            {translationDictionary()["Thinking levels"]}
            {override().thinkingLevelMap && (
              <Reset
                onClick={() =>
                  save({
                    thinkingLevelMap: undefined,
                  })
                }
              />
            )}
          </legend>
          <div class="model-setting-chips">
            {
              <For each={effortLevels()} keyed={(level) => level}>
                {(_item2, _index2) => (
                  <Chip variant="tag">{effortLabels[_item2()]}</Chip>
                )}
              </For>
            }
          </div>
        </fieldset>
      )}
      {effortLevels().length > 1 && (
        <div class="model-setting">
          <span class="model-setting-label">
            {translationDictionary()["Default reasoning effort"]}
            {_props3.model.defaultEffort ? (
              <Reset onClick={() => void setDefaultEffort(null)} />
            ) : (
              <small class="muted">{translationDictionary().Inherited}</small>
            )}
          </span>
          <EffortSlider
            levels={effortLevels()}
            value={displayedEffort(
              _props3.model.effectiveDefaultEffort ?? effortLevels()[0],
              effortLevels(),
            )}
            onCommit={(effort) => setDefaultEffort(effort)}
          />
        </div>
      )}
      {adaptive() !== undefined && (
        <label class="model-setting model-setting-inline">
          <span class="model-setting-label">
            {translationDictionary()["Thinking protocol"]}
            {override().compat && (
              <Reset
                onClick={() =>
                  save({
                    compat: undefined,
                  })
                }
              />
            )}
          </span>
          <Select
            value={adaptive() ? "adaptive" : "standard"}
            onChange={(event) =>
              save({
                compat: {
                  forceAdaptiveThinking:
                    event.currentTarget.value === "adaptive",
                },
              })
            }
          >
            <option value="standard">{translationDictionary().Standard}</option>
            <option value="adaptive">{translationDictionary().Adaptive}</option>
          </Select>
        </label>
      )}
      <label class="provider-model-row model-setting-inline">
        <span class="provider-model-name">
          {translationDictionary().Images}
          {override().input && (
            <Reset
              onClick={() =>
                save({
                  input: undefined,
                })
              }
            />
          )}
        </span>
        <Switch
          checked={vision()}
          onChange={(event) =>
            save({
              input: event.currentTarget.checked ? ["text", "image"] : ["text"],
            })
          }
        />
      </label>
      {Object.keys(override()).length > 0 && (
        <button
          type="button"
          class="model-settings-reset-all"
          onClick={() => save({}, true)}
        >
          <RotateCcw size={12} />{" "}
          {translationDictionary()["Reset all settings"]}
        </button>
      )}
    </div>
  );
}
