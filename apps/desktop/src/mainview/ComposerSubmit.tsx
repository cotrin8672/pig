import { createMemo } from "solid-js";
import { useTranslationDictionary } from "./i18n";
import ArrowUp from "@lucide/solid/icons/arrow-up";
import Play from "@lucide/solid/icons/play";
import Square from "@lucide/solid/icons/square";
import { Spinner } from "./primitives/Spinner";

/**
 * One action slot: Send, Resume after interruption, pending spinner, or Stop.
 * A typed next message replaces Stop with Send; pending spinners are disabled.
 */
export function ComposerSubmit(_props: {
  busy: boolean;
  waiting?: boolean;
  stopping?: boolean;
  resumable?: boolean;
  hasContent: boolean;
  disabled: boolean;
  onStop: () => void;
}) {
  const translationDictionary = useTranslationDictionary();
  const resume = createMemo(() => _props.resumable && !_props.hasContent);
  const send = (
    <button
      type="submit"
      class="send-button"
      aria-label={
        resume() ? translationDictionary().Resume : translationDictionary().Send
      }
      disabled={_props.disabled}
    >
      {resume() ? (
        <Play size={17} fill="currentColor" aria-hidden="true" />
      ) : (
        <ArrowUp size={19} aria-hidden="true" />
      )}
    </button>
  );
  return (
    <>
      {_props.stopping || _props.waiting ? (
        <button
          type="button"
          class="send-button waiting"
          aria-label={
            _props.stopping ? "Stopping…" : translationDictionary()["Sending…"]
          }
          aria-busy="true"
          disabled
        >
          <Spinner size={17} />
        </button>
      ) : !_props.busy || _props.hasContent ? (
        send
      ) : (
        <button
          type="button"
          class="send-button"
          aria-label={translationDictionary().Stop}
          aria-keyshortcuts="Escape"
          onClick={_props.onStop}
        >
          <Square size={15} fill="currentColor" aria-hidden="true" />
        </button>
      )}
    </>
  );
}
