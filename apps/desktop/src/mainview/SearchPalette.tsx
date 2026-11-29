import { Dynamic, Portal } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  Show,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { searchTerms } from "../shared/fuzzy";
import type { ConversationHit } from "../shared/rpc-schema";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import {
  FolderPlus,
  LayoutGrid,
  MessageSquare,
  MessageSquareText,
  type Search,
  SlidersHorizontal,
  Zap,
} from "./lucide";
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
export function SearchPalette(_props: { initialQuery?: string }) {
  const open = useStore((s) => s.searchOpen);
  return (
    <>
      {open() ? (
        <Portal mount={document.body}>
          {
            <>
              <div
                class="search-palette-backdrop"
                aria-hidden="true"
                onMouseDown={() =>
                  useStore.setState({
                    searchOpen: false,
                  })
                }
              />
              <SearchDialog initialQuery={_props.initialQuery ?? ""} />
            </>
          }
        </Portal>
      ) : null}
    </>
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
function Highlight(_props2: { text: string; positions: number[] }) {
  const parts = createMemo(() => {
    const text = _props2.text,
      marked = new Set(_props2.positions);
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
        <>
          {part().mark ? (
            <mark class="search-match">{part().text}</mark>
          ) : (
            part().text
          )}
        </>
      )}
    </For>
  );
}
function SearchDialog(_props3: { initialQuery: string }) {
  const translationDictionary = useTranslationDictionary();
  const dialog = {
    current: null,
  } as {
    current: HTMLDialogElement | null;
  };
  const input = {
    current: null,
  } as {
    current: HTMLInputElement | null;
  };
  const list = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  const listId = createUniqueId();
  const [query, setQuery] = createSignal(_props3.initialQuery);
  const [active, setActive] = createSignal(0);
  const [content, setContent] = createSignal<{
    query: string;
    hits: ConversationHit[];
    indexing: boolean;
  }>({
    query: "",
    hits: [],
    indexing: false,
  });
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
  createEffect(
    () => [],
    () => {
      const previous = document.activeElement;
      // Native modality restyles the entire transcript to make it inert.
      dialog.current?.show();
      input.current?.focus();
      return () => {
        dialog.current?.close();
        if (previous instanceof HTMLElement && previous.isConnected)
          previous.focus({
            preventScroll: true,
          });
      };
    },
  );
  const refreshed = {
    current: false,
  };
  createEffect(
    createMemo(() => [trimmed()], {
      equals: shallow,
    }),
    () => {
      const _current = trimmed();
      let cancelled = false;
      let timer: ReturnType<typeof setTimeout>;
      const run = async () => {
        // The first request rescans session files; the index answers meanwhile.
        const refresh = !refreshed.current;
        refreshed.current = true;
        try {
          const result = await rpc.request.searchConversations({
            query: _current,
            refresh,
          });
          if (cancelled) return;
          setContent({
            query: _current,
            ...result,
          });
          if (result.indexing) timer = setTimeout(run, INDEXING_POLL_MS);
        } catch (error) {
          if (!cancelled) showError(error);
        }
      };
      timer = setTimeout(run, refreshed.current ? DEBOUNCE_MS : 0);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    },
  );
  createEffect(
    createMemo(() => [current()], {
      equals: shallow,
    }),
    () => {
      const _current2 = current();
      list.current
        ?.querySelector(`[data-index="${_current2}"]`)
        ?.scrollIntoView({
          block: "nearest",
        });
    },
  );
  const close = () =>
    useStore.setState({
      searchOpen: false,
    });
  const choose = (item: RankedItem | undefined) => {
    if (!item) return;
    close();
    go(item.target);
  };
  const optionId = (index: number) => `${listId}-${index}`;
  return (
    <dialog
      ref={(_element) => (dialog.current = _element)}
      class="search-palette"
      aria-modal="false"
      aria-label={attributeValue(translationDictionary()["Search everything"])}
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
        ref={(_element2) => (input.current = _element2)}
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls={attributeValue(listId)}
        aria-autocomplete="list"
        aria-activedescendant={attributeValue(
          current() >= 0 ? optionId(current()) : undefined,
        )}
        aria-label={attributeValue(
          translationDictionary()["Search everything"],
        )}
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
        ref={(_element3) => (list.current = _element3)}
        id={listId}
        class="search-results"
        role="listbox"
        aria-label={attributeValue(translationDictionary().searchResults)}
      >
        {
          <For each={results()} keyed={(item) => item.key}>
            {(_item, _index) => {
              const Icon = createMemo(() => icons[_item().kind]);
              return (
                // biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/useFocusableInteractive: Native tabindex is supplied; the combobox input handles keyboard selection.
                <div
                  id={optionId(_index())}
                  role="option"
                  tabindex={-1}
                  data-index={attributeValue(_index())}
                  data-kind={attributeValue(_item().kind)}
                  aria-selected={attributeValue(_index() === current())}
                  class="search-option"
                  onMouseDown={(event) => event.preventDefault()}
                  onPointerMove={() =>
                    _index() !== current() && setActive(_index())
                  }
                  onClick={() => choose(_item())}
                >
                  <span
                    role="img"
                    class="search-kind"
                    aria-label={attributeValue(
                      translationDictionary().searchKind(_item().kind),
                    )}
                  >
                    <Dynamic component={Icon()} size={14} aria-hidden="true" />
                  </span>
                  <span class="search-title">
                    <Highlight
                      text={_item().title}
                      positions={_item().positions}
                    />
                  </span>
                  {_item().detail && (
                    <span class="search-detail">{_item().detail}</span>
                  )}
                  <Show when={_item().shortcut}>
                    {(shortcut) => <Keycap>{shortcut()}</Keycap>}
                  </Show>
                </div>
              );
            }}
          </For>
        }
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
