/** @jsxImportSource @solidjs/web */

import { Dynamic, type JSX } from "@solidjs/web";
import { createMemo, createSignal, onCleanup } from "solid-js";
import type { Message, ResponseStats } from "../shared/transcript";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { CircleAlert, CircleStop, RefreshCw, Sparkles, Split } from "./lucide";
import { CopyButton } from "./patterns/CopyButton";
import { Chip } from "./primitives/Chip";
import { forkChat, regenerate } from "./rpc";
import { showError, useStore } from "./store";
import { type TipContent, useTooltip } from "./Tooltip";

type TranslationDictionary = ReturnType<
  ReturnType<typeof useTranslationDictionary>
>;

/** Per-response token breakdown for the speed/total chip's Tooltip. */
export function usageTip(
  stats: ResponseStats,
  translationDictionary: TranslationDictionary,
  language: string,
): TipContent {
  const num = new Intl.NumberFormat(language);
  const rows: [string, string][] = [
    [translationDictionary["Input tokens"], num.format(stats.input)],
    [translationDictionary["Cache read"], num.format(stats.cacheRead)],
    [translationDictionary["Cache write"], num.format(stats.cacheWrite)],
    [translationDictionary["Output tokens"], num.format(stats.output)],
    [translationDictionary.Requests, num.format(stats.requests)],
  ];
  if (stats.tokensPerSecond !== undefined)
    rows.push([
      translationDictionary["Output speed"],
      translationDictionary.tokensPerSecond(Math.round(stats.tokensPerSecond)),
    ]);
  if (stats.cost > 0)
    rows.push([
      translationDictionary["API-equivalent cost"],
      `$${stats.cost.toFixed(4)}`,
    ]);
  return {
    tier: "rich",
    label: "",
    rows,
  };
}
type Files = NonNullable<ResponseStats["files"]>;
function LineDelta(_props: { added: number; removed: number }) {
  return (
    <span class="response-delta">
      <span class="tool-add">+{_props.added}</span>
      <span class="tool-del">−{_props.removed}</span>
    </span>
  );
}

