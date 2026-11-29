import { createEffect, createMemo, createSignal } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { StatisticsData, StatisticsPeriod } from "../shared/statistics";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { rpc } from "./rpc";
import { StatisticsView } from "./StatisticsView";
import { listenStatistics } from "./statistics-progress";
import { showError } from "./store";

/** Mounted only on the statistics page. Late period responses cannot replace newer data. */
export function Statistics() {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  const [period, setPeriod] = createSignal<StatisticsPeriod>("7d");
  const [refresh, setRefresh] = createSignal(0);
  const [data, setData] = createSignal<Partial<StatisticsData>>({});
  const [busy, setBusy] = createSignal(true);
  const [failed, setFailed] = createSignal(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: manual refresh restarts this polling generation.
  createEffect(
    createMemo(() => [period(), refresh(), statisticsTranslations().failed], {
      equals: shallow,
    }),
    () => {
      const _current = period(),
        _current2 = statisticsTranslations();
      let disposed = false;
      let running = false;
      let timer: ReturnType<typeof setTimeout>;
      let notified = false;
      let unsubscribe: (() => void) | undefined;
      const load = async () => {
        if (running || disposed) return;
        running = true;
        setBusy(true);
        setFailed(false);
        const requestId = crypto.randomUUID();
        unsubscribe = listenStatistics(requestId, (part) => {
          if (!disposed)
            setData((prev) => ({
              ...prev,
              ...part,
            }));
        });
        try {
          const next = await rpc.request.statistics({
            period: _current,
            requestId,
          });
          if (!disposed) {
            setData(next);
            setFailed(false);
            notified = false;
          }
        } catch {
          if (!disposed) {
            setFailed(true);
            if (!notified) showError(_current2.failed);
            notified = true;
          }
        } finally {
          unsubscribe();
          running = false;
          if (!disposed) {
            setBusy(false);
            clearTimeout(timer);
            timer = setTimeout(() => {
              if (!document.hidden) void load();
            }, 30_000);
          }
        }
      };
      const focus = () => {
        void load();
      };
      void load();
      window.addEventListener("focus", focus);
      return () => {
        disposed = true;
        unsubscribe?.();
        clearTimeout(timer);
        window.removeEventListener("focus", focus);
      };
    },
  );
  return (
    <StatisticsView
      data={data()}
      period={period()}
      busy={busy()}
      failed={failed()}
      onPeriod={(next) => {
        if (next !== period()) {
          setData({});
          setBusy(true);
          setFailed(false);
          setPeriod(next);
        }
      }}
      onRefresh={() => setRefresh((n) => n + 1)}
      status={
        failed() ? (
          statisticsTranslations().failed
        ) : (
          <span
            aria-description={attributeValue(
              statisticsTranslations().coverage(
                data().coverage?.unknownUsage ?? 0,
                data().coverage?.dropped ?? 0,
              ),
            )}
          >
            {data().coverage?.collection === "disabled"
              ? statisticsTranslations().disabled
              : busy() && !data().collectingSince
                ? statisticsTranslations().loading
                : data().coverage?.unknownUsage || data().coverage?.dropped
                  ? statisticsTranslations().partial
                  : !data().collectingSince
                    ? statisticsTranslations().noRecords
                    : null}
          </span>
        )
      }
    />
  );
}
