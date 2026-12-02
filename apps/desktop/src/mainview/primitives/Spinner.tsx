import LoaderCircle from "@lucide/solid/icons/loader-circle";
import "./spinner.css";

/** Pass label only when no visible text already names the operation. */
export function Spinner(props: { size?: number; label?: string }) {
  return (
    <LoaderCircle
      size={props.size ?? 14}
      class="spinner"
      role={props.label ? "img" : undefined}
      aria-label={props.label || undefined}
      aria-hidden={props.label ? undefined : "true"}
    />
  );
}
