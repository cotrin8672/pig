import ChevronDown from "@lucide/solid/icons/chevron-down";
import RefreshCw from "@lucide/solid/icons/refresh-cw";
import { createMemo, createSignal, For, Show } from "solid-js";
import {
  isModelEnabled,
  modelKey,
  replaceModelVisibility,
} from "../shared/models";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { formatTokens, ModelSettings } from "./ModelSettings";
import { SearchField } from "./primitives/SearchField";
import { Switch } from "./primitives/Switch";
import { refresh, rpc } from "./rpc";
import { showError, useStore } from "./store";
import { modelVisibility } from "./ui-mutations";
export function ProviderModels(props: {
  provider: string;
  connected: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const bootstrap = useStore((s) => s.bootstrap);
  const name = createMemo(
    () =>
      bootstrap().providers.find((p) => p.id === props.provider)?.name ??
      props.provider,
  );
  const [query, setQuery] = createSignal("");
  const [open, setOpen] = createSignal<string>();
  const [refreshing, setRefreshing] = createSignal(false);
  let refreshingNow = false;
  const group = createMemo(() =>
    bootstrap().models.filter((model) => model.provider === props.provider),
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
      group().filter((model) =>
        isModelEnabled(model, bootstrap().disabledModels),
      ).length,
  );
  const visibleEnabledCount = createMemo(
    () =>
      visible().filter((model) =>
        isModelEnabled(model, bootstrap().disabledModels),
      ).length,
  );
  const allVisibleEnabled = createMemo(
    () => visible().length > 0 && visibleEnabledCount() === visible().length,
  );
  const partiallyEnabled = createMemo(
    () => visibleEnabledCount() > 0 && visibleEnabledCount() < visible().length,
  );
  async function update(ids: string[], enabled: boolean) {
    const provider = props.provider,
      models = group();
    const keys = ids.map((id) => modelKey({ provider, id }));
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
    const provider = props.provider;
    refreshingNow = true;
    setRefreshing(true);
    try {
      await rpc.request.refreshProviderModels({ provider });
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
      aria-label={translationDictionary().providerModels(name())}
    >
      <div class="provider-section-heading">
        <h3>{translationDictionary().Models}</h3>
        {!!group().length && (
          <small
            aria-description={translationDictionary().modelsEnabled(
              enabledCount(),
              group().length,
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
          aria-label={
            refreshing()
              ? translationDictionary()["Refreshing models…"]
              : translationDictionary()["Refresh models"]
          }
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
          {props.connected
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
              aria-label={translationDictionary().searchProviderModels(name())}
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
            <For
              each={visible()}
              keyed={(model) => {
                const key = modelKey(model);
                return key;
              }}
            >
              {(item) => {
                const key = createMemo(() => modelKey(item()));
                const expanded = createMemo(() => open() === key());
                return (
                  <div class="provider-model-item">
                    <div class="provider-model-line">
                      <label
                        class="provider-model-row"
                        aria-description={item().id}
                      >
                        <span class="provider-model-name">{item().name}</span>
                        <Show when={item().contextWindow}>
                          {(contextWindow) => (
                            <small class="provider-model-limits">
                              {formatTokens(contextWindow())}
                              <Show when={item().maxTokens}>
                                {(maxTokens) =>
                                  ` · ${formatTokens(maxTokens())}`
                                }
                              </Show>
                            </small>
                          )}
                        </Show>
                        <Switch
                          checked={isModelEnabled(
                            item(),
                            bootstrap().disabledModels,
                          )}
                          onChange={(event) =>
                            void update(
                              [item().id],
                              event.currentTarget.checked,
                            )
                          }
                        />
                      </label>
                      <button
                        type="button"
                        class="provider-model-expand"
                        aria-expanded={attributeValue(expanded())}
                        aria-label={translationDictionary().modelSettings(
                          item().name,
                        )}
                        onClick={() => setOpen(expanded() ? undefined : key())}
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>
                    {expanded() && <ModelSettings model={item()} />}
                  </div>
                );
              }}
            </For>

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
