/** @jsxImportSource @solidjs/web */

import { createMemo, merge } from "solid-js";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { ArrowUp, Play, Square } from "./lucide";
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
  _props = merge(
    {
      waiting: false,
      stopping: false,
      resumable: false,
    },
    _props,
  );
  const translationDictionary = useTranslationDictionary();
  const resume = createMemo(() => _props.resumable && !_props.hasContent);
  const send = (
    <button
      type="submit"
      class="send-button"
      aria-label={attributeValue(
        resume()
          ? translationDictionary().Resume
          : translationDictionary().Send,
      )}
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
          aria-label={attributeValue(
            _props.stopping ? "Stopping…" : translationDictionary()["Sending…"],
          )}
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
          aria-label={attributeValue(translationDictionary().Stop)}
          aria-keyshortcuts="Escape"
          onClick={_props.onStop}
        >
          <Square size={15} fill="currentColor" aria-hidden="true" />
        </button>
      )}
    </>
  );
}
