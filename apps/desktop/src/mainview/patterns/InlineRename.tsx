/** @jsxImportSource @solidjs/web */

import { createSignal, merge, onSettled } from "solid-js";
import { attributeValue } from "../element-attributes";
import { TextField } from "../primitives/TextField";
import "./inline-rename.css";

/** Edits a title in place: Enter or leaving the field commits, Escape restores. */
export function InlineRename(_props: {
  value: string;
  label: string;
  placeholder?: string;
  allowEmpty?: boolean;
  /** Select the whole value on focus; otherwise place the caret at the end. */
  selectAll?: boolean;
  onCommit: (value: string) => void;
  onDone: () => void;
}) {
  _props = merge(
    {
      allowEmpty: false,
      selectAll: true,
    },
    _props,
  );
  const [draft, setDraft] = createSignal(_props.value);
  let field: HTMLInputElement | undefined;
  onSettled(() => {
    const input = field;
    if (!input) return;
    input.focus();
    if (_props.selectAll) input.select();
    else input.setSelectionRange(input.value.length, input.value.length);
  });
  let settled = false;
  const finish = (commit: boolean) => {
    if (settled) return;
    settled = true;
    const next = draft().trim();
    if (commit && next !== _props.value.trim() && (next || _props.allowEmpty))
      _props.onCommit(next);
    _props.onDone();
  };
  return (
    <TextField
      class="inline-rename"
      aria-label={attributeValue(_props.label)}
      placeholder={_props.placeholder}
      value={draft()}
      maxlength={512}
      ref={(input) => {
        field = input;
      }}
      onInput={(event) => setDraft(event.currentTarget.value)}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === "Enter") {
          event.preventDefault();
          finish(true);
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          finish(false);
        }
      }}
    />
  );
}
