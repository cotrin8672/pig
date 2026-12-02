import Search from "@lucide/solid/icons/search";
import X from "@lucide/solid/icons/x";
import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import "./search-field.css";

type SearchFieldProps = Omit<
  JSX.IntrinsicElements["input"],
  "class" | "children"
> & {
  variant?: "field" | "inline";
  class?: JSX.IntrinsicElements["div"]["class"];
  children?: JSX.Element;
} & (
    | { onClear?: undefined; clearLabel?: undefined }
    | { onClear: () => void; clearLabel: string }
  );

/** Shared search field; trailing actions remain in the same wrapper. */
export function SearchField(props: SearchFieldProps) {
  const input = omit(
    props,
    "variant",
    "class",
    "onClear",
    "clearLabel",
    "children",
  );
  return (
    <div
      class={["ui-search-field", props.class]}
      data-variant={props.variant ?? "field"}
    >
      <Search size={props.variant === "inline" ? 14 : 16} aria-hidden="true" />
      <input {...input} />
      {props.onClear && props.value ? (
        <button
          type="button"
          aria-label={props.clearLabel}
          onClick={() => props.onClear?.()}
        >
          <X size={12} aria-hidden="true" />
        </button>
      ) : null}
      {props.children}
    </div>
  );
}
