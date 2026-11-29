/** @jsxImportSource @solidjs/web */

import { Dynamic, JSX } from "@solidjs/web";
import { createMemo, For } from "solid-js";
import { attributeValue } from "../element-attributes";
import { OrbitTrail } from "./OrbitTrail";
import "./turn-spinner.css";
function Geometric(_props: { children: JSX.Element }) {
  return (
    <svg
      class="turn-spinner-geo"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      aria-hidden="true"
    >
      {_props.children}
    </svg>
  );
}
function ComputeGrid() {
  return (
    <Geometric>
      {
        <For
          each={[
            [2.6, 2.6, "diag-a"],
            [9.4, 2.6, "cross"],
            [16.2, 2.6, "diag-b"],
            [2.6, 9.4, "cross"],
            [9.4, 9.4, "center"],
            [16.2, 9.4, "cross"],
            [2.6, 16.2, "diag-b"],
            [9.4, 16.2, "cross"],
            [16.2, 16.2, "diag-a"],
          ]}
          keyed={([x, y, role]) => `${x}-${y}`}
        >
          {(_item, _index) => (
            <rect
              x={_item()[0] as number}
              y={_item()[1] as number}
              width="5.2"
              height="5.2"
              rx="1.2"
              fill="currentColor"
              stroke="none"
              class={`turn-spinner-geo-cell turn-spinner-geo-cell-${_item()[2]}`}
            />
          )}
        </For>
      }
    </Geometric>
  );
}
function HexWave() {
  return (
    <Geometric>
      {
        <For
          each={[
            {
              cx: 12,
              cy: 12,
              cls: "turn-spinner-geo-hex-core",
              delay: 0,
            },
            ...[0, 60, 120, 180, 240, 300].map((deg, i) => ({
              cx: 12 + Math.cos((deg * Math.PI) / 180) * 6.8,
              cy: 12 + Math.sin((deg * Math.PI) / 180) * 6.8,
              cls: "turn-spinner-geo-hex-ring",
              delay: -i * 0.22,
            })),
          ]}
          keyed={({ cx, cy, cls, delay }) =>
            `${cx.toFixed(1)}-${cy.toFixed(1)}`
          }
        >
          {(_item2, _index2) => (
            <g
              transform={`translate(${_item2().cx.toFixed(2)} ${_item2().cy.toFixed(2)})`}
            >
              <polygon
                points="0,-3.1 2.68,-1.55 2.68,1.55 0,3.1 -2.68,1.55 -2.68,-1.55"
                fill="currentColor"
                stroke="none"
                class={_item2().cls}
                style={{
                  "animation-delay": `${_item2().delay}s`,
                }}
              />
            </g>
          )}
        </For>
      }
    </Geometric>
  );
}
function HelixPair() {
  return (
    <Geometric>
      {
        <For each={[0, 1]} keyed={(row) => row}>
          {(_item4, _index4) => (
            <g opacity={_item4() ? 0.45 : 1}>
              {
                <For each={[4, 9, 14, 19]} keyed={(x) => x}>
                  {(_item3, _index3) => (
                    <circle
                      cx={_item3()}
                      cy="12"
                      r="1.65"
                      fill="currentColor"
                      stroke="none"
                      class="turn-spinner-geo-phase-dot"
                      style={{
                        "animation-delay": `${-_item4() - _index3() * 0.22}s`,
                      }}
                    />
                  )}
                </For>
              }
            </g>
          )}
        </For>
      }
    </Geometric>
  );
}
function Vacancy() {
  return (
    <Geometric>
      {
        <For
          each={[
            [4, 4, 1, 0],
            [13, 4, 0, 1],
            [13, 13, -1, 0],
            [4, 13, 0, -1],
          ]}
          keyed={([x, y, dx, dy]) => `${x}-${y}`}
        >
          {(_item5, _index5) => (
            <rect
              x={_item5()[0]}
              y={_item5()[1]}
              width="7"
              height="7"
              fill="currentColor"
              stroke="none"
              class="turn-spinner-geo-vacancy"
              style={
                {
                  "animation-delay": `${-_index5() * 0.6}s`,
                  "--dx": `${_item5()[2] * 9}px`,
                  "--dy": `${_item5()[3] * 9}px`,
                } as JSX.CSSProperties
              }
            />
          )}
        </For>
      }
    </Geometric>
  );
}
function PhaseSlits() {
  return (
    <Geometric>
      {
        <For each={[5, 10, 15, 20]} keyed={(x) => x}>
          {(_item6, _index6) => (
            <path
              d={`M${_item6()} 5v14`}
              class="turn-spinner-geo-slit"
              style={{
                "transform-origin": `${_item6()}px 12px`,
                "animation-delay": `${-_index6() * 0.18}s`,
              }}
            />
          )}
        </For>
      }
    </Geometric>
  );
}
function OffsetArc() {
  return (
    <Geometric>
      <path d="M12 3a9 9 0 1 1-9 9" class="turn-spinner-geo-orbit" />
      <path
        d="M12 7a5 5 0 0 0 0 10"
        class="turn-spinner-geo-orbit turn-spinner-geo-counter"
      />
    </Geometric>
  );
}
function Mechanical(_props2: { children: JSX.Element }) {
  return (
    <svg
      aria-hidden="true"
      class="turn-spinner-machine"
      viewBox="0 0 32 22"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      {_props2.children}
    </svg>
  );
}
function Cradle() {
  return (
    <Mechanical>
      <path d="M5 3h22" opacity=".4" />
      {
        <For each={[10, 16, 22]} keyed={(x) => x}>
          {(_item7, _index7) => (
            <g
              class={
                ["turn-spinner-m-left", "", "turn-spinner-m-right"][_index7()]
              }
            >
              <path d={`M${_item7()} 3v10`} />
              <circle cx={_item7()} cy="15" r="2.4" fill="currentColor" />
            </g>
          )}
        </For>
      }
    </Mechanical>
  );
}
function Switchboard() {
  return (
    <Mechanical>
      <path d="M2 15h9V7h9v6h10" opacity=".3" />
      <circle
        class="turn-spinner-m-pulse"
        r="1.5"
        fill="currentColor"
        stroke="none"
      />
    </Mechanical>
  );
}
const vars = (v: Record<string, string | number>) => v as JSX.CSSProperties;
const range = (n: number) =>
  Array.from(
    {
      length: n,
    },
    (_, i) => i,
  );
