import { Dynamic, type JSX } from "@solidjs/web";
import { createMemo, For } from "solid-js";
import { OrbitTrail } from "./OrbitTrail";
import "./turn-spinner.css";
function Geometric(props: { children: JSX.Element }) {
  return (
    <svg
      class="turn-spinner-geo"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      aria-hidden="true"
    >
      {props.children}
    </svg>
  );
}
function ComputeGrid() {
  return (
    <Geometric>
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
        keyed={([x, y]) => `${x}-${y}`}
      >
        {(item) => (
          <rect
            x={item()[0] as number}
            y={item()[1] as number}
            width="5.2"
            height="5.2"
            rx="1.2"
            fill="currentColor"
            stroke="none"
            class={`turn-spinner-geo-cell turn-spinner-geo-cell-${item()[2]}`}
          />
        )}
      </For>
    </Geometric>
  );
}
function HexWave() {
  return (
    <Geometric>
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
        keyed={({ cx, cy }) => `${cx.toFixed(1)}-${cy.toFixed(1)}`}
      >
        {(item) => (
          <g
            transform={`translate(${item().cx.toFixed(2)} ${item().cy.toFixed(2)})`}
          >
            <polygon
              points="0,-3.1 2.68,-1.55 2.68,1.55 0,3.1 -2.68,1.55 -2.68,-1.55"
              fill="currentColor"
              stroke="none"
              class={item().cls}
              style={{
                "animation-delay": `${item().delay}s`,
              }}
            />
          </g>
        )}
      </For>
    </Geometric>
  );
}
function HelixPair() {
  return (
    <Geometric>
      <For each={[0, 1]}>
        {(item) => (
          <g opacity={item ? 0.45 : 1}>
            <For each={[4, 9, 14, 19]}>
              {(item, index) => (
                <circle
                  cx={item}
                  cy="12"
                  r="1.65"
                  fill="currentColor"
                  stroke="none"
                  class="turn-spinner-geo-phase-dot"
                  style={{
                    "animation-delay": `${-item - index() * 0.22}s`,
                  }}
                />
              )}
            </For>
          </g>
        )}
      </For>
    </Geometric>
  );
}
function Vacancy() {
  return (
    <Geometric>
      <For
        each={[
          [4, 4, 1, 0],
          [13, 4, 0, 1],
          [13, 13, -1, 0],
          [4, 13, 0, -1],
        ]}
        keyed={([x, y]) => `${x}-${y}`}
      >
        {(item, index) => (
          <rect
            x={item()[0]}
            y={item()[1]}
            width="7"
            height="7"
            fill="currentColor"
            stroke="none"
            class="turn-spinner-geo-vacancy"
            style={
              {
                "animation-delay": `${-index() * 0.6}s`,
                "--dx": `${item()[2] * 9}px`,
                "--dy": `${item()[3] * 9}px`,
              } as JSX.CSSProperties
            }
          />
        )}
      </For>
    </Geometric>
  );
}
function PhaseSlits() {
  return (
    <Geometric>
      <For each={[5, 10, 15, 20]}>
        {(item, index) => (
          <path
            d={`M${item} 5v14`}
            class="turn-spinner-geo-slit"
            style={{
              "transform-origin": `${item}px 12px`,
              "animation-delay": `${-index() * 0.18}s`,
            }}
          />
        )}
      </For>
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
function Mechanical(props: { children: JSX.Element }) {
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
      {props.children}
    </svg>
  );
}
function Cradle() {
  return (
    <Mechanical>
      <path d="M5 3h22" opacity=".4" />

      <For each={[10, 16, 22]}>
        {(item, index) => (
          <g
            class={["turn-spinner-m-left", "", "turn-spinner-m-right"][index()]}
          >
            <path d={`M${item} 3v10`} />
            <circle cx={item} cy="15" r="2.4" fill="currentColor" />
          </g>
        )}
      </For>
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
      <For each={range(16)}>
        {(item) => (
          <i
            style={{
              "animation-duration": `${0.9 + ((item * 7) % 5) * 0.22}s`,
              "animation-delay": `${-((item * 0.37) % 1.3)}s`,
            }}
          />
        )}
      </For>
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
      <For each={STAR} keyed={false}>
        {(item, index) => (
          <i
            style={{
              "--i": index,
            }}
          >
            {item()}
          </i>
        )}
      </For>
    </span>
  );
}
function Scanner() {
  return (
    <span class="turn-spinner-scan">
      <For each={range(6)}>{() => <i />}</For>

      <For each={range(3)}>
        {(item) => (
          <b
            style={{
              "--i": item,
              opacity: [1, 0.5, 0.22][item],
            }}
          />
        )}
      </For>
    </span>
  );
}
function Spinner() {
  return (
    <svg class="turn-spinner-run-glyph" viewBox="0 0 16 20" aria-hidden="true">
      <For each={[0.06, 0.13, 0.26, 0.46, 0.72, 1]}>
        {(item, index) => (
          <circle
            r={1.15 + index() * 0.13}
            opacity={item}
            style={{
              "animation-delay": `${-(index() + 1) * 95}ms`,
            }}
          />
        )}
      </For>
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
export function TurnSpinner(props: { variant: keyof typeof TURN_SPINNERS }) {
  const Glyph = createMemo(() => TURN_SPINNERS[props.variant]);
  return (
    <span
      class="turn-spinner"
      aria-hidden="true"
      data-turn-spinner={props.variant}
    >
      <Dynamic component={Glyph()} />
    </span>
  );
}
