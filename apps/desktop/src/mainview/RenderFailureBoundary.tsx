import type { JSX } from "@solidjs/web";
import { Errored } from "solid-js";
import { useTranslationDictionary } from "./i18n";
import { ErrorAlert } from "./patterns/ErrorAlert";
import { Button } from "./primitives/Button";

// Keep the first cause even when a later render or fallback fails. Do not
// persist application data or signal back into the failing reactive owner.
let firstFailure: string | undefined;
export const firstRenderFailure = () => firstFailure;

export function RenderFailureBoundary(props: { children: JSX.Element }) {
  const dictionary = useTranslationDictionary();
  return (
    <Errored
      fallback={(error, reset) => {
        const cause = error();
        firstFailure ??=
          cause instanceof Error
            ? (cause.stack ?? cause.message)
            : String(cause);
        console.error("View rendering failed", cause);
        return (
          <ErrorAlert>
            {String(error())}
            <Button onClick={() => reset()}>{dictionary().Retry}</Button>
          </ErrorAlert>
        );
      }}
    >
      {props.children}
    </Errored>
  );
}
