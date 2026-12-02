import type { Search } from "@lucide/solid";
import FolderPlus from "@lucide/solid/icons/folder-plus";
import LayoutGrid from "@lucide/solid/icons/layout-grid";
import MessageSquare from "@lucide/solid/icons/message-square";
import MessageSquareText from "@lucide/solid/icons/message-square-text";
import SlidersHorizontal from "@lucide/solid/icons/sliders-horizontal";
import Zap from "@lucide/solid/icons/zap";
import { Dynamic, Portal } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onSettled,
  Show,
} from "solid-js";
import { searchTerms } from "../shared/fuzzy";
import type { ConversationHit } from "../shared/rpc-schema";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { navigate } from "./navigation";
import { Keycap } from "./primitives/Keycap";
import { SearchField } from "./primitives/SearchField";
import { openChat, rpc } from "./rpc";
import { SolidBlurFilter } from "./SolidBlurFilter";
import {
  messageItems,
  type PaletteKind,
  type PaletteTarget,
  paletteItems,
  type RankedItem,
  rankItems,
} from "./search-items";
import { runAction } from "./shortcuts";
import { showError, useStore } from "./store";
import "./search-palette.css";
const icons: Record<PaletteKind, typeof Search> = {
  chat: MessageSquare,
  project: FolderPlus,
  page: LayoutGrid,
  action: Zap,
  setting: SlidersHorizontal,
  message: MessageSquareText,
};
const DEBOUNCE_MS = 80;
const INDEXING_POLL_MS = 500;

