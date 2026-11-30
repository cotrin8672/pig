/** @jsxImportSource @solidjs/web */
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { RemoteProjectPicker } from "../../mainview/RemoteProjectPicker";
import { useStore } from "../../mainview/store";
import { TooltipLayer } from "../../mainview/Tooltip";
import type { RemoteProject } from "../../shared/remote-workspace";
import { setStoryRemoteProjectRequests } from "../browser-rpc";
import {
  installPreview,
  type PreviewArgs,
  previewDefaults,
} from "../current-ui/fixtures";
import { PreviewTheme } from "../current-ui/Previews";

type Mode = "ready" | "loading" | "error";
type ExplorerArgs = PreviewArgs & { mode: Mode };

const host = {
  id: "storybook-folders",
  name: "自宅PC",
  online: true,
  projects: [],
};
// Folders on the remote PC: drive roots, then children. Same-named `web` folders show why the path tooltip exists.
const tree: Record<string, string[]> = {
  "C:\\": ["Users", "tools"],
  "D:\\": ["work", "archive"],
  "C:\\Users": ["gummy"],
  "C:\\Users\\gummy": ["ghq", "dotfiles", "Documents"],
  "C:\\Users\\gummy\\ghq": ["pig", "piris"],
  "C:\\Users\\gummy\\ghq\\pig": ["apps", "docs", "web"],
  "D:\\work": ["client-a", "web"],
  "D:\\work\\client-a": Array.from(
    { length: 24 },
    (_, i) => `module-${String(i + 1).padStart(2, "0")}`,
  ),
};
const folder = (path: string): RemoteProject => ({
  id: path,
  name: path.split("\\").filter(Boolean).at(-1) ?? path,
  path,
});
const child = (parent: string, name: string) =>
  `${parent.replace(/\\$/, "")}\\${name}`;

const meta = {
  title: "Settings/Remote Folder Explorer",
  parameters: {
    appPreview: true,
    docs: {
      description: {
        component:
          "接続先PCのドライブからフォルダーを辿り、新しいProjectとして追加する。名前にホバーするとフルパスを表示する。",
      },
    },
  },
  args: { ...previewDefaults, mode: "ready" },
  argTypes: {
    scene: { control: false },
    mode: { control: "inline-radio", options: ["ready", "loading", "error"] },
  },
  beforeEach: ({ args }) => {
    const restore = installPreview(args);
    // The picker shows cached lists first; each story starts uncached.
    useStore.setState({ remoteHosts: [host], remoteLists: {} });
    const stop = setStoryRemoteProjectRequests({
      remoteWorkspace({ query }) {
        if (args.mode === "loading") return new Promise(() => {});
        if (args.mode === "error") throw new Error("接続先に届きません。");
        if (query.op === "projects")
          return [folder("C:\\Users\\gummy\\ghq\\pig")];
        if (query.op === "folders") {
          const { parent } = query;
          return parent
            ? (tree[parent] ?? []).map((name) => folder(child(parent, name)))
            : ["C:\\", "D:\\"].map(folder);
        }
        if (query.op === "addFolder") return folder(query.folder);
        throw new Error("この操作は見本では利用できません。");
      },
      remoteProjectsSave: () => true,
    });
    return () => {
      stop();
      restore();
    };
  },
  render: (args) => (
    <PreviewTheme args={args}>
      <TooltipLayer>
        <RemoteProjectPicker
          host={host}
          initialTab="folders"
          close={() => {}}
        />
      </TooltipLayer>
    </PreviewTheme>
  ),
} satisfies Meta<ExplorerArgs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Drives: Story = { name: "ドライブから辿る" };
export const Loading: Story = { name: "読み込み中", args: { mode: "loading" } };
export const Failed: Story = { name: "取得失敗", args: { mode: "error" } };
