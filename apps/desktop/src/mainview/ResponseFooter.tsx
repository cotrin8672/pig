import CircleAlert from "@lucide/solid/icons/circle-exclamation-point";
import CircleStop from "@lucide/solid/icons/circle-stop";
import RefreshCw from "@lucide/solid/icons/refresh-cw";
import Sparkles from "@lucide/solid/icons/sparkles";
import Split from "@lucide/solid/icons/split";
import { Dynamic, type JSX } from "@solidjs/web";
import { createMemo, createSignal, onCleanup } from "solid-js";
import type { Message, ResponseStats } from "../shared/transcript";
import { useTranslationDictionary } from "./i18n";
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
  return { tier: "rich", label: "", rows };
}
type Files = NonNullable<ResponseStats["files"]>;
function LineDelta(props: { added: number; removed: number }) {
  return (
    <span class="response-delta">
      <span class="tool-add">+{props.added}</span>
      <span class="tool-del">−{props.removed}</span>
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
  return { tier: "rich", label: "", rows };
}
function duration(ms: number) {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}
export const ResponseFooter = function ResponseFooter(props: {
  sessionId: string;
  entryId?: string;
  userEntryId?: string;
  stats: ResponseStats;
  user?: Extract<Message, { role: "user" }>;
  canRegenerate: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const language = useStore((s) => s.settings.language);
  const tooltip = useTooltip();
  const address = useStore((s) => s.snapshots[props.sessionId]?.address);
  // Forks run on this PC's runtime, never on a paired PC's chat.
  const ready = useStore(
    (s) =>
      s.snapshots[props.sessionId]?.ready !== false &&
      !s.remoteChats[props.sessionId],
  );
  const [action, setAction] = createSignal<"fork" | "regenerate">();
  let actionPending = false,
    alive = true;
  onCleanup(() => {
    alive = false;
  });
  const canBranch = createMemo(() => !!address() && ready());
  const changedFiles = createMemo(() => props.stats.files ?? []);
  const changedFilesTooltip = createMemo(() =>
    filesTip(changedFiles(), translationDictionary()),
  );
  const outputSpeed = createMemo(() => {
    const tokensPerSecond = props.stats.tokensPerSecond;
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
    props.stats.stopReason === "error"
      ? { icon: CircleAlert, label: translationDictionary().Failed }
      : props.stats.stopReason === "aborted"
        ? { icon: CircleStop, label: translationDictionary().Stopped }
        : { icon: Sparkles, label: translationDictionary().Finished },
  );
  return (
    <div class={`response-footer ${props.stats.stopReason}`}>
      <div class="response-summary">
        <Dynamic component={status().icon} size={14} />
        <strong>
          {props.stats.imported
            ? translationDictionary().historyImported
            : status().label}
        </strong>
        {!props.stats.imported && (
          <span>· {duration(props.stats.durationMs)}</span>
        )}
        {props.stats.tools > 0 && (
          <span>· {translationDictionary().toolCount(props.stats.tools)}</span>
        )}
      </div>
      <div class="response-meta">
        <Chip>{props.stats.model}</Chip>
        {(outputSpeed() !== undefined || props.stats.totalTokens > 0) && (
          <Chip
            aria-description={
              translationDictionary()["Output speed · total tokens"]
            }
            {...tooltip(() => ({
              ...usageTip(props.stats, translationDictionary(), language()),
              side: "top",
            }))}
          >
            {outputSpeed()}
            {outputSpeed() !== undefined &&
              props.stats.totalTokens > 0 &&
              " · "}
            {props.stats.totalTokens > 0 &&
              new Intl.NumberFormat(language(), {
                notation: "compact",
                maximumFractionDigits: 1,
              }).format(props.stats.totalTokens)}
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
        <time datetime={new Date(props.stats.endedAt).toISOString()}>
          {new Date(props.stats.endedAt).toLocaleTimeString(language())}
        </time>
        <CopyButton
          label={translationDictionary()["Copy response"]}
          disabled={!props.stats.text}
          copy={() => navigator.clipboard.writeText(props.stats.text)}
          onError={showError}
        />
        <button
          type="button"
          aria-label={translationDictionary()["Branch into new chat"]}
          disabled={!props.entryId || !canBranch() || !!action()}
          onClick={() => {
            const sessionId = props.sessionId,
              entryId = props.entryId;
            if (entryId && canBranch())
              run("fork", () => forkChat(sessionId, entryId));
          }}
        >
          <Split size={14} />
        </button>
        {props.canRegenerate && props.user && props.userEntryId && (
          <button
            type="button"
            aria-label={translationDictionary().Regenerate}
            disabled={!canBranch() || !!action()}
            onClick={() => {
              const sessionId = props.sessionId,
                user = props.user,
                userEntryId = props.userEntryId;
              if (props.canRegenerate && canBranch() && user && userEntryId)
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
