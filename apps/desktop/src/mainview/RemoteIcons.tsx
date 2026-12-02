import FolderSymlink from "@lucide/solid/icons/folder-symlink";
import Monitor from "@lucide/solid/icons/monitor";
import "./pc-color.css";

const PC_COLORS = 6;
/** Stable per-PC colour slot (1..6) from its id, so renaming a PC keeps its colour. */
// shortcut: hashing can give two PCs the same colour, assign slots per paired PC if that bites.
export function pcColor(hostId: string) {
  let hash = 0;
  for (const char of hostId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return String((hash % PC_COLORS) + 1);
}

/** A project on a paired PC, tinted with that PC's colour. */
export function RemoteFolderIcon(props: { host: string; size?: number }) {
  return (
    <FolderSymlink
      size={props.size ?? 13}
      aria-hidden="true"
      class="pc-color"
      data-pc-color={pcColor(props.host)}
    />
  );
}

/** A paired PC, in the same colour as its projects. */
export function RemotePCIcon(props: { host: string; size?: number }) {
  return (
    <Monitor
      size={props.size ?? 13}
      aria-hidden="true"
      class="pc-color"
      data-pc-color={pcColor(props.host)}
    />
  );
}
