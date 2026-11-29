/** @jsxImportSource @solidjs/web */
import { Show } from "solid-js";
import { useTranslationDictionary } from "./i18n";
import { TURN_SPINNERS, TurnSpinner } from "./running-indicator/TurnSpinner";

const variants = Object.keys(TURN_SPINNERS) as (keyof typeof TURN_SPINNERS)[];
const seed = Math.floor(Math.random() * 0x100000000);

// A remount (e.g. after compaction) must not reroll the current turn.
function variantFor(turnKey: string) {
  let hash = seed;
  for (let i = 0; i < turnKey.length; i++)
    hash = Math.imul(hash ^ turnKey.charCodeAt(i), 16777619);
  return variants[(hash >>> 0) % variants.length];
}
export const RunningIndicator = function RunningIndicator(_props: {
  symbol?: string;
  message?: string;
  turnKey?: string;
}) {
  const translationDictionary = useTranslationDictionary();
  return (
    <p class="muted running" role="status">
      <Show
        when={_props.symbol}
        fallback={<TurnSpinner variant={variantFor(_props.turnKey ?? "")} />}
      >
        {(symbol) => <>{symbol()}</>}
      </Show>
      <span>{_props.message ?? translationDictionary()["Working…"]}</span>
    </p>
  );
};