/** Per-file line counts for the changed-files chip's Tooltip. */
export function filesTip(
  files: Files,
  translationDictionary: TranslationDictionary,
): TipContent {
  const rows = files
    .slice(0, 4)
    .map((file): [string, JSX.Element] => [
      file.path,
      <LineDelta added={file.added} removed={file.removed} />,
    ]);
  if (files.length > 4)
    rows.push([translationDictionary.moreFiles(files.length - 4), ""]);
  return {
    tier: "rich",
    label: "",
    rows,
  };
}
function duration(ms: number) {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}
export const ResponseFooter = function ResponseFooter(_props2: {
  sessionId: string;
  entryId?: string;
  userEntryId?: string;
  stats: ResponseStats;
  user?: Extract<
    Message,
    {
      role: "user";
    }
  >;
  canRegenerate: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const language = useStore((s) => s.settings.language);
  const tooltip = useTooltip();
  const address = useStore((s) => s.snapshots[_props2.sessionId]?.address);
  const ready = useStore(
    (s) => s.snapshots[_props2.sessionId]?.ready !== false,
  );
  const [action, setAction] = createSignal<"fork" | "regenerate">();
  let actionPending = false,
    alive = true;
  onCleanup(() => {
    alive = false;
  });
  const canBranch = createMemo(() => !!address() && ready());
  const changedFiles = createMemo(() => _props2.stats.files ?? []);
  const changedFilesTooltip = createMemo(() =>
    filesTip(changedFiles(), translationDictionary()),
  );
  const outputSpeed = createMemo(() => {
    const tokensPerSecond = _props2.stats.tokensPerSecond;
    return tokensPerSecond === undefined
      ? undefined
      : translationDictionary().tokensPerSecond(Math.round(tokensPerSecond));
  });
  function run(kind: "fork" | "regenerate", request: () => Promise<unknown>) {
    if (!alive || actionPending) return;
    actionPending = true;
    setAction(kind);
    const finishAction = () => {
      actionPending = false;
      if (alive) setAction(undefined);
    };
    try {
      void request().catch(showError).finally(finishAction);
    } catch (error) {
      finishAction();
      showError(error);
    }
  }
  const status = createMemo(() =>
    _props2.stats.stopReason === "error"
      ? {
          icon: CircleAlert,
          label: translationDictionary().Failed,
        }
      : _props2.stats.stopReason === "aborted"
        ? {
            icon: CircleStop,
            label: translationDictionary().Stopped,
          }
        : {
            icon: Sparkles,
            label: translationDictionary().Finished,
          },
  );
  return (
    <div class={`response-footer ${_props2.stats.stopReason}`}>
      <div class="response-summary">
        <Dynamic component={status().icon} size={14} />
        <strong>
          {_props2.stats.imported
            ? translationDictionary().historyImported
            : status().label}
        </strong>
        {!_props2.stats.imported && (
          <span>· {duration(_props2.stats.durationMs)}</span>
        )}
        {_props2.stats.tools > 0 && (
          <span>
            · {translationDictionary().toolCount(_props2.stats.tools)}
          </span>
        )}
      </div>
      <div class="response-meta">
        <Chip>{_props2.stats.model}</Chip>
        {(outputSpeed() !== undefined || _props2.stats.totalTokens > 0) && (
          <Chip
            aria-description={attributeValue(
              translationDictionary()["Output speed · total tokens"],
            )}
            {...tooltip(() => ({
              ...usageTip(_props2.stats, translationDictionary(), language()),
              side: "top",
            }))}
          >
            {outputSpeed()}
            {outputSpeed() !== undefined &&
              _props2.stats.totalTokens > 0 &&
              " · "}
            {_props2.stats.totalTokens > 0 &&
              new Intl.NumberFormat(language(), {
                notation: "compact",
                maximumFractionDigits: 1,
              }).format(_props2.stats.totalTokens)}
          </Chip>
        )}
        {changedFiles().length ? (
          <Chip
            tabindex={0}
            {...tooltip(() => ({
              ...changedFilesTooltip(),
              side: "top",
            }))}
          >
            {translationDictionary().patchFiles(changedFiles().length)} ·{" "}
            <LineDelta
              added={changedFiles().reduce((sum, file) => sum + file.added, 0)}
              removed={changedFiles().reduce(
                (sum, file) => sum + file.removed,
                0,
              )}
            />
          </Chip>
        ) : null}
      </div>
      <div class="response-actions">
        <time datetime={new Date(_props2.stats.endedAt).toISOString()}>
          {new Date(_props2.stats.endedAt).toLocaleTimeString(language())}
        </time>
        <CopyButton
          label={translationDictionary()["Copy response"]}
          disabled={!_props2.stats.text}
          copy={() => navigator.clipboard.writeText(_props2.stats.text)}
          onError={showError}
        />
        <button
          type="button"
          aria-label={attributeValue(
            translationDictionary()["Branch into new chat"],
          )}
          disabled={!_props2.entryId || !canBranch() || !!action()}
          onClick={() => {
            const sessionId = _props2.sessionId,
              entryId = _props2.entryId;
            if (entryId && canBranch())
              run("fork", () => forkChat(sessionId, entryId));
          }}
        >
          <Split size={14} />
        </button>
        {_props2.canRegenerate && _props2.user && _props2.userEntryId && (
          <button
            type="button"
            aria-label={attributeValue(translationDictionary().Regenerate)}
            disabled={!canBranch() || !!action()}
            onClick={() => {
              const sessionId = _props2.sessionId,
                user = _props2.user,
                userEntryId = _props2.userEntryId;
              if (_props2.canRegenerate && canBranch() && user && userEntryId)
                run("regenerate", () =>
                  regenerate(sessionId, user, userEntryId),
                );
            }}
          >
            <RefreshCw size={14} />
          </button>
        )}
      </div>
    </div>
  );
};
