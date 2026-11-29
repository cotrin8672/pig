/** @jsxImportSource @solidjs/web */

import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onSettled,
  untrack,
} from "solid-js";
import type {
  ChatHistoryItem,
  ChatHistoryPreview,
  LocalHistorySource,
} from "../shared/chat-history-import";
import { attributeValue } from "./element-attributes";
import { getTranslationDictionary, useTranslationDictionary } from "./i18n";
import { FileJson } from "./lucide";
import { ProviderIcon } from "./ProviderIcon";
import { SettingsCard } from "./patterns/SettingsCard";
import { Button } from "./primitives/Button";
import { Checkbox } from "./primitives/Checkbox";
import { SearchField } from "./primitives/SearchField";
import { SegmentedControl } from "./primitives/SegmentedControl";
import { Select } from "./primitives/Select";
import { rpc } from "./rpc";
import { showError, showNotice, useStore } from "./store";
import { usePathTooltip } from "./Tooltip";
import "./chat-history-import.css";
type Source = LocalHistorySource | "file";
type Sort = "newest" | "oldest" | "title";
const sources: Source[] = ["codex", "claude-code", "file"];
const ALL = "";
const sourceIcon = (source: Source) => (
  <>
    {source === "file" ? (
      <FileJson size={16} aria-hidden="true" />
    ) : (
      <ProviderIcon
        provider={source === "codex" ? "openai" : "anthropic"}
        size={18}
      />
    )}
  </>
);
const projectName = (path: string) =>
  path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
function discard() {
  rpc.send.discardChatHistory();
  useStore.setState({
    chatHistoryFile: undefined,
  });
}
function load(source: Source) {
  const requestId = crypto.randomUUID();
  if (source === "file") {
    useStore.setState({
      chatHistoryFile: {
        requestId,
      },
    });
    rpc.send.chooseChatHistory({
      requestId,
    });
  } else {
    useStore.setState({
      chatHistoryFile: {
        requestId,
        source,
      },
    });
    rpc.send.listChatHistory({
      requestId,
      source,
    });
  }
}

