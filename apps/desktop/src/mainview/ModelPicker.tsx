import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import {
  accountModelKey,
  accountSourceKey,
  providerAccountSources,
  selectionKey,
} from "../shared/account-models";
import { effortLabels } from "../shared/effort";
import type { ModelSelection } from "../shared/rpc-schema";
import { useAccountColor } from "./account-color";
import {
  type AccountModel,
  accountLocked,
  accountModelSources,
} from "./account-picker";
import { EffortChip } from "./EffortChip";
import { EffortPicker } from "./EffortPicker";
import { EffortSlider } from "./EffortSlider";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import {
  Brain,
  ChevronDown,
  Clock3,
  Image,
  Lock,
  LogIn,
  SquarePen,
  Zap,
} from "./lucide";
import type { ModelPickerSnapshot } from "./model-picker-view";
import { changeSelection, usePicker } from "./Picker";
import { ProviderIcon } from "./ProviderIcon";
import { PickerOption } from "./patterns/PickerOption";
import { SearchField } from "./primitives/SearchField";
import { startProviderLogin } from "./provider-login";
import {
  ensureSessionRuntime,
  openChat,
  requestSelection,
  rpc,
  updateSettings,
  updateUiPreferences,
} from "./rpc";
import { showError, useStore } from "./store";
import { useTooltip } from "./Tooltip";
import "./provider-accounts.css";

/** Keeps the panel inside the pane that clips it (panes hide overflow). */
function usePanelRoom(
  open: Accessor<boolean>,
  picker: Accessor<HTMLElement | null | undefined>,
  panel: Accessor<HTMLElement | null | undefined>,
) {
  createEffect(
    createMemo(() => [open(), picker(), panel()] as const, {
      equals: shallow,
    }),
    ([opened, anchor, element]) => {
      if (!opened || !anchor || !element) return;
      const bounds = anchor.closest<HTMLElement>(".pane-view");
      const fit = () => {
        const left = bounds?.getBoundingClientRect().left ?? 0;
        element.style.setProperty(
          "--model-panel-room",
          `${Math.floor(anchor.getBoundingClientRect().right - left - 8)}px`,
        );
      };
      fit();
      const observer = new ResizeObserver(fit);
      observer.observe(anchor);
      if (bounds) observer.observe(bounds);
      return () => observer.disconnect();
    },
  );
}

