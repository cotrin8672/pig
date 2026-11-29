import { Dynamic, JSX } from "@solidjs/web";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import {
  type StatisticsPeriod as Period,
  type StatisticsData,
  type TokenSplit,
  tokenKinds,
} from "../shared/statistics";
import { ContentPage } from "./ContentPage";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useFollowTip } from "./follow-tip";
import { useTranslationDictionary } from "./i18n";
import { ChevronRight, RefreshCw } from "./lucide";
import { SegmentedControl } from "./primitives/SegmentedControl";
import "./statistics.css";
function useTokenKindLabels() {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  return createMemo(() =>
    tokenKinds.map((id) => ({
      id,
      label: statisticsTranslations()[id],
    })),
  );
}
const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const tokens = (n: number) => compact.format(n);
const pct = (part: number, whole: number) =>
  whole ? `${((part / whole) * 100).toFixed(1)}%` : "—";
const sum = (s: TokenSplit) => s.input + s.output + s.cacheRead + s.cacheWrite;
const zero: TokenSplit = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
};
function sumModelTokens(models: StatisticsData["models"]) {
  const totals = { ...zero };
  for (const model of models)
    for (const kind of tokenKinds) totals[kind] += model.tokens[kind];
  return totals;
}
const shortDay = (day: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day)
    ? `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`
    : day;