/** Settings → Chat import: source tabs over the import list. */
export function ChatHistoryImport() {
  const translationDictionary = useTranslationDictionary();
  const file = useStore((s) => s.chatHistoryFile);
  const busy = useStore((s) => s.chatHistoryImporting);
  const [tab, setTab] = createSignal<Source>(
    untrack(() => {
      const preview = file()?.preview;
      return preview ? (preview.source ?? "file") : "codex";
    }),
  );
  createEffect(
    () => [],
    () => {
      // Showing the page lists the first app right away; an existing list is kept.
      if (!useStore.getState().chatHistoryFile) load("codex");
    },
  );
  const select = (source: Source) => {
    if (useStore.getState().chatHistoryImporting || source === tab()) return;
    setTab(source);
    discard();
    if (source !== "file") load(source);
  };
  const pending = createMemo(() => {
    const current = file();
    return !!current && !current.preview && !current.error;
  });
  const previews = createMemo(() => {
    const preview = file()?.preview;
    return preview ? [preview] : [];
  });
  const loadError = createMemo(() => {
    const error = file()?.error;
    return error ? `${translationDictionary().historyLoadFailed} ${error}` : "";
  });
  return (
    <div class="history-import" data-setting="chat-history-import">
      <p class="history-intro">
        {translationDictionary().historyImportDescription}
      </p>
      <SegmentedControl
        class="history-tabs"
        aria-label={attributeValue(translationDictionary().historySources)}
        value={tab()}
        onChange={select}
        options={sources.map((source) => ({
          value: source,
          disabled: busy() && tab() !== source,
          label: (
            <>
              {sourceIcon(source)}
              <span>
                {source === "codex"
                  ? "Codex"
                  : source === "claude-code"
                    ? "Claude Code"
                    : translationDictionary().historySourceFile}
              </span>
            </>
          ),
        }))}
      />
      <SettingsCard
        class="history-panel"
        aria-label={attributeValue(translationDictionary().historyImportTitle)}
      >
        <For
          each={previews()}
          keyed={(preview) => preview.id}
          fallback={
            <div class="history-pane-state" role="status">
              {pending() ? (
                <p>
                  {tab() === "file"
                    ? translationDictionary().historySourceFileOpening
                    : translationDictionary().historySourceReading}
                </p>
              ) : tab() === "file" ? (
                <>
                  <FileJson size={28} aria-hidden="true" />
                  <p>{translationDictionary().historySourceFileHint}</p>
                  <Button onClick={() => load("file")}>
                    {translationDictionary().historyChooseFile}
                  </Button>
                </>
              ) : (
                <>
                  <p>{loadError()}</p>
                  <Button onClick={() => load(tab())}>
                    {translationDictionary().historyRetry}
                  </Button>
                </>
              )}
            </div>
          }
        >
          {(preview) => <ImportList preview={preview()} />}
        </For>
      </SettingsCard>
    </div>
  );
}
function ImportList(_props: { preview: ChatHistoryPreview }) {
  const translationDictionary = useTranslationDictionary();
  const pathTip = usePathTooltip();
  const language = useStore((s) => s.settings.language);
  const busy = useStore((s) => s.chatHistoryImporting);
  const total = createMemo(() => _props.preview.conversations.length);
  const [query, setQuery] = createSignal("");
  const [project, setProject] = createSignal(ALL);
  const [sort, setSort] = createSignal<Sort>("newest");
  // A parsed export is usually imported whole; an app history is picked from.
  const [selected, setSelected] = createSignal<Set<string>>(
    untrack(
      () =>
        new Set(
          _props.preview.kind === "file"
            ? _props.preview.conversations.map((item) => item.id)
            : [],
        ),
    ),
  );
  let live = true;
  onSettled(() => () => {
    live = false;
  });
  const projectCounts = createMemo(() => {
    const counts = new Map<string, number>();
    for (const item of _props.preview.conversations)
      if (item.workspace)
        counts.set(item.workspace, (counts.get(item.workspace) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  });
  const items = createMemo(() => {
    const needle = query().toLocaleLowerCase().trim();
    const visible = _props.preview.conversations.filter(
      (item) =>
        (project() === ALL || item.workspace === project()) &&
        item.title.toLocaleLowerCase().includes(needle),
    );
    const order: Record<
      Sort,
      (a: ChatHistoryItem, b: ChatHistoryItem) => number
    > = {
      newest: (a, b) => b.modified - a.modified,
      oldest: (a, b) => a.modified - b.modified,
      title: (a, b) => a.title.localeCompare(b.title, language()),
    };
    return visible.sort(order[sort()]);
  });
  const visibleSelected = createMemo(
    () => items().filter((item) => selected().has(item.id)).length,
  );
  const format = createMemo(
    () =>
      new Intl.DateTimeFormat(language(), {
        dateStyle: "medium",
        timeStyle: "short",
      }),
  );
  const count = createMemo(() => selected().size);
  function toggle(ids: string[], on: boolean) {
    setSelected((old) => {
      const next = new Set(old);
      for (const id of ids) on ? next.add(id) : next.delete(id);
      return next;
    });
  }
  async function submit() {
    if (useStore.getState().chatHistoryImporting || !count()) return;
    const previewId = _props.preview.id,
      ids = count() === total() ? null : [...selected()],
      text = getTranslationDictionary();
    useStore.setState({
      chatHistoryImporting: true,
    });
    try {
      const result = await rpc.request.importChatHistory({
        previewId,
        ids,
      });
      // Success is visible in the list itself; only failures need a notice.
      if (result.failed)
        showNotice({
          level: "error",
          message: [
            text.historyImportFailed(result.failed),
            ...(result.errors ?? [])
              .slice(0, 3)
              .map(({ title, message }) => `${title}: ${message}`),
          ].join("\n"),
        });
      else if (live && _props.preview.id === previewId)
        setSelected(new Set<string>());
    } catch (error) {
      showError(error);
    } finally {
      useStore.setState({
        chatHistoryImporting: false,
      });
    }
  }
  return (
    <>
      <div class="history-toolbar">
        <SearchField
          class="history-search"
          aria-label={attributeValue(
            translationDictionary().historyImportSearch,
          )}
          placeholder={translationDictionary().historyImportSearch}
          value={query()}
          disabled={busy()}
          onInput={(event) => setQuery(event.currentTarget.value)}
        />
        {projectCounts().length > 0 && (
          <Select
            class="history-filter"
            aria-label={attributeValue(translationDictionary().historyProject)}
            value={project()}
            disabled={busy()}
            onChange={(event) => setProject(event.currentTarget.value)}
          >
            <option value={ALL}>
              {translationDictionary().historyAllProjects(total())}
            </option>
            {
              <For each={projectCounts()} keyed={([path, n]) => path}>
                {(_item, _index) => (
                  <option value={_item()[0]}>
                    {projectName(_item()[0])} ({_item()[1]})
                  </option>
                )}
              </For>
            }
          </Select>
        )}
        <Select
          class="history-sort"
          aria-label={attributeValue(translationDictionary().historySort)}
          value={sort()}
          disabled={busy()}
          onChange={(event) => {
            const next = event.currentTarget.value;
            if (next === "newest" || next === "oldest" || next === "title")
              setSort(next);
          }}
        >
          <option value="newest">
            {translationDictionary().historySortNewest}
          </option>
          <option value="oldest">
            {translationDictionary().historySortOldest}
          </option>
          <option value="title">
            {translationDictionary().historySortTitle}
          </option>
        </Select>
      </div>

      <label class="history-listhead">
        <Checkbox
          mixed={visibleSelected() > 0 && visibleSelected() < items().length}
          checked={items().length > 0 && visibleSelected() === items().length}
          disabled={busy() || !items().length}
          onChange={(event) =>
            toggle(
              items().map((item) => item.id),
              event.currentTarget.checked,
            )
          }
        />
        <span>
          {translationDictionary().historySelectShown(items().length)}
        </span>
        <span class="history-count" role="status">
          {translationDictionary().historyImportCount(count(), total())}
        </span>
      </label>

      <fieldset
        class="history-list"
        aria-label={attributeValue(translationDictionary().historyImportTitle)}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: The scroll region needs keyboard paging.
        tabindex={0}
        disabled={busy()}
      >
        {
          <For each={items()} keyed={(item) => item.id}>
            {(_item2, _index2) => {
              const detail = createMemo(() => {
                const item = _item2();
                return (
                  [
                    item.workspace && projectName(item.workspace),
                    item.messageCount !== undefined &&
                      translationDictionary().historyImportMessages(
                        item.messageCount,
                      ),
                    ...item.warnings.map(
                      (warning) =>
                        translationDictionary().historyImportWarnings[warning],
                    ),
                  ]
                    .filter(Boolean)
                    .join(" · ") || "\u00a0"
                );
              });
              return (
                <label class="history-item">
                  <Checkbox
                    aria-label={attributeValue(_item2().title)}
                    checked={selected().has(_item2().id)}
                    onChange={(event) =>
                      toggle([_item2().id], event.currentTarget.checked)
                    }
                  />
                  <span class="history-item-body">
                    <span
                      class="history-item-title"
                      aria-description={attributeValue(_item2().title)}
                    >
                      {_item2().title}
                    </span>
                    <span
                      class="history-item-detail"
                      {...pathTip(() => _item2().workspace)}
                    >
                      {detail()}
                    </span>
                  </span>
                  {_item2().modified > 0 && (
                    <time
                      class="history-item-date"
                      datetime={new Date(_item2().modified).toISOString()}
                    >
                      {format().format(_item2().modified)}
                    </time>
                  )}
                </label>
              );
            }}
          </For>
        }
        {!items().length && (
          <p class="history-empty">{translationDictionary().searchNoResults}</p>
        )}
      </fieldset>

      <div class="history-footer">
        <span class="history-note">
          {_props.preview.kind === "local"
            ? translationDictionary().historyImportToProjects
            : translationDictionary().historyImportToGeneral}{" "}
          {translationDictionary().historyImportLimits}
          {_props.preview.rejected > 0 &&
            ` ${translationDictionary().historyImportRejected(_props.preview.rejected)}`}
        </span>
        <Button
          variant="primary"
          disabled={busy() || !count()}
          onClick={() => {
            void submit();
          }}
        >
          {busy()
            ? translationDictionary().historyImportBusy
            : translationDictionary().historyImportSubmit(count())}
        </Button>
      </div>
    </>
  );
}
