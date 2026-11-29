/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { Archive } from "./lucide";
import "./archive-toggle.css";
export function ArchiveToggle(_props: {
  active: boolean;
  count: number;
  archiveLabel: string;
  backLabel: string;
  onToggle: () => void;
}) {
  return (
    <>
      {_props.count <= 0 && !_props.active ? null : (
        <button
          type="button"
          class="archived-chats"
          aria-pressed={attributeValue(_props.active)}
          onClick={_props.onToggle}
        >
          <Archive size={12} aria-hidden="true" />
          {_props.active
            ? _props.backLabel
            : `${_props.archiveLabel} (${_props.count})`}
        </button>
      )}
    </>
  );
}
