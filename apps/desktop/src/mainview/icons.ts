import type { LucideIcon, LucideIconData } from "@lucide/solid";
import Icon from "@lucide/solid/Icon";
import { createComponent } from "@solidjs/web";
import { merge } from "solid-js";

// Published types describe child nodes with <svg> attributes, so `d` needs a cast.
const folderPlusCorner = {
  name: "folder-plus-corner",
  size: 24,
  node: [
    [
      "path",
      {
        d: "M11 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v4",
        key: "folder",
      },
    ],
    ["path", { d: "M18 14v6", key: "plus-v" }],
    ["path", { d: "M15 17h6", key: "plus-h" }],
  ],
} as unknown as LucideIconData;
/** Folder with a plus badge in the bottom-right corner (Lucide style). */
export const FolderPlusCorner: LucideIcon = (props) =>
  createComponent(Icon, merge(props, { icon: folderPlusCorner }));
