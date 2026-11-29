import { createSignal } from "solid-js";
import { StatisticsView } from "../../mainview/StatisticsView";
import type { StatisticsPeriod } from "../../shared/statistics";
import type { StatisticsFixture } from "./statistics-data";

/** The production view, with fixture-only controls and no host requests. */
export function StatisticsPage(props: { data: StatisticsFixture }) {
  const [period, setPeriod] = createSignal<StatisticsPeriod>("7d");
  return (
    <StatisticsView data={props.data} period={period()} onPeriod={setPeriod} />
  );
}