function Placeholder(_props: { failed?: boolean }) {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  return (
    <>
      {_props.failed ? (
        <span
          class="muted"
          role="status"
          aria-label={attributeValue(statisticsTranslations().failed)}
        >
          —
        </span>
      ) : (
        <span
          class="stats-skeleton"
          role="status"
          aria-label={attributeValue(statisticsTranslations().loading)}
        />
      )}
    </>
  );
}
function Summary(_props2: {
  data: StatisticsData;
  pending: boolean;
  failed: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  const summaryRows = createMemo(() => {
    const data = _props2.data;
    const totals = sumModelTokens(data.models);
    const inputSide = totals.input + totals.cacheRead + totals.cacheWrite;
    return [
      [statisticsTranslations().total, tokens(sum(totals))],
      [statisticsTranslations().input, tokens(totals.input)],
      [statisticsTranslations().output, tokens(totals.output)],
      [
        statisticsTranslations().cacheRate,
        pct(totals.cacheRead, inputSide),
        statisticsTranslations().cacheRateHint,
      ],
      [
        data.cost.usd !== null && data.cost.missing > 0
          ? `${translationDictionary()["API-equivalent cost"]} · ${statisticsTranslations().costPartial}`
          : translationDictionary()["API-equivalent cost"],
        data.cost.usd === null ? "—" : `$${data.cost.usd.toFixed(2)}`,
      ],
    ];
  });
  return (
    <dl class="stats-summary" data-ui-surface="card">
      {
        <For each={summaryRows()} keyed={([label]) => label}>
          {(_item, _index) => (
            <div>
              <dt aria-description={attributeValue(_item()[2])}>
                {_item()[0]}
              </dt>
              <dd>
                {_props2.pending ? (
                  <Placeholder failed={_props2.failed} />
                ) : (
                  _item()[1]
                )}
              </dd>
            </div>
          )}
        </For>
      }
    </dl>
  );
}

/** Daily total tokens stacked by model; the model table is the legend. */
function DailyChart(_props3: {
  data: StatisticsData;
  pending: boolean;
  failed: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  // Keep neighboring narrow columns reachable while the tooltip is open.
  const tip = useFollowTip<number>("top");
  const { open, leave } = tip;
  const step = createMemo(() =>
    Math.max(1, Math.ceil(_props3.data.days.length / 14)),
  );
  const columns = createMemo(() =>
    _props3.data.days
      .filter((_, d) => d % step() === 0)
      .map((day, index) => {
        const d = index * step();
        const parts = _props3.data.models.map((m, i) => ({
          model: m,
          color: i % 6,
          value: (_props3.data.daily[m.id]?.slice(d, d + step()) ?? []).reduce(
            (n, split) => n + sum(split),
            0,
          ),
        }));
        const end =
          _props3.data.days[
            Math.min(d + step() - 1, _props3.data.days.length - 1)
          ];
        return {
          day,
          range: step() > 1 ? `${day} – ${end}` : day,
          parts,
          total: parts.reduce((n, p) => n + p.value, 0),
        };
      }),
  );
  const max = createMemo(() => Math.max(0, ...columns().map((c) => c.total)));
  const visibleColumn = createMemo(() => {
    const activeIndex = tip.active;
    return activeIndex === null ? undefined : columns()[activeIndex];
  });
  createEffect(
    createMemo(
      () =>
        _props3.pending || !max() || (tip.active !== null && !visibleColumn()),
    ),
    (hidden) => {
      if (hidden) tip.close();
    },
  );
  return (
    <section class="stats-panel stats-daily" data-ui-surface="card">
      <h2>
        {statisticsTranslations().daily}
        {step() > 1 && (
          <span>{statisticsTranslations().bucketDays(step())}</span>
        )}
      </h2>
      {_props3.pending ? (
        <div class="stats-loading">
          <Placeholder failed={_props3.failed} />
        </div>
      ) : max() ? (
        <div class="stats-chart">
          <div class="stats-gridlines" aria-hidden="true">
            {
              <For each={[max(), max() / 2, 0]} keyed={(value) => value}>
                {(_item2, _index2) => <span>{tokens(_item2())}</span>}
              </For>
            }
          </div>
          <div class="stats-columns">
            {
              <For each={columns()} keyed={(c) => c.day}>
                {(_item4, _index4) => (
                  <div class="stats-column">
                    <button
                      type="button"
                      class="stats-bar-area"
                      aria-label={attributeValue(
                        `${_item4().range}: ${tokens(_item4().total)}`,
                      )}
                      aria-describedby={attributeValue(
                        tip.describedBy(_index4()),
                      )}
                      onPointerEnter={(e) => {
                        const el = e.currentTarget;
                        open(_index4(), () => el.getBoundingClientRect());
                      }}
                      onPointerLeave={leave}
                      onFocus={(e) => {
                        const el = e.currentTarget;
                        if (el.matches(":focus-visible"))
                          open(_index4(), () => el.getBoundingClientRect());
                      }}
                      onBlur={leave}
                    >
                      <div
                        class="stats-stack"
                        style={{
                          height: `${(_item4().total / max()) * 100}%`,
                        }}
                      >
                        {
                          <For each={_item4().parts} keyed={(p) => p.model.id}>
                            {(_item3, _index3) => (
                              <span
                                data-model={attributeValue(_item3().color)}
                                style={{
                                  "flex-grow": _item3().value,
                                }}
                              />
                            )}
                          </For>
                        }
                      </div>
                    </button>
                    <span class="stats-day">{shortDay(_item4().day)}</span>
                  </div>
                )}
              </For>
            }
          </div>
        </div>
      ) : (
        <Empty />
      )}
      <Show when={visibleColumn()}>
        {(column) => (
          <div
            {...tip.panelProps}
            class="stats-tip ui-tooltip ui-tooltip-follow"
          >
            <For
              each={[
                {
                  key: tip.active,
                },
              ]}
              keyed={(_identity) => _identity.key}
            >
              {() => (
                <div class="ui-tooltip-swap">
                  <strong>{column().range}</strong>
                  {
                    <For each={column().parts} keyed={(p) => p.model.id}>
                      {(_item5, _index5) => (
                        <span data-model={attributeValue(_item5().color)}>
                          {_item5().model.name}
                          <b>{tokens(_item5().value)}</b>
                        </span>
                      )}
                    </For>
                  }
                  <span class="stats-tip-total">
                    {statisticsTranslations().totalLabel}
                    <b>{tokens(column().total)}</b>
                  </span>
                </div>
              )}
            </For>
          </div>
        )}
      </Show>
    </section>
  );
}

/** ccusage-style: exact per-model numbers; swatches double as chart legend. */
function ModelTable(_props4: { data: StatisticsData }) {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  const tokenKindLabels = useTokenKindLabels();
  const total = createMemo(() =>
    _props4.data.models.reduce((n, m) => n + sum(m.tokens), 0),
  );
  return (
    <>
      {_props4.data.models.length ? (
        <div class="stats-scroll">
          <table class="stats-table">
            <thead>
              <tr>
                <th scope="col">{statisticsTranslations().models}</th>
                {
                  <For each={tokenKindLabels()} keyed={(kind) => kind.id}>
                    {(_item6, _index6) => <th scope="col">{_item6().label}</th>}
                  </For>
                }
                <th scope="col">{statisticsTranslations().totalColumn}</th>
                <th scope="col">{statisticsTranslations().modelShare}</th>
                <th
                  scope="col"
                  aria-description={attributeValue(
                    statisticsTranslations().speedHint,
                  )}
                >
                  token/s
                </th>
              </tr>
            </thead>
            <tbody>
              {
                <For each={_props4.data.models} keyed={(m) => m.id}>
                  {(_item8, _index8) => {
                    const formattedSpeed = createMemo(() => {
                      const speed = _item8().tokensPerSecond;
                      return speed === null ? "—" : Math.round(speed);
                    });
                    return (
                      <tr>
                        <th
                          scope="row"
                          aria-description={attributeValue(_item8().id)}
                        >
                          <span
                            class="stats-swatch"
                            data-model={attributeValue(_index8() % 6)}
                          />
                          {_item8().name}
                        </th>
                        {
                          <For
                            each={tokenKindLabels()}
                            keyed={(kind) => kind.id}
                          >
                            {(_item7, _index7) => (
                              <td>{tokens(_item8().tokens[_item7().id])}</td>
                            )}
                          </For>
                        }
                        <td class="strong">{tokens(sum(_item8().tokens))}</td>
                        <td>{pct(sum(_item8().tokens), total())}</td>
                        <td
                          aria-description={attributeValue(
                            statisticsTranslations().speedSamples(
                              _item8().measuredRequests,
                              _item8().requests,
                            ),
                          )}
                        >
                          {formattedSpeed()}
                        </td>
                      </tr>
                    );
                  }}
                </For>
              }
            </tbody>
          </table>
        </div>
      ) : (
        <Empty />
      )}
    </>
  );
}
function Share(_props5: { part: number; whole: number }) {
  return (
    <span class="stats-share">
      <span class="stats-share-bar">
        <span
          style={{
            width: `${_props5.whole ? (_props5.part / _props5.whole) * 100 : 0}%`,
          }}
        />
      </span>
      {pct(_props5.part, _props5.whole)}
    </span>
  );
}

/** Where the initial context goes: each system prompt section, then tool declarations per extension. */
function ContextTable(_props6: { data: StatisticsData }) {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  const [open, setOpen] = createSignal<ReadonlySet<string | null>>(new Set());
  const _value = createMemo(() => _props6.data.initialContext);
  const system = createMemo(() =>
    _value().sections.reduce((n, s) => n + s.tokens, 0),
  );
  const declared = createMemo(() =>
    _value().sources.reduce((n, s) => n + s.tokens, 0),
  );
  const total = createMemo(() => system() + declared());
  return (
    <Show when={total()} fallback={<Empty />}>
      {(_visible) => {
        const sectionLabel = (id: string) => (
          <>
            {Object.entries(statisticsTranslations().sections).find(
              ([key]) => key === id,
            )?.[1] ?? <code>{id}</code>}
          </>
        );
        const row = (
          label: () => JSX.Element,
          value: () => number,
          className?: string,
        ) => (
          <tr class={className}>
            <th scope="row">{label()}</th>
            <td>
              <Share part={value()} whole={total()} />
            </td>
            <td class={className === "stats-group" ? "strong" : ""}>
              {tokens(value())}
            </td>
          </tr>
        );
        return (
          <div class="stats-scroll">
            <table class="stats-table stats-context">
              <thead>
                <tr>
                  <th scope="col">{statisticsTranslations().item}</th>
                  <th scope="col">{statisticsTranslations().modelShare}</th>
                  <th scope="col">tokens</th>
                </tr>
              </thead>
              <tbody>
                {row(
                  () => statisticsTranslations().systemPrompt,
                  system,
                  "stats-group",
                )}
                <For
                  each={[..._value().sections].sort(
                    (a, b) => b.tokens - a.tokens,
                  )}
                  keyed={(section) => section.id}
                >
                  {(section) =>
                    row(
                      () => sectionLabel(section().id),
                      () => section().tokens,
                    )
                  }
                </For>
                {row(
                  () => statisticsTranslations().toolDefinitions,
                  declared,
                  "stats-group",
                )}
                <For each={_value().sources} keyed={(source) => source.id}>
                  {(source) => (
                    <>
                      {row(
                        () => (
                          <button
                            type="button"
                            class="stats-expand"
                            aria-expanded={attributeValue(
                              open().has(source().id),
                            )}
                            onClick={() => {
                              const id = source().id;
                              setOpen((prev) => {
                                const next = new Set(prev);
                                if (!next.delete(id)) next.add(id);
                                return next;
                              });
                            }}
                          >
                            <ChevronRight size={12} aria-hidden="true" />
                            <span>
                              {source().id === null
                                ? statisticsTranslations().unknownSource
                                : source().id === "builtin"
                                  ? statisticsTranslations().builtinSource
                                  : source().id}
                            </span>
                            <small>{source().tools.length}</small>
                          </button>
                        ),
                        () => source().tokens,
                      )}
                      <Show when={open().has(source().id)}>
                        <For each={source().tools} keyed={(tool) => tool.name}>
                          {(tool) =>
                            row(
                              () => <code>{tool().name}</code>,
                              () => tool().tokens,
                              "stats-nested",
                            )
                          }
                        </For>
                      </Show>
                    </>
                  )}
                </For>
              </tbody>
            </table>
          </div>
        );
      }}
    </Show>
  );
}

/** Ranked by failures: repeated failing commands cost retries and output. */
function CommandTable(_props7: { data: StatisticsData }) {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  const _value2 = createMemo(() => _props7.data.commands);
  return (
    <>
      {_value2().rows.length ? (
        <div class="stats-scroll">
          <table class="stats-table">
            <thead>
              <tr>
                <th scope="col">{statisticsTranslations().command}</th>
                <th scope="col">{statisticsTranslations().runs}</th>
                <th scope="col">{statisticsTranslations().failures}</th>
                <th
                  scope="col"
                  aria-description={attributeValue(
                    statisticsTranslations().commandSuccessHint,
                  )}
                >
                  {statisticsTranslations().success}
                </th>
                <th
                  scope="col"
                  aria-description={attributeValue(
                    statisticsTranslations().unknownHint,
                  )}
                >
                  {statisticsTranslations().unknownOutcome}
                </th>
                <th
                  scope="col"
                  aria-description={attributeValue(
                    statisticsTranslations().sdkErrorsHint,
                  )}
                >
                  {statisticsTranslations().sdkErrors}
                </th>
                <th
                  scope="col"
                  aria-description={attributeValue(
                    statisticsTranslations().failureOutputHint,
                  )}
                >
                  {statisticsTranslations().failureOutput}
                </th>
              </tr>
            </thead>
            <tbody>
              {
                <For
                  each={_value2().rows}
                  keyed={(r) => `${r.shell}:${r.command}`}
                >
                  {(_item9, _index9) => {
                    const known = createMemo(
                      () => _item9().calls - _item9().unknown,
                    );
                    const ok = createMemo(() => known() - _item9().failures);
                    return (
                      <tr>
                        <th scope="row">
                          <code>{_item9().command}</code>
                          <small class="stats-shell">{_item9().shell}</small>
                        </th>
                        <td>{_item9().calls.toLocaleString()}</td>
                        <td class={_item9().failures ? "strong" : ""}>
                          {_item9().failures.toLocaleString()}
                        </td>
                        <td
                          class={known() && ok() / known() < 0.9 ? "warn" : ""}
                        >
                          {pct(ok(), known())}
                        </td>
                        <td>{_item9().unknown.toLocaleString()}</td>
                        <td>{_item9().sdkErrors.toLocaleString()}</td>
                        <td>
                          {_item9().failureBytes
                            ? `${tokens(_item9().failureBytes)}B`
                            : "—"}
                        </td>
                      </tr>
                    );
                  }}
                </For>
              }
            </tbody>
          </table>
        </div>
      ) : (
        <Empty />
      )}
    </>
  );
}
const detailTables = {
  models: ModelTable,
  commands: CommandTable,
  tools: ToolTable,
  contextBreakdown: ContextTable,
};
type Detail = keyof typeof detailTables;
function StatisticsDetailPanel(_props8: {
  data: StatisticsData;
  parts: Partial<StatisticsData>;
  failed: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  const views = ["models", "commands", "tools", "contextBreakdown"] as const;
  const [view, setView] = createSignal<Detail>("models");
  const ready = createMemo(() => {
    const selectedView = view();
    return (
      _props8.parts[
        selectedView === "contextBreakdown" ? "initialContext" : selectedView
      ] !== undefined
    );
  });
  const Table = createMemo(() => detailTables[view()]);
  return (
    <section
      class={`stats-panel stats-${view() === "contextBreakdown" ? "tools" : view()}`}
      data-ui-surface="card"
    >
      <h2>
        <SegmentedControl
          class="stats-tabs"
          aria-label={attributeValue(
            views.map((id) => statisticsTranslations()[id]).join(" / "),
          )}
          options={views.map((value) => ({
            value,
            label: statisticsTranslations()[value],
          }))}
          value={view()}
          onChange={setView}
        />
        {ready() && view() === "commands" && (
          <span
            aria-description={attributeValue(
              statisticsTranslations().commandCoverageHint,
            )}
          >
            {statisticsTranslations().commandCoverage(
              _props8.data.commands.unclassified,
              _props8.data.commands.unmeasured,
            )}
          </span>
        )}
        {ready() && view() === "tools" && (
          <span>
            {statisticsTranslations().calls(
              _props8.data.tools.reduce((count, tool) => count + tool.calls, 0),
            )}
          </span>
        )}
        {ready() && view() === "contextBreakdown" && (
          <span>{`${tokens([..._props8.data.initialContext.sections, ..._props8.data.initialContext.sources].reduce((n, s) => n + s.tokens, 0))} tokens`}</span>
        )}
      </h2>
      {ready() ? (
        <Dynamic component={Table()} data={_props8.data} />
      ) : (
        <div class="stats-loading">
          <Placeholder failed={_props8.failed} />
        </div>
      )}
    </section>
  );
}
function ToolTable(_props9: { data: StatisticsData }) {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  const calls = createMemo(() =>
    _props9.data.tools.reduce((count, tool) => count + tool.calls, 0),
  );
  return (
    <>
      {_props9.data.tools.length ? (
        <div class="stats-scroll">
          <table class="stats-table">
            <thead>
              <tr>
                <th scope="col">{statisticsTranslations().tools}</th>
                <th scope="col">{statisticsTranslations().share}</th>
                <th scope="col">{statisticsTranslations().failures}</th>
                <th scope="col">{statisticsTranslations().success}</th>
                <th
                  scope="col"
                  aria-description={attributeValue(
                    statisticsTranslations().definitionHint,
                  )}
                >
                  {statisticsTranslations().definition}
                </th>
              </tr>
            </thead>
            <tbody>
              {
                <For
                  each={[..._props9.data.tools].sort(
                    (a, b) => b.calls - a.calls,
                  )}
                  keyed={(tool) => tool.tool}
                >
                  {(_item0, _index0) => {
                    const rate = createMemo(() =>
                      _item0().calls
                        ? (_item0().calls - _item0().failures) / _item0().calls
                        : 1,
                    );
                    const formattedDefinition = createMemo(() => {
                      const definitionTokens = _item0().definitionTokens;
                      return definitionTokens === null
                        ? "—"
                        : tokens(definitionTokens);
                    });
                    return (
                      <tr>
                        <th scope="row">
                          <code>{_item0().tool}</code>
                        </th>
                        <td
                          aria-description={attributeValue(
                            `${_item0().calls.toLocaleString()}`,
                          )}
                        >
                          <Share part={_item0().calls} whole={calls()} />
                        </td>
                        <td>{_item0().failures.toLocaleString()}</td>
                        <td class={rate() < 0.9 ? "warn" : ""}>
                          {_item0().calls
                            ? pct(
                                _item0().calls - _item0().failures,
                                _item0().calls,
                              )
                            : "—"}
                        </td>
                        <td>{formattedDefinition()}</td>
                      </tr>
                    );
                  }}
                </For>
              }
            </tbody>
          </table>
        </div>
      ) : (
        <Empty />
      )}
    </>
  );
}
type Slice = {
  id: string;
  label: string;
  value: number;
  color: string;
};
const RING_R = 15.9155; // viewBox 42, circumference 100
const RING_WIDTH = 3.2;

/**
 * Donut with its legend and values next to it: no hover needed to read it.
 * Hovering a slice or its legend row highlights both and opens the shared
 * follow tooltip at the slice; moving on glides it to the next slice.
 */
function Donut(_props0: {
  title: string;
  note?: string;
  pending: boolean;
  failed: boolean;
  slices: Slice[];
  center: string;
  centerLabel: string;
}) {
  const total = createMemo(() =>
    _props0.slices.reduce((n, s) => n + s.value, 0),
  );
  const r = RING_R;
  // A small gap separates slices like the 1px seams elsewhere in the UI.
  const gap = createMemo(() =>
    _props0.slices.filter((s) => s.value > 0).length > 1 ? 1 : 0,
  );
  const ring = {
    current: null,
  } as {
    current: SVGSVGElement | null;
  };
  const tip = useFollowTip<string>("top");
  // Clockwise from 12 o'clock, in percent of the circumference.
  const arcs = createMemo(() => {
    let start = 0;
    return _props0.slices.map((slice) => {
      const length = total() ? (slice.value / total()) * 100 : 0;
      const arc = { slice, start, length };
      start += length;
      return arc;
    });
  });
  /** The ring's drawn centre and scale (the SVG keeps its square aspect). */
  const frame = () => {
    const box = ring.current?.getBoundingClientRect();
    if (!box) return;
    const scale = Math.min(box.width, box.height) / 42;
    return {
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
      scale,
    };
  };
  const midpoint = (arc: ReturnType<typeof arcs>[number]) => () => {
    const f = frame();
    if (!f) return new DOMRect();
    const angle = ((arc.start + arc.length / 2) / 100) * 2 * Math.PI;
    return new DOMRect(
      f.x + Math.sin(angle) * r * f.scale,
      f.y - Math.cos(angle) * r * f.scale,
    );
  };
  const hit = (event: PointerEvent) => {
    const f = frame();
    if (!f) return;
    const dx = event.clientX - f.x;
    const dy = event.clientY - f.y;
    // Slightly wider than the stroke so thin slices remain hoverable.
    if (Math.abs(Math.hypot(dx, dy) / f.scale - r) > RING_WIDTH / 2 + 1) {
      if (tip.active !== null) tip.leave();
      return;
    }
    const at = ((Math.atan2(dx, -dy) / (2 * Math.PI)) * 100 + 100) % 100;
    const arc = arcs().find(
      (a) => a.length > 0 && at >= a.start && at < a.start + a.length,
    );
    if (arc) tip.open(arc.slice.id, midpoint(arc));
  };
  const visibleArc = createMemo(() =>
    arcs().find((arc) => arc.slice.id === tip.active),
  );
  createEffect(
    createMemo(
      () =>
        _props0.pending || !total() || (tip.active !== null && !visibleArc()),
    ),
    (hidden) => {
      if (hidden) tip.close();
    },
  );
  return (
    <figure class="stats-donut">
      <figcaption aria-description={attributeValue(_props0.note)}>
        {_props0.title}
      </figcaption>
      {_props0.pending ? (
        <div class="stats-donut-ring">
          <Placeholder failed={_props0.failed} />
        </div>
      ) : total() ? (
        <div class="stats-donut-body">
          <div class="stats-donut-ring">
            <svg
              ref={(_element) => (ring.current = _element)}
              viewBox="0 0 42 42"
              aria-hidden="true"
              onPointerMove={hit}
              onPointerLeave={tip.leave}
            >
              <circle cx="21" cy="21" r={r} class="track" />
              <For each={arcs()} keyed={(arc) => arc.slice.id}>
                {(arc) => (
                  <circle
                    cx="21"
                    cy="21"
                    r={r}
                    data-slice={attributeValue(arc().slice.color)}
                    data-active={attributeValue(
                      tip.active === arc().slice.id || undefined,
                    )}
                    stroke-dasharray={`${Math.max(arc().length - gap(), 0)} ${100 - Math.max(arc().length - gap(), 0)}`}
                    stroke-dashoffset={25 - arc().start}
                  />
                )}
              </For>
            </svg>
            <span>
              <strong>{_props0.center}</strong>
              {_props0.centerLabel}
            </span>
          </div>
          <ul class="stats-donut-legend">
            {
              <For each={arcs()} keyed={(arc) => arc.slice.id}>
                {(_item1, _index1) => (
                  <li
                    data-slice={attributeValue(_item1().slice.color)}
                    data-active={attributeValue(
                      tip.active === _item1().slice.id || undefined,
                    )}
                    onPointerEnter={() => {
                      const arc = _item1();
                      if (arc.length > 0) tip.open(arc.slice.id, midpoint(arc));
                    }}
                    onPointerLeave={tip.leave}
                  >
                    <span>{_item1().slice.label}</span>
                    <b>{tokens(_item1().slice.value)}</b>
                    <small>{pct(_item1().slice.value, total())}</small>
                  </li>
                )}
              </For>
            }
          </ul>
        </div>
      ) : (
        <Empty />
      )}
      <Show when={visibleArc()}>
        {(arc) => (
          <div
            {...tip.panelProps}
            class="stats-tip ui-tooltip ui-tooltip-follow"
          >
            <For
              each={[
                {
                  key: arc().slice.id,
                },
              ]}
              keyed={(_identity5) => _identity5.key}
            >
              {() => (
                <div class="ui-tooltip-swap">
                  <span data-slice={attributeValue(arc().slice.color)}>
                    {arc().slice.label}
                    <b>
                      {tokens(arc().slice.value)} ·{" "}
                      {pct(arc().slice.value, total())}
                    </b>
                  </span>
                </div>
              )}
            </For>
          </div>
        )}
      </Show>
    </figure>
  );
}
function Composition(_props1: {
  data: StatisticsData;
  parts: Partial<StatisticsData>;
  failed: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  const tokenKindLabels = useTokenKindLabels();
  const tokenTotals = createMemo(() => sumModelTokens(_props1.data.models));
  const requests = createMemo(() =>
    _props1.data.models.reduce((n, m) => n + m.requests, 0),
  );
  const partial = createMemo(() => _props1.data.coverage.unknownUsage > 0);
  const divisor = createMemo(() => (partial() ? 1 : requests()));
  const context = createMemo(() => _props1.data.initialContext);
  const estimated = createMemo(() =>
    context().parts.reduce((n, p) => n + p.tokens, 0),
  );
  const initial = createMemo(() => context().measuredTotal ?? estimated());
  const contextUsageLabel = createMemo(() => {
    const contextWindow = context().contextWindow;
    return contextWindow
      ? statisticsTranslations().used(pct(initial(), contextWindow))
      : "";
  });
  return (
    <section class="stats-panel stats-composition" data-ui-surface="card">
      <Donut
        title={statisticsTranslations().mix}
        pending={!_props1.parts.models}
        failed={_props1.failed}
        note={
          partial()
            ? statisticsTranslations().knownTotals
            : statisticsTranslations().average
        }
        center={divisor() ? tokens(sum(tokenTotals()) / divisor()) : "—"}
        centerLabel="tokens"
        slices={tokenKindLabels().map((kind) => ({
          id: kind.id,
          label: kind.label,
          value: divisor() ? tokenTotals()[kind.id] / divisor() : 0,
          color: `kind-${kind.id}`,
        }))}
      />
      <Donut
        title={statisticsTranslations().initial}
        pending={!_props1.parts.initialContext}
        failed={_props1.failed}
        note={
          context().parts.length
            ? statisticsTranslations().estimated
            : statisticsTranslations().unmeasured
        }
        center={initial() ? tokens(initial()) : "—"}
        centerLabel={contextUsageLabel()}
        slices={context().parts.map((p, i) => ({
          id: p.id,
          label:
            {
              tools: statisticsTranslations().toolDefinitions,
              toolPrompts: statisticsTranslations().toolPrompts,
              base: statisticsTranslations().base,
              agents: statisticsTranslations().agents,
              skills: statisticsTranslations().skills,
              extensions: statisticsTranslations().extensions,
              other: statisticsTranslations().other,
            }[p.id] ?? p.label,
          value: p.tokens,
          color: `part-${i}`,
        }))}
      />
    </section>
  );
}
function Empty() {
  const translationDictionary = useTranslationDictionary();
  return (
    <p class="muted stats-empty">
      {translationDictionary().statisticsText.noRecords}
    </p>
  );
}
const empty: StatisticsData = {
  cost: {
    usd: null,
    missing: 0,
  },
  collectingSince: null,
  days: [],
  daily: {},
  models: [],
  tools: [],
  commands: {
    rows: [],
    unclassified: 0,
    unmeasured: 0,
  },
  initialContext: {
    parts: [],
    sources: [],
    sections: [],
    measuredTotal: null,
    contextWindow: null,
  },
  coverage: {
    unknownUsage: 0,
    dropped: 0,
    collection: "active",
  },
};
export function StatisticsView(_props10: {
  data: Partial<StatisticsData>;
  period: Period;
  onPeriod: (period: Period) => void;
  onRefresh?: () => void;
  busy?: boolean;
  status?: JSX.Element;
  failed?: boolean;
}) {
  const data = createMemo(() => ({
    ...empty,
    ..._props10.data,
  }));
  const translationDictionary = useTranslationDictionary();
  const statisticsTranslations = createMemo(
    () => translationDictionary().statisticsText,
  );
  const periods = ["today", "7d", "30d", "all"] as const;
  return (
    <ContentPage
      title={translationDictionary().Statistics}
      class="statistics-overview"
      actions={
        <div class="stats-header">
          {_props10.status && <span class="muted">{_props10.status}</span>}
          <SegmentedControl
            class="stats-periods"
            aria-label={attributeValue(statisticsTranslations().period)}
            options={periods.map((value) => ({
              value,
              label: statisticsTranslations()[value],
            }))}
            value={_props10.period}
            onChange={_props10.onPeriod}
          />
          {_props10.onRefresh && (
            <button
              type="button"
              class="stats-refresh sidebar-icon"
              onClick={() => _props10.onRefresh?.()}
              disabled={_props10.busy}
              aria-label={attributeValue(statisticsTranslations().refresh)}
            >
              <RefreshCw size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      }
    >
      <div class="statistics-page">
        <Summary
          data={data()}
          pending={!_props10.data.models}
          failed={_props10.failed ?? false}
        />
        <DailyChart
          data={data()}
          pending={!_props10.data.daily || !_props10.data.models}
          failed={_props10.failed ?? false}
        />
        <Composition
          data={data()}
          parts={_props10.data}
          failed={_props10.failed ?? false}
        />
        <StatisticsDetailPanel
          data={data()}
          parts={_props10.data}
          failed={_props10.failed ?? false}
        />
      </div>
    </ContentPage>
  );
}