/** Scrolls the highlighted model name when it is cut off. */
function updateMarquee(row: Element | null | undefined) {
  const name = row?.querySelector<HTMLElement>(".model-option-name");
  if (!name) return;
  const distance = name.scrollWidth - name.clientWidth;
  if (distance <= 1) {
    delete name.dataset.overflow;
    return;
  }
  name.dataset.overflow = "";
  name.style.setProperty("--marquee-distance", `${distance}px`);
  name.style.setProperty(
    "--marquee-duration",
    `${(2 + distance / 30).toFixed(2)}s`,
  );
}
export const ModelPicker = function ModelPicker(_props: {
  snapshot?: ModelPickerSnapshot;
  selection?: ModelSelection;
  onSelect?: (selection: ModelSelection) => void;
}) {
  const translationDictionary = useTranslationDictionary();
  const accountColor = useAccountColor();
  const current = createMemo<ModelSelection>(
    () =>
      _props.selection ??
      _props.snapshot ?? {
        effort: "off",
        effortLevels: [],
      },
  );
  const bootstrap = useStore((state) => state.bootstrap);
  const fastMode = useStore((state) => state.settings.fastMode);
  const { ref, element, close, open, present, toggle } = usePicker();
  createEffect(
    createMemo(() => {
      const snapshot = _props.snapshot;
      return open() && snapshot?.suspended ? snapshot.address : undefined;
    }),
    (address) => {
      if (address) void ensureSessionRuntime(address).catch(showError);
    },
  );
  const sources = createMemo(() =>
    present() ? accountModelSources(bootstrap(), _props.snapshot) : [],
  );
  const choices = createMemo(() =>
    sources().flatMap((source) =>
      source.configured
        ? source.models.map((model) => ({
            source,
            model,
          }))
        : [],
    ),
  );
  const choiceKey = ({ source, model }: AccountModel) =>
    accountModelKey(model, source.accountId);
  const recent = createMemo(() =>
    (bootstrap().desktop.recentModels ?? []).flatMap((key) => {
      const choice = choices().find((choice) => choiceKey(choice) === key);
      return choice ? [choice] : [];
    }),
  );
  const currentSource = createMemo(() =>
    sources().find(
      (source) =>
        source.key ===
        accountSourceKey(current().model?.provider ?? "", current().accountId),
    ),
  );
  // The closed trigger needs an account label, never the model catalog.
  const provider = createMemo(() =>
    bootstrap().providers.find(
      (entry) => entry.id === current().model?.provider,
    ),
  );
  const currentLabel = createMemo(() => {
    const entry = provider(),
      selection = current();
    return entry
      ? providerAccountSources(entry).find(
          (source) => source.accountId === selection.accountId,
        )?.label
      : selection.model?.provider;
  });
  const [query, setQuery] = createSignal("");
  const [source, setSource] = createSignal<string>();
  const [highlight, setHighlight] = createSignal(-1);
  const search = {
    current: null,
  } as {
    current: HTMLInputElement | null;
  };
  const [list, setList] = createSignal<HTMLDivElement | null>(null);
  const listId = createUniqueId();
  const [panel, setPanel] = createSignal<HTMLDivElement>();
  usePanelRoom(open, element, panel);
  const tooltip = useTooltip();
  // The rail shows only icons in narrow panels; then the name moves to a Tooltip.
  const railTip = (label: string, description?: string) => {
    const props: {
      onPointerEnter?: (
        event: PointerEvent & {
          currentTarget: HTMLElement;
        },
      ) => void;
      onFocus?: (
        event: FocusEvent & {
          currentTarget: HTMLElement;
        },
      ) => void;
    } = tooltip({
      tier: description ? "detail" : "label",
      label,
      description,
      side: "right",
    });
    const compact = (el: HTMLElement) => {
      const text = el.querySelector(":scope > span");
      return !text || getComputedStyle(text).display === "none";
    };
    return {
      ...props,
      onPointerEnter: (
        event: PointerEvent & {
          currentTarget: HTMLElement;
        },
      ) => {
        if (compact(event.currentTarget)) props.onPointerEnter?.(event);
      },
      onFocus: (
        event: FocusEvent & {
          currentTarget: HTMLElement;
        },
      ) => {
        if (compact(event.currentTarget)) props.onFocus?.(event);
      },
    };
  };
  const activeKey = createMemo(() =>
    (!source() || source() === "recent") && recent().length
      ? "recent"
      : sources().some((entry) => entry.key === source())
        ? source()
        : (currentSource()?.key ?? sources()[0]?.key),
  );
  const activeSource = createMemo(() =>
    sources().find((entry) => entry.key === activeKey()),
  );
  const needle = createMemo(() => query().trim().toLowerCase());
  const searching = createMemo(() => !!needle());
  const visible = createMemo(() =>
    searching()
      ? choices().filter(({ source, model }) =>
          `${source.label} ${model.name} ${model.id} ${model.provider}`
            .toLowerCase()
            .includes(needle()),
        )
      : activeKey() === "recent"
        ? recent()
        : choices().filter((choice) => choice.source.key === activeKey()),
  );
  const selectedIndex = createMemo(() =>
    visible().findIndex(
      (choice) => choiceKey(choice) === selectionKey(current()),
    ),
  );
  const activeIndex = createMemo(() =>
    highlight() >= 0 && highlight() < visible().length
      ? highlight()
      : searching()
        ? 0
        : selectedIndex(),
  );
  createEffect(open, (opened) => {
    if (opened) search.current?.focus();
  });
  const locked = createMemo(() => {
    const source = activeSource();
    return !!source && accountLocked(source, _props.snapshot);
  });
  const signedOut = createMemo(() => {
    const source = activeSource();
    return !!source && !source.configured;
  });
  const virtual = createMemo(
    () => present() && visible().length > 80 && !locked(),
  );
  const {
    list: rows,
    items: virtualRows,
    totalSize,
  } = createVirtualizer<HTMLDivElement>(() => {
    const choices = visible();
    const element = list();
    return {
      enabled: virtual(),
      count: choices.length,
      getScrollElement: () => element,
      getItemKey: (index) => choiceKey(choices[index]),
      estimateSize: () => 32,
      overscan: 5,
    };
  });
  const windowRows = createMemo(() => (virtual() ? virtualRows() : undefined));
  const displayRows = createMemo(() => {
    const window = windowRows();
    if (!window)
      return visible().map((choice, index) => ({
        index,
        choice,
      }));
    const choices = new Map(
      visible().map((choice) => [choiceKey(choice), choice] as const),
    );
    return window.flatMap((row) => {
      const choice = choices.get(String(row.key));
      return choice
        ? [
            {
              index: row.index,
              choice,
            },
          ]
        : [];
    });
  });
  const focusRow = {
    current: false,
  };
  createEffect(
    createMemo(
      () => [open(), activeIndex(), virtual(), list(), visible()] as const,
      {
        equals: shallow,
      },
    ),
    ([opened, index, isVirtual, element]) => {
      if (opened && index >= 0 && element) {
        if (isVirtual)
          rows.scrollToIndex(index, {
            align: "auto",
          });
        else
          element
            .querySelector(`[data-model-index="${index}"]`)
            ?.scrollIntoView({
              block: "nearest",
            });
      }
    },
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: Re-measure when the highlighted row or list changes.
  createEffect(
    createMemo(
      () =>
        [
          open(),
          activeIndex(),
          list(),
          query(),
          activeKey(),
          windowRows(),
          visible(),
        ] as const,
      {
        equals: shallow,
      },
    ),
    ([opened, index, element]) => {
      if (opened && index >= 0) {
        const option = element?.querySelector<HTMLButtonElement>(
          `[data-model-index="${index}"]`,
        );
        updateMarquee(option);
        if (option && focusRow.current) {
          option.focus({
            preventScroll: true,
          });
          focusRow.current = false;
        }
      }
    },
  );
  function desired({ source, model }: AccountModel): ModelSelection {
    return {
      model,
      accountId: source.accountId,
      effort: model.effectiveDefaultEffort ?? "off",
      effortLevels: model.effortLevels ?? [],
    };
  }
  function select(choice: AccountModel) {
    const snapshot = _props.snapshot;
    if (accountLocked(choice.source, snapshot)) return;
    const next = desired(choice);
    close();
    if (!snapshot || snapshot.ready === false) {
      _props.onSelect?.(next);
      return;
    }
    const address = snapshot.address;
    void changeSelection(address, next, () =>
      requestSelection(address, () =>
        rpc.request.setModel({
          ...address,
          provider: choice.model.provider,
          id: choice.model.id,
          accountId: choice.source.accountId ?? null,
        }),
      ),
    ).then(() => {
      const confirmed = useStore.getState().snapshots[snapshot.info.id];
      if (!confirmed || selectionKey(confirmed) !== choiceKey(choice)) return;
      const previous = useStore.getState().bootstrap.desktop.recentModels ?? [];
      updateUiPreferences({
        recentModels: [
          choiceKey(choice),
          ...previous.filter((key) => key !== choiceKey(choice)),
        ].slice(0, 6),
      });
    });
  }
  function selectSource(key: string) {
    setSource(key);
    setQuery("");
    setHighlight(-1);
    search.current?.focus();
  }
  return (
    <details
      class="picker model-picker"
      ref={ref}
      onToggle={() => {
        toggle();
        if (open()) search.current?.focus();
      }}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: Native summary is keyboard-interactive. */}
      <summary
        class="picker-trigger"
        aria-label={attributeValue(
          translationDictionary().chooseModel(
            `${currentLabel() ?? ""} ${current().model?.name ?? translationDictionary().None}`.trim(),
            effortLabels[current().effort],
          ),
        )}
        onClick={() => {
          if (!element()?.open) {
            setQuery("");
            setHighlight(-1);
            setSource(undefined);
          }
        }}
      >
        <Show when={current().model}>
          {(model) => (
            <ProviderIcon
              provider={model().provider}
              size={12}
              accountColor={accountColor(model().provider, current().accountId)}
            />
          )}
        </Show>
        <span class="picker-model-label">
          {current().model?.name ?? translationDictionary()["Select model"]}
        </span>
        <EffortChip levels={current().effortLevels} effort={current().effort} />
        <ChevronDown size={12} class="picker-chevron" aria-hidden="true" />
      </summary>
      <Show when={present()}>
        {(_opened) => {
          let openedPanel: HTMLDivElement | undefined;
          let openedSearch: HTMLInputElement | null = null;
          let openedList: HTMLDivElement | null = null;
          onCleanup(() => {
            setPanel((current) =>
              current === openedPanel ? undefined : current,
            );
            if (search.current === openedSearch) search.current = null;
            setList((current) => (current === openedList ? null : current));
          });
          return (
            // biome-ignore lint/a11y/noStaticElementInteractions: Keyboard events are delegated from inputs and options.
            <div
              class="picker-panel model-panel"
              inert={!open()}
              ref={(node) => {
                openedPanel = node;
                setPanel(node);
              }}
              onKeyDown={(event) => {
                if (event.isComposing || event.keyCode === 229) return;
                if (event.key === "Escape" && query()) {
                  event.preventDefault();
                  event.stopPropagation();
                  setQuery("");
                  setHighlight(-1);
                  search.current?.focus();
                  return;
                }
                const target = event.target;
                if (
                  !(target instanceof HTMLElement) ||
                  !target.matches("input, .model-option")
                )
                  return;
                if (
                  (event.key === "ArrowDown" || event.key === "ArrowUp") &&
                  visible().length
                ) {
                  event.preventDefault();
                  const next =
                    (activeIndex() +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      visible().length) %
                    visible().length;
                  setHighlight(next);
                  focusRow.current = target.matches(".model-option");
                }
                if (event.key === "Enter" && target === search.current) {
                  event.preventDefault();
                  const choice = visible()[Math.max(0, activeIndex())];
                  if (choice) select(choice);
                }
              }}
            >
              <SearchField
                variant="inline"
                class="model-search"
                ref={(node) => {
                  openedSearch = node;
                  search.current = node;
                }}
                role="combobox"
                aria-expanded={attributeValue(open())}
                aria-controls={attributeValue(listId)}
                aria-activedescendant={attributeValue(
                  open() && visible()[activeIndex()]
                    ? `${listId}-${activeIndex()}`
                    : undefined,
                )}
                aria-label={attributeValue(
                  translationDictionary()["Search models"],
                )}
                placeholder={translationDictionary()["Search models"]}
                spellcheck="false"
                value={query()}
                onInput={(event) => {
                  setQuery(event.currentTarget.value);
                  setHighlight(-1);
                }}
                onClear={() => {
                  setQuery("");
                  setHighlight(-1);
                  search.current?.focus();
                }}
                clearLabel={translationDictionary()["Clear search"]}
              >
                <button
                  type="button"
                  aria-label={attributeValue(
                    translationDictionary()["Fast mode"],
                  )}
                  aria-pressed={attributeValue(fastMode())}
                  disabled={!current().model?.fastMode}
                  onClick={() =>
                    updateSettings({
                      fastMode: !fastMode(),
                    })
                  }
                >
                  <Zap size={14} />
                </button>
              </SearchField>
              <div
                class="model-browser"
                data-has-rail={attributeValue(
                  sources().length + (recent().length ? 1 : 0) > 1 || undefined,
                )}
              >
                {sources().length + (recent().length ? 1 : 0) > 1 && (
                  <nav
                    class="model-source-rail"
                    aria-label={attributeValue(
                      translationDictionary()["Model sources"],
                    )}
                  >
                    {!!recent().length && (
                      <button
                        type="button"
                        aria-pressed={attributeValue(
                          activeKey() === "recent" && !searching(),
                        )}
                        onClick={() => selectSource("recent")}
                        aria-label={attributeValue(
                          translationDictionary().Recent,
                        )}
                        {...railTip(translationDictionary().Recent)}
                      >
                        <Clock3 size={12} />
                        <span>{translationDictionary().Recent}</span>
                        <small>{recent().length}</small>
                      </button>
                    )}
                    {
                      <For each={sources()} keyed={(entry) => entry.key}>
                        {(_item, _index) => (
                          <button
                            type="button"
                            aria-pressed={attributeValue(
                              activeKey() === _item().key && !searching(),
                            )}
                            data-unavailable={attributeValue(
                              !_item().configured ||
                                accountLocked(_item(), _props.snapshot) ||
                                undefined,
                            )}
                            onClick={() => selectSource(_item().key)}
                            aria-label={attributeValue(_item().label)}
                            {...railTip(
                              _item().label,
                              accountLocked(_item(), _props.snapshot)
                                ? translationDictionary().accountLocked
                                : !_item().configured
                                  ? translationDictionary().accountSignInNeeded(
                                      _item().label,
                                    )
                                  : undefined,
                            )}
                          >
                            <ProviderIcon
                              provider={_item().provider}
                              size={12}
                              accountColor={accountColor(
                                _item().provider,
                                _item().accountId,
                              )}
                            />
                            <span>{_item().label}</span>
                            {accountLocked(_item(), _props.snapshot) ? (
                              <Lock
                                size={10}
                                class="model-source-lock"
                                aria-label={attributeValue(
                                  translationDictionary().accountLocked,
                                )}
                              />
                            ) : (
                              <small>
                                {_item().configured
                                  ? _item().models.length
                                  : "!"}
                              </small>
                            )}
                          </button>
                        )}
                      </For>
                    }
                  </nav>
                )}
                <div
                  class="model-results"
                  id={listId}
                  ref={(node) => {
                    openedList = node;
                    setList(node);
                  }}
                  role="listbox"
                  aria-label={attributeValue(translationDictionary().Models)}
                >
                  {!searching() && signedOut() ? (
                    <Show when={activeSource()}>
                      {(account) => (
                        <div class="model-account-action">
                          <p>
                            {translationDictionary().accountSignInNeeded(
                              account().label,
                            )}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              const source = account();
                              close();
                              startProviderLogin({
                                provider: source.provider,
                                accountId: source.accountId,
                              });
                            }}
                          >
                            <LogIn size={13} />
                            {translationDictionary()["Sign in"]}
                          </button>
                        </div>
                      )}
                    </Show>
                  ) : (
                    <>
                      <Show
                        when={
                          !searching() && locked() ? activeSource() : undefined
                        }
                      >
                        {(account) => (
                          <div class="model-account-action">
                            <p>{translationDictionary().accountLocked}</p>
                            <button
                              type="button"
                              onClick={() => {
                                const source = account(),
                                  model = source.models[0],
                                  snapshot = _props.snapshot;
                                if (!model || !snapshot) return;
                                close();
                                void openChat(
                                  snapshot.info.cwd,
                                  undefined,
                                  true,
                                  desired({
                                    source,
                                    model,
                                  }),
                                );
                              }}
                              disabled={!account().models.length}
                            >
                              <SquarePen size={13} />
                              {translationDictionary().newChatWithAccount(
                                account().label,
                              )}
                            </button>
                          </div>
                        )}
                      </Show>
                      {windowRows() && (
                        <div
                          aria-hidden="true"
                          style={{
                            height: `${windowRows()?.[0]?.start ?? 0}px`,
                          }}
                        />
                      )}
                      {
                        <For
                          each={displayRows()}
                          keyed={(row) => choiceKey(row.choice)}
                        >
                          {(_item2) => {
                            const index = () => _item2().index;
                            const choice = () => _item2().choice;
                            const _value = createMemo(() => choice());
                            const selected = createMemo(
                              () =>
                                choiceKey(choice()) === selectionKey(current()),
                            );
                            const showGroup = createMemo(
                              () =>
                                searching() &&
                                (index() === 0 ||
                                  visible()[index() - 1]?.source.key !==
                                    _value().source.key),
                            );
                            let rowNode: HTMLDivElement | undefined;
                            createEffect(
                              createMemo(() => [virtual(), index()] as const, {
                                equals: shallow,
                              }),
                              ([enabled]) => {
                                if (enabled && rowNode)
                                  rows.measureElement(rowNode);
                              },
                            );
                            return (
                              <div
                                data-index={attributeValue(index())}
                                ref={(node) => {
                                  rowNode = node;
                                }}
                              >
                                {showGroup() && (
                                  <div class="picker-group-title">
                                    {_value().source.label}
                                  </div>
                                )}
                                <PickerOption
                                  label={<span>{_value().model.name}</span>}
                                  selected={selected()}
                                  aria-disabled={attributeValue(
                                    accountLocked(
                                      _value().source,
                                      _props.snapshot,
                                    ) || undefined,
                                  )}
                                  highlighted={index() === activeIndex()}
                                  data-model-index={attributeValue(index())}
                                  id={`${listId}-${index()}`}
                                  aria-description={attributeValue(
                                    `${_value().source.label}\n${_value().model.name}\n${_value().model.id}`,
                                  )}
                                  onPointerMove={() => setHighlight(index())}
                                  onClick={() => select(choice())}
                                  icon={
                                    !searching() &&
                                    activeKey() === "recent" && (
                                      <ProviderIcon
                                        provider={_value().source.provider}
                                        size={12}
                                        accountColor={accountColor(
                                          _value().source.provider,
                                          _value().source.accountId,
                                        )}
                                      />
                                    )
                                  }
                                  detail={
                                    <>
                                      {_value().model.reasoning && (
                                        <Brain
                                          size={12}
                                          aria-label={attributeValue(
                                            translationDictionary().Reasoning,
                                          )}
                                        />
                                      )}
                                      {_value().model.vision && (
                                        <Image
                                          size={12}
                                          aria-label={attributeValue(
                                            translationDictionary().Images,
                                          )}
                                        />
                                      )}
                                      <Show when={_value().model.contextWindow}>
                                        {(size) => (
                                          <small>
                                            {Math.round(size() / 1000)}k
                                          </small>
                                        )}
                                      </Show>
                                    </>
                                  }
                                />
                              </div>
                            );
                          }}
                        </For>
                      }
                      {windowRows() && (
                        <div
                          aria-hidden="true"
                          style={{
                            height: `${totalSize() - (windowRows()?.at(-1)?.end ?? 0)}px`,
                          }}
                        />
                      )}
                      {!visible().length && (
                        <p class="picker-empty">
                          {searching()
                            ? translationDictionary()["No matching models"]
                            : translationDictionary()[
                                "Enable models in provider settings"
                              ]}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
              {!_props.snapshot && _props.onSelect && (
                <EffortSlider
                  levels={current().effortLevels}
                  value={current().effort}
                  onCommit={async (effort) =>
                    _props.onSelect?.({
                      ...current(),
                      effort,
                    })
                  }
                />
              )}
              <Show when={_props.snapshot}>
                {(snapshot) => (
                  <For
                    each={[
                      {
                        key: `${current().model?.provider}/${current().model?.id}/${current().effortLevels.join()}`,
                      },
                    ]}
                    keyed={(_identity) => _identity.key}
                  >
                    {() => <EffortPicker snapshot={snapshot()} />}
                  </For>
                )}
              </Show>
            </div>
          );
        }}
      </Show>
    </details>
  );
};

import { createVirtualizer } from "./virtualizer";
