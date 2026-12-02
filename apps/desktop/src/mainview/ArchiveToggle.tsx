import Archive from "@lucide/solid/icons/archive";
import { Show } from "solid-js";
import { attributeValue } from "./element-attributes";
import "./archive-toggle.css";
export function ArchiveToggle(props: {
  active: boolean;
  count: number;
  archiveLabel: string;
  backLabel: string;
  onToggle: () => void;
}) {
  return (
    <Show
      when={props.count <= 0 && !props.active}
      fallback={
        <button
          type="button"
          class="archived-chats"
          aria-pressed={attributeValue(props.active)}
          onClick={props.onToggle}
        >
          <Archive size={12} aria-hidden="true" />
          {props.active
            ? props.backLabel
            : `${props.archiveLabel} (${props.count})`}
        </button>
      }
    >
      {null}
    </Show>
  );
}