function Stardust() {
  return (
    <span class="turn-spinner-dust">
      {
        <For each={range(16)} keyed={(i) => i}>
          {(_item8, _index8) => (
            <i
              style={{
                "animation-duration": `${0.9 + ((_item8() * 7) % 5) * 0.22}s`,
                "animation-delay": `${-((_item8() * 0.37) % 1.3)}s`,
              }}
            />
          )}
        </For>
      }
    </span>
  );
}
function Hourglass() {
  return (
    <span class="turn-spinner-glass">
      <span class="turn-spinner-glass-top">
        <i />
      </span>
      <span class="turn-spinner-glass-stream">
        <i />
      </span>
      <span class="turn-spinner-glass-bottom">
        <i />
      </span>
    </span>
  );
}
const STAR = ["·", "✢", "✳", "✶", "✻", "✽", "✻", "✶", "✳", "✢"];
function Star() {
  return (
    <span class="turn-spinner-star">
      {
        <For each={STAR} keyed={false}>
          {(_item9, _index9) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: frames repeat; the index is the frame's identity
            <i
              style={vars({
                "--i": _index9,
              })}
            >
              {_item9()}
            </i>
          )}
        </For>
      }
    </span>
  );
}
function Scanner() {
  return (
    <span class="turn-spinner-scan">
      {
        <For each={range(6)} keyed={(i) => i}>
          {(_item0, _index0) => <i />}
        </For>
      }
      {
        <For each={range(3)} keyed={(i) => i}>
          {(_item1, _index1) => (
            <b
              style={vars({
                "--i": _item1(),
                opacity: [1, 0.5, 0.22][_item1()],
              })}
            />
          )}
        </For>
      }
    </span>
  );
}
function Spinner() {
  return (
    <svg class="turn-spinner-run-glyph" viewBox="0 0 16 20" aria-hidden="true">
      {
        <For
          each={[0.06, 0.13, 0.26, 0.46, 0.72, 1]}
          keyed={(opacity) => opacity}
        >
          {(_item10, _index10) => (
            <circle
              r={1.15 + _index10() * 0.13}
              opacity={_item10()}
              style={{
                "animation-delay": `${-(_index10() + 1) * 95}ms`,
              }}
            />
          )}
        </For>
      }
    </svg>
  );
}
function Dots() {
  return (
    <span class="turn-spinner-run-dots" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}
function Bars() {
  return (
    <span class="turn-spinner-run-bars" aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}
export const TURN_SPINNERS = {
  ComputeGrid,
  HexWave,
  HelixPair,
  Vacancy,
  PhaseSlits,
  OffsetArc,
  Cradle,
  Switchboard,
  Stardust,
  Hourglass,
  Star,
  Scanner,
  Spinner,
  Dots,
  Bars,
  Lagrange: () => <OrbitTrail figure="Lagrange" />,
  FigureEight: () => <OrbitTrail figure="FigureEight" />,
  Lorenz: () => <OrbitTrail figure="Lorenz" />,
};
export function TurnSpinner(_props3: { variant: keyof typeof TURN_SPINNERS }) {
  const Glyph = createMemo(() => TURN_SPINNERS[_props3.variant]);
  return (
    <span
      class="turn-spinner"
      aria-hidden="true"
      data-turn-spinner={attributeValue(_props3.variant)}
    >
      <Dynamic component={Glyph()} />
    </span>
  );
}