/** Rendered only while open, so the closed palette costs nothing. */
export function SearchPalette(props: { initialQuery?: string }) {
  const open = useStore((s) => s.searchOpen);
  return (
    <Show when={open()}>
      <Portal mount={document.body}>
        <div
          class="search-palette-backdrop"
          aria-hidden="true"
          onMouseDown={() => useStore.setState({ searchOpen: false })}
        />
        <SearchDialog initialQuery={props.initialQuery ?? ""} />
      </Portal>
    </Show>
  );
}
function go(target: PaletteTarget) {
  switch (target.type) {
    case "chat":
      void openChat(target.cwd, target.id);
      break;
    case "page":
      navigate(target.page);
      break;
    case "action":
      runAction(target.action);
      break;
    case "setting":
      useStore.setState({
        settingsCategory: target.category,
        settingsFocus: target.setting,
      });
      navigate("settings");
      break;
    case "message":
      useStore.setState({
        jump: {
          sessionId: target.sessionId,
          entryId: target.entryId,
          nonce: Date.now(),
        },
      });
      void openChat(target.cwd, target.sessionId);
      break;
  }
}
function Highlight(props: { text: string; positions: number[] }) {
  const parts = createMemo(() => {
    const text = props.text,
      marked = new Set(props.positions);
    const segments: { text: string; mark: boolean; at: number }[] = [];
    for (let index = 0; index < text.length; index++) {
      const mark = marked.has(index),
        last = segments.at(-1);
      if (last && last.mark === mark) last.text += text[index];
      else segments.push({ text: text[index], mark, at: index });
    }
    return segments;
  });
  return (
    <For each={parts()} keyed={(part) => part.at}>
      {(part) => (
        <Show when={part().mark} fallback={part().text}>
          <mark class="search-match">{part().text}</mark>
        </Show>
      )}
    </For>
  );
}
function SearchDialog(props: { initialQuery: string }) {
  const translationDictionary = useTranslationDictionary();
  let dialog: HTMLDialogElement | null = null;
  let input: HTMLInputElement | null = null;
  let list: HTMLDivElement | null = null;
  const listId = createUniqueId();
  const [query, setQuery] = createSignal(props.initialQuery);
  const [active, setActive] = createSignal(0);
  const [content, setContent] = createSignal<{
    query: string;
    hits: ConversationHit[];
    indexing: boolean;
  }>({ query: "", hits: [], indexing: false });
  const sources = useStore((s) => ({
    sessions: s.sessions,
    deleting: s.deletingSessions,
    generalCwd: s.bootstrap.generalCwd,
    projects: s.bootstrap.projects,
    projectFlags: s.bootstrap.desktop.projects,
    keybindings: s.settings.keybindings,
  }));
  const items = createMemo(() =>
    paletteItems(translationDictionary(), sources()),
  );
  const trimmed = createMemo(() => query().trim());
  const results = createMemo(() => [
    ...rankItems(items(), trimmed()),
    ...(content().query === trimmed() && trimmed()
      ? messageItems(content().hits, searchTerms(trimmed()), sources().sessions)
      : []),
  ]);
  const current = createMemo(() => Math.min(active(), results().length - 1));
  onSettled(() => {
    const previous = document.activeElement;
    // Native modality restyles the entire transcript to make it inert.
    dialog?.show();
    input?.focus();
    return () => {
      dialog?.close();
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  });
  let refreshed = false;
  createEffect(trimmed, () => {
    const currentTrimmed = trimmed();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      // The first request rescans session files; the index answers meanwhile.
      const refresh = !refreshed;
      refreshed = true;
      try {
        const result = await rpc.request.searchConversations({
          query: currentTrimmed,
          refresh,
        });
        if (cancelled) return;
        setContent({ query: currentTrimmed, ...result });
        if (result.indexing) timer = setTimeout(run, INDEXING_POLL_MS);
      } catch (error) {
        if (!cancelled) showError(error);
      }
    };
    timer = setTimeout(run, refreshed ? DEBOUNCE_MS : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });
  createEffect(current, (index) => {
    list
      ?.querySelector(`[data-index="${index}"]`)
      ?.scrollIntoView({ block: "nearest" });
  });
  const close = () => useStore.setState({ searchOpen: false });
  const choose = (item: RankedItem | undefined) => {
    if (!item) return;
    close();
    go(item.target);
  };
  const optionId = (index: number) => `${listId}-${index}`;
  return (
    <dialog
      ref={(_element) => (dialog = _element)}
      class="search-palette"
      aria-modal="false"
      aria-label={translationDictionary()["Search everything"]}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <SolidBlurFilter id="search-palette-solid" />
      <SearchField
        variant="inline"
        class="search-palette-input"
        ref={(_element2) => (input = _element2)}
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={current() >= 0 ? optionId(current()) : undefined}
        aria-label={translationDictionary()["Search everything"]}
        placeholder={translationDictionary().searchPlaceholder}
        spellcheck="false"
        value={query()}
        onInput={(event) => {
          setQuery(event.currentTarget.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.isComposing || event.keyCode === 229) return;
          const count = results().length;
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (count)
              setActive(
                (current() + (event.key === "ArrowDown" ? 1 : count - 1)) %
                  count,
              );
          } else if (event.key === "Enter") {
            event.preventDefault();
            choose(results()[current()]);
          }
        }}
      />
      <div
        ref={(_element3) => (list = _element3)}
        id={listId}
        class="search-results"
        role="listbox"
        aria-label={translationDictionary().searchResults}
      >
        <For each={results()} keyed={(item) => item.key}>
          {(item, index) => {
            const Icon = createMemo(() => icons[item().kind]);
            return (
              // biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/useFocusableInteractive: Native tabindex is supplied; the combobox input handles keyboard selection.
              <div
                id={optionId(index())}
                role="option"
                tabindex={-1}
                data-index={index()}
                data-kind={item().kind}
                aria-selected={attributeValue(index() === current())}
                class="search-option"
                onMouseDown={(event) => event.preventDefault()}
                onPointerMove={() =>
                  index() !== current() && setActive(index())
                }
                onClick={() => choose(item())}
              >
                <span
                  role="img"
                  class="search-kind"
                  aria-label={translationDictionary().searchKind(item().kind)}
                >
                  <Dynamic component={Icon()} size={14} aria-hidden="true" />
                </span>
                <span class="search-title">
                  <Highlight text={item().title} positions={item().positions} />
                </span>
                {item().detail && (
                  <span class="search-detail">{item().detail}</span>
                )}
                <Show when={item().shortcut}>
                  {(shortcut) => <Keycap>{shortcut()}</Keycap>}
                </Show>
              </div>
            );
          }}
        </For>

        {!results().length && (
          <p class="search-empty">{translationDictionary().searchNoResults}</p>
        )}
      </div>
      <div class="search-palette-footer">
        <span>
          <Keycap>↑↓</Keycap> {translationDictionary().searchHintMove}{" "}
          <Keycap>Enter</Keycap> {translationDictionary().searchHintOpen}{" "}
          <Keycap>Esc</Keycap> {translationDictionary().searchHintClose}
        </span>
        <span role="status">
          {content().indexing ? translationDictionary().searchIndexing : ""}
        </span>
      </div>
    </dialog>
  );
}
