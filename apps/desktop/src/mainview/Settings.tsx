import Import from "@lucide/solid/icons/import";
import Info from "@lucide/solid/icons/info";
import Keyboard from "@lucide/solid/icons/keyboard";
import Palette from "@lucide/solid/icons/palette";
import RotateCcw from "@lucide/solid/icons/rotate-ccw";
import Settings2 from "@lucide/solid/icons/settings-2";
import X from "@lucide/solid/icons/x";
import { Dynamic } from "@solidjs/web";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import {
  type ActionId,
  actionIds,
  comboFromEvent,
  defaultBindings,
  normalizeCombo,
  resolveBindings,
} from "../shared/keymap";
import { AppUpdateSettings } from "./AppUpdateSettings";
import { ChatHistoryImport } from "./ChatHistoryImportSettings";
import { ChatRendererSettings } from "./ChatRendererSettings";
import { ColorPicker } from "./ColorPicker";
import { ContentPage } from "./ContentPage";
import { DefaultModelSettings } from "./DefaultModelSettings";
import { attributeValue } from "./element-attributes";
import { FontSettings } from "./FontSettings";
import { useTranslationDictionary } from "./i18n";
import { PiDataSettings } from "./PiDataSettings";
import { SettingsCard } from "./patterns/SettingsCard";
import { SettingsRow } from "./patterns/SettingsRow";
import { Checkbox } from "./primitives/Checkbox";
import { IconButton } from "./primitives/IconButton";
import { Keycap } from "./primitives/Keycap";
import { SearchField } from "./primitives/SearchField";
import { SegmentedControl } from "./primitives/SegmentedControl";
import { Select } from "./primitives/Select";
import { updateAppearance, updateSettings } from "./rpc";
import { SessionTitleSettings } from "./SessionTitleSettings";
import { revealTarget } from "./search-target";
import { actionLabels, settingsCategories } from "./settings-search";
import { type SettingsCategory, useStore } from "./store";
import "./settings.css";
export function Settings() {
  const translationDictionary = useTranslationDictionary();
  const settings = useStore((s) => s.settings);
  const category = useStore((s) => s.settingsCategory);
  const focus = useStore((s) => s.settingsFocus);
  const setCategory = (settingsCategory: SettingsCategory) =>
    useStore.setState({ settingsCategory });
  let content: HTMLElement | undefined;
  createEffect(
    () => category(),
    () => {
      content?.scrollTo(0, 0);
    },
  );
  createEffect(
    () => focus(),
    (target) => {
      if (!target) return;
      return revealTarget(
        () => document.querySelector(`[data-setting="${CSS.escape(target)}"]`),
        () =>
          useStore.setState((state) =>
            state.settingsFocus === target ? { settingsFocus: undefined } : {},
          ),
      );
    },
  );
  const icons = {
    general: Settings2,
    appearance: Palette,
    keyboard: Keyboard,
    import: Import,
    updates: Info,
  };
  const categories = createMemo(() =>
    settingsCategories.map(({ id, label }) => ({
      id,
      label: translationDictionary()[label],
      icon: icons[id],
    })),
  );
  return (
    <ContentPage class="settings-page" title={translationDictionary().Settings}>
      <div class="settings-layout">
        <nav class="settings-nav" aria-label={translationDictionary().Settings}>
          <For each={categories()} keyed={({ id }) => id}>
            {(item, index) => (
              <button
                id={`settings-category-${item().id}`}
                type="button"
                aria-current={category() === item().id ? "page" : undefined}
                aria-controls="settings-content"
                tabindex={category() === item().id ? 0 : -1}
                onClick={() => setCategory(item().id)}
                onKeyDown={(event) => {
                  let next = index();
                  if (["ArrowDown", "ArrowRight"].includes(event.key))
                    next = (index() + 1) % categories().length;
                  else if (["ArrowUp", "ArrowLeft"].includes(event.key))
                    next =
                      (index() + categories().length - 1) % categories().length;
                  else if (event.key === "Home") next = 0;
                  else if (event.key === "End") next = categories().length - 1;
                  else return;
                  event.preventDefault();
                  event.stopPropagation();
                  setCategory(categories()[next].id);
                  document
                    .getElementById(
                      `settings-category-${categories()[next].id}`,
                    )
                    ?.focus();
                }}
              >
                <Dynamic component={item().icon} size={16} aria-hidden="true" />
                {item().label}
              </button>
            )}
          </For>
        </nav>
        <section
          id="settings-content"
          class="settings-content"
          ref={(element) => (content = element)}
          aria-labelledby={`settings-category-${category()}`}
        >
          <h2>{categories().find(({ id }) => id === category())?.label}</h2>
          {category() === "general" && (
            <>
              <DefaultModelSettings />
              <SessionTitleSettings />
            </>
          )}
          {category() === "general" && (
            <SettingsCard>
              <SettingsRow
                setting="language"
                label={
                  <label for="settings-language">
                    {translationDictionary().Language}
                  </label>
                }
              >
                <Select
                  id="settings-language"
                  value={settings().language}
                  onChange={(event) => {
                    const language = event.currentTarget.value;
                    if (language === "en" || language === "ja")
                      updateSettings({ language });
                  }}
                >
                  <option value="en">English</option>
                  <option value="ja">日本語</option>
                </Select>
              </SettingsRow>
              <SettingsRow
                setting="agent-shell"
                label={
                  <label for="settings-agent-shell">
                    {translationDictionary()["Agent shell"]}
                  </label>
                }
              >
                <Select
                  id="settings-agent-shell"
                  value={settings().shell}
                  onChange={(event) => {
                    const shell = event.currentTarget.value;
                    if (shell === "git-bash" || shell === "powershell")
                      updateSettings({ shell });
                  }}
                >
                  <option value="git-bash">
                    {translationDictionary()["Git Bash"]}
                  </option>
                  <option value="powershell">
                    {translationDictionary().PowerShell}
                  </option>
                </Select>
              </SettingsRow>
              <SettingsRow
                setting="block-images"
                label={
                  <label for="settings-block-images">
                    {translationDictionary()["Block images"]}
                  </label>
                }
              >
                <Checkbox
                  id="settings-block-images"
                  checked={settings().blockImages}
                  onChange={(event) =>
                    updateSettings({ blockImages: event.currentTarget.checked })
                  }
                />
              </SettingsRow>
              <SettingsRow
                setting="context-display"
                label={
                  <span id="context-display-label">
                    {translationDictionary()["Context display"]}
                  </span>
                }
              >
                <SegmentedControl
                  aria-labelledby="context-display-label"
                  value={settings().contextDisplay}
                  onChange={(mode) => updateSettings({ contextDisplay: mode })}
                  options={[
                    {
                      value: "remaining",
                      label: translationDictionary().Remaining,
                    },
                    { value: "used", label: translationDictionary().Used },
                  ]}
                />
              </SettingsRow>
              <SettingsRow
                setting="usage-display"
                label={
                  <span id="usage-display-label">
                    {translationDictionary().usageDisplay}
                  </span>
                }
              >
                <SegmentedControl
                  aria-labelledby="usage-display-label"
                  value={settings().usageDisplay}
                  onChange={(mode) => updateSettings({ usageDisplay: mode })}
                  options={[
                    {
                      value: "remaining",
                      label: translationDictionary().Remaining,
                    },
                    { value: "used", label: translationDictionary().Used },
                  ]}
                />
              </SettingsRow>
            </SettingsCard>
          )}
          {category() === "appearance" && (
            <>
              <AppearanceSettings />
              <FontSettings />
              <ChatRendererSettings />
            </>
          )}
          {category() === "keyboard" && <KeyboardSettings />}
          {category() === "import" && <ChatHistoryImport />}
          {category() === "updates" && (
            <>
              <AppUpdateSettings />
              <PiDataSettings />
            </>
          )}
        </section>
      </div>
    </ContentPage>
  );
}
function KeyboardSettings() {
  const translationDictionary = useTranslationDictionary();
  const settings = useStore((s) => s.settings);
  const [capture, setCapture] = createSignal<ActionId>();
  const [query, setQuery] = createSignal("");
  const [conflict, setConflict] = createSignal<{
    action: ActionId;
    other: ActionId;
  }>();
  const bindings = createMemo(() => resolveBindings(settings().keybindings));
  const labels = createMemo(
    () =>
      Object.fromEntries(
        actionIds.map((action) => [
          action,
          translationDictionary()[actionLabels[action]],
        ]),
      ) as Record<ActionId, string>,
  );
  function bind(action: ActionId, combo: string | null | undefined) {
    const keybindings = { ...useStore.getState().settings.keybindings };
    const current = resolveBindings(keybindings);
    const candidate = combo === undefined ? defaultBindings[action] : combo;
    const other =
      candidate &&
      actionIds.find(
        (id) =>
          id !== action &&
          current[id] !== null &&
          normalizeCombo(current[id]) === normalizeCombo(candidate),
      );
    if (other) {
      setConflict({ action, other });
      return;
    }
    if (combo === undefined) delete keybindings[action];
    else keybindings[action] = combo;
    updateSettings({ keybindings });
    setConflict(undefined);
    setCapture(undefined);
  }
  const filtered = createMemo(() =>
    actionIds.filter((action) =>
      `${labels()[action]} ${bindings()[action] ?? translationDictionary().Unbound}`
        .toLocaleLowerCase()
        .includes(query().trim().toLocaleLowerCase()),
    ),
  );
  return (
    <>
      <SearchField
        class="settings-search"
        type="search"
        aria-label={translationDictionary()["Search shortcuts"]}
        placeholder={translationDictionary()["Search shortcuts"]}
        value={query()}
        onInput={(event) => setQuery(event.currentTarget.value)}
      />
      <SettingsCard>
        <For each={filtered()}>
          {(item) => (
            <SettingsRow setting={`shortcut-${item}`} label={labels()[item]}>
              <div class="settings-binding">
                <div class="settings-binding-controls">
                  <button
                    type="button"
                    class="settings-recorder"
                    data-recording={attributeValue(capture() === item)}
                    aria-label={`${labels()[item]}: ${capture() === item ? translationDictionary()["Press keys…"] : (bindings()[item] ?? translationDictionary().Unbound)}`}
                    aria-describedby={
                      conflict()?.action === item
                        ? `conflict-${item}`
                        : undefined
                    }
                    onClick={() => {
                      setCapture(item);
                      setConflict(undefined);
                    }}
                    onBlur={() => setCapture(undefined)}
                    onKeyDown={(event) => {
                      if (capture() !== item) return;
                      event.preventDefault();
                      event.stopPropagation();
                      if (event.key === "Escape") {
                        setCapture(undefined);
                        setConflict(undefined);
                        return;
                      }
                      if (
                        event.repeat ||
                        event.isComposing ||
                        event.keyCode === 229
                      )
                        return;
                      const combo = comboFromEvent(event);
                      if (combo) bind(item, combo);
                    }}
                  >
                    {capture() === item ? (
                      translationDictionary()["Press keys…"]
                    ) : (
                      <Show
                        when={bindings()[item]}
                        fallback={
                          <span class="settings-unbound">
                            {translationDictionary().Unbound}
                          </span>
                        }
                      >
                        {(combo) => (
                          <For each={combo().split("+")} keyed={false}>
                            {(key, index) => (
                              <>
                                {index > 0 && (
                                  <span
                                    class="settings-key-separator"
                                    aria-hidden="true"
                                  >
                                    +
                                  </span>
                                )}
                                <Keycap>{key()}</Keycap>
                              </>
                            )}
                          </For>
                        )}
                      </Show>
                    )}
                  </button>
                  <IconButton
                    aria-label={`${labels()[item]}: ${translationDictionary().Reset}`}
                    disabled={!Object.hasOwn(settings().keybindings, item)}
                    onClick={() => bind(item, undefined)}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    aria-label={`${labels()[item]}: ${translationDictionary().Clear}`}
                    disabled={!bindings()[item]}
                    onClick={() => bind(item, null)}
                  >
                    <X size={14} aria-hidden="true" />
                  </IconButton>
                </div>
                <Show when={conflict()?.action === item && conflict()}>
                  {(current) => (
                    <small
                      id={`conflict-${item}`}
                      class="settings-conflict"
                      role="status"
                    >
                      {translationDictionary().shortcutConflict(
                        labels()[current().other],
                      )}
                    </small>
                  )}
                </Show>
              </div>
            </SettingsRow>
          )}
        </For>

        {filtered().length === 0 && (
          <p class="settings-empty">
            {translationDictionary()["No matching shortcuts"]}
          </p>
        )}
      </SettingsCard>
    </>
  );
}
export function AppearanceSettings() {
  const translationDictionary = useTranslationDictionary();
  const appearance = useStore((s) => s.appearance);
  const alpha = createMemo(() =>
    Math.round(appearance().opacity[appearance().backdrop] * 100),
  );
  return (
    <>
      <SettingsCard>
        <SettingsRow
          setting="theme-color"
          label={translationDictionary().themeColor}
        >
          <ColorPicker
            label={translationDictionary().themeColor}
            value={appearance().themeColor}
            onChange={(themeColor) =>
              updateAppearance((current) => ({ ...current, themeColor }))
            }
          />
        </SettingsRow>
        <SettingsRow
          setting="backdrop"
          label={
            <span id="backdrop-label">
              {translationDictionary()["Window backdrop"]}
            </span>
          }
        >
          <SegmentedControl
            aria-labelledby="backdrop-label"
            value={appearance().backdrop}
            onChange={(backdrop) =>
              updateAppearance((current) => ({
                ...current,
                backdrop,
                effect: backdrop === "none" ? current.effect : backdrop,
              }))
            }
            options={[
              { value: "none", label: translationDictionary().None },
              { value: "acrylic", label: translationDictionary().Acrylic },
              { value: "mica", label: translationDictionary().Mica },
            ]}
          />
        </SettingsRow>
        <SettingsRow
          setting="window-opacity"
          label={
            <label for="window-opacity">
              {translationDictionary()["Window opacity"]}
            </label>
          }
        >
          <div class="settings-opacity">
            <input
              id="window-opacity"
              type="range"
              min="0"
              max="100"
              step="1"
              value={alpha()}
              onInput={(event) => {
                const alpha = Number(event.currentTarget.value) / 100;
                updateAppearance((current) => ({
                  ...current,
                  opacity: { ...current.opacity, [current.backdrop]: alpha },
                }));
              }}
            />
            <output for="window-opacity">{alpha()}%</output>
          </div>
        </SettingsRow>
      </SettingsCard>
      <p class="settings-hint">
        {translationDictionary()["Acrylic and Mica require Windows 11."]}
      </p>
    </>
  );
}
