/** @jsxImportSource @solidjs/web */

import { createMemo, createSignal, For, Show } from "solid-js";
import {
  isModelEnabled,
  modelKey,
  replaceModelVisibility,
} from "../shared/models";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { ChevronDown, RefreshCw } from "./lucide";
import { formatTokens, ModelSettings } from "./ModelSettings";
import { SearchField } from "./primitives/SearchField";
import { Switch } from "./primitives/Switch";
import { refresh, rpc } from "./rpc";
import { showError, useStore } from "./store";
import { modelVisibility } from "./ui-mutations";
export function ProviderModels(_props: {
  provider: string;
  connected: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const _value = useStore((s) => s.bootstrap);
  const name = createMemo(
    () =>
      _value().providers.find((p) => p.id === _props.provider)?.name ??
      _props.provider,
  );
  const [query, setQuery] = createSignal("");
  const [open, setOpen] = createSignal<string>();
  const [refreshing, setRefreshing] = createSignal(false);
  let refreshingNow = false;
  const group = createMemo(() =>
    _value().models.filter((model) => model.provider === _props.provider),
  );
  const visible = createMemo(() =>
    group().filter((model) =>
      `${model.name} ${model.id}`
        .toLowerCase()
        .includes(query().trim().toLowerCase()),
    ),
  );
  const enabledCount = createMemo(
    () =>
      group().filter((model) => isModelEnabled(model, _value().disabledModels))
        .length,
  );
  const visibleEnabledCount = createMemo(
    () =>
      visible().filter((model) =>
        isModelEnabled(model, _value().disabledModels),
      ).length,
  );
  const allVisibleEnabled = createMemo(
    () => visible().length > 0 && visibleEnabledCount() === visible().length,
  );
  const partiallyEnabled = createMemo(
    () => visibleEnabledCount() > 0 && visibleEnabledCount() < visible().length,
  );
  async function update(ids: string[], enabled: boolean) {
    const provider = _props.provider,
      models = group();
    const keys = ids.map((id) =>
      modelKey({
        provider,
        id,
      }),
    );
    if (!keys.length) return;
    const allKeys = models.map(modelKey);
    const before = useStore
      .getState()
      .bootstrap.disabledModels.filter((key) => allKeys.includes(key));
    const desired = replaceModelVisibility(before, keys, enabled ? [] : keys);
    const merge = (disabled: string[]) =>
      useStore.setState((state) => ({
        bootstrap: {
          ...state.bootstrap,
          disabledModels: replaceModelVisibility(
            state.bootstrap.disabledModels,
            allKeys,
            disabled,
          ),
        },
      }));
    await modelVisibility.change(provider, before, desired, merge, async () => {
      try {
        for (const value of [true, false]) {
          const ids = models
            .filter((model) => desired.includes(modelKey(model)) !== value)
            .map((model) => model.id);
          for (let start = 0; start < ids.length; start += 1000)
            await rpc.request.setModelsEnabled({
              provider,
              ids: ids.slice(start, start + 1000),
              enabled: value,
            });
        }
        return desired;
      } catch (error) {
        showError(error);
        return (await rpc.request.bootstrap()).disabledModels.filter((key) =>
          allKeys.includes(key),
        );
      }
    });
  }
  async function refreshModels() {
    if (refreshingNow) return;
    const provider = _props.provider;
    refreshingNow = true;
    setRefreshing(true);
    try {
      await rpc.request.refreshProviderModels({
        provider,
      });
      await refresh();
    } catch (error) {
      showError(error);
    } finally {
      refreshingNow = false;
      setRefreshing(false);
    }
  }
  return (
    <fieldset
      class="provider-model-panel"
      aria-label={attributeValue(
        translationDictionary().providerModels(name()),
      )}
    >
      <div class="provider-section-heading">
        <h3>{translationDictionary().Models}</h3>
        {!!group().length && (
          <small
            aria-description={attributeValue(
              translationDictionary().modelsEnabled(
                enabledCount(),
                group().length,
              ),
            )}
          >
            {enabledCount()}/{group().length}
          </small>
        )}
        <button
          type="button"
          class="provider-model-refresh"
          data-refreshing={attributeValue(refreshing() || undefined)}
          aria-busy={attributeValue(refreshing())}
          aria-label={attributeValue(
            refreshing()
              ? translationDictionary()["Refreshing models…"]
              : translationDictionary()["Refresh models"],
          )}
          disabled={refreshing()}
          onClick={() => void refreshModels()}
        >
          <RefreshCw
            size={14}
            class="provider-model-refresh-icon"
            aria-hidden="true"
          />
        </button>
      </div>
      {!group().length ? (
        <p class="model-list-empty">
          {_props.connected
            ? translationDictionary()["No models available"]
            : translationDictionary()[
                "Connect this provider to choose its models."
              ]}
        </p>
      ) : (
        <>
          <div class="provider-model-toolbar">
            <SearchField
              variant="inline"
              class="provider-model-search"
              aria-label={attributeValue(
                translationDictionary().searchProviderModels(name()),
              )}
              placeholder={translationDictionary()["Filter models"]}
              value={query()}
              onInput={(event) => setQuery(event.currentTarget.value)}
              onClear={() => setQuery("")}
              clearLabel={translationDictionary()["Clear model filter"]}
            />
            <span class="provider-model-count">
              {query().trim()
                ? translationDictionary().modelCount(visible().length, true)
                : translationDictionary().modelCount(group().length, false)}
            </span>
          </div>
          <label class="provider-model-row provider-model-select-all">
            <span class="provider-model-name">
              {query().trim()
                ? translationDictionary()["All matching models"]
                : translationDictionary()["All models"]}
            </span>
            <Switch
              checked={allVisibleEnabled()}
              mixed={partiallyEnabled()}
              disabled={!visible().length}
              onChange={(event) =>
                void update(
                  visible().map((model) => model.id),
                  event.currentTarget.checked,
                )
              }
            />
          </label>
          <div class="provider-model-list">
            {
              <For
                each={visible()}
                keyed={(model) => {
                  const key = modelKey(model);
                  return key;
                }}
              >
                {(_item, _index) => {
                  const key = createMemo(() => modelKey(_item()));
                  const expanded = createMemo(() => open() === key());
                  return (
                    <div class="provider-model-item">
                      <div class="provider-model-line">
                        <label
                          class="provider-model-row"
                          aria-description={attributeValue(_item().id)}
                        >
                          <span class="provider-model-name">
                            {_item().name}
                          </span>
                          <Show when={_item().contextWindow}>
                            {(contextWindow) => (
                              <small class="provider-model-limits">
                                {formatTokens(contextWindow())}
                                <Show when={_item().maxTokens}>
                                  {(maxTokens) =>
                                    ` · ${formatTokens(maxTokens())}`
                                  }
                                </Show>
                              </small>
                            )}
                          </Show>
                          <Switch
                            checked={isModelEnabled(
                              _item(),
                              _value().disabledModels,
                            )}
                            onChange={(event) =>
                              void update(
                                [_item().id],
                                event.currentTarget.checked,
                              )
                            }
                          />
                        </label>
                        <button
                          type="button"
                          class="provider-model-expand"
                          aria-expanded={attributeValue(expanded())}
                          aria-label={attributeValue(
                            translationDictionary().modelSettings(_item().name),
                          )}
                          onClick={() =>
                            setOpen(expanded() ? undefined : key())
                          }
                        >
                          <ChevronDown size={14} />
                        </button>
                      </div>
                      {expanded() && <ModelSettings model={_item()} />}
                    </div>
                  );
                }}
              </For>
            }
            {!visible().length && (
              <p class="model-list-empty">
                {translationDictionary()["No matching models"]}
              </p>
            )}
          </div>
        </>
      )}
    </fieldset>
  );
}
