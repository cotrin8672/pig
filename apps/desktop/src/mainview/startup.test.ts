import { beforeEach, expect, mock, test } from "bun:test";
import { fileURLToPath } from "node:url";
import type {
  Appearance,
  Bootstrap,
  InstalledPackage,
} from "../shared/rpc-schema";
import type { Settings } from "../shared/settings";

if (process.env.PIG_STARTUP_CHILD !== "1") {
  test("initialization and background refresh with the real RPC controller", async () => {
    const child = Bun.spawn(
      [process.execPath, "test", fileURLToPath(import.meta.url)],
      {
        env: { ...process.env, PIG_STARTUP_CHILD: "1" },
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [code, out, error] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    expect(code, out + error).toBe(0);
  });
} else {
  const reads = {
    bootstrap: [] as ReturnType<typeof Promise.withResolvers<Bootstrap>>[],
    appearance: [] as ReturnType<typeof Promise.withResolvers<Appearance>>[],
    settings: [] as ReturnType<typeof Promise.withResolvers<Settings>>[],
    installed: [] as ReturnType<
      typeof Promise.withResolvers<InstalledPackage[]>
    >[],
  };
  let messages: {
    settings: (settings: Settings) => void;
    appearance: (appearance: Appearance) => void;
    installed: (installed: InstalledPackage[]) => void;
    projects: (projects: string[]) => void;
  };
  mock.module("./rpc-transport", () => ({
    createRendererRpc(handlers: { messages: typeof messages }) {
      messages = handlers.messages;
      return {
        send: { setSettings() {} },
        request: {
          bootstrap: () => {
            const read = Promise.withResolvers<Bootstrap>();
            reads.bootstrap.push(read);
            return read.promise;
          },
          appearance: () => {
            const read = Promise.withResolvers<Appearance>();
            reads.appearance.push(read);
            return read.promise;
          },
          settings: () => {
            const read = Promise.withResolvers<Settings>();
            reads.settings.push(read);
            return read.promise;
          },
          listInstalled: () => {
            const read = Promise.withResolvers<InstalledPackage[]>();
            reads.installed.push(read);
            return read.promise;
          },
          actionKeymaps: async () => [],
          listSessions: async () => [],
        },
      };
    },
  }));
  const cachedWorkspaces = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => cachedWorkspaces.get(key) ?? null,
      setItem: (key: string, value: string) => cachedWorkspaces.set(key, value),
      removeItem: (key: string) => cachedWorkspaces.delete(key),
    },
  });
  const { refresh, updateSettings } = await import("./rpc");
  const { useStore } = await import("./store");
  const initial = useStore.getState();
  const settings: Settings = { ...initial.settings, language: "ja" };
  const appearance: Appearance = { ...initial.appearance, backdrop: "mica" };
  const bootstrap: Bootstrap = {
    ...initial.bootstrap,
    generalCwd: "",
    projects: [],
  };
  const tick = () => Bun.sleep(0);
  beforeEach(() => {
    cachedWorkspaces.clear();
    reads.bootstrap.length =
      reads.appearance.length =
      reads.settings.length =
      reads.installed.length =
        0;
    useStore.setState(initial, true);
  });

  test("no initial language, connection or appearance is published until all reads complete", async () => {
    const seen: ReturnType<typeof useStore.getState>[] = [];
    const unsubscribe = useStore.subscribe((state) => seen.push(state));
    try {
      const pending = refresh();
      expect(reads.bootstrap).toHaveLength(1);
      expect(reads.settings).toHaveLength(1);
      expect(reads.appearance).toHaveLength(1);
      reads.bootstrap[0].resolve(bootstrap);
      reads.settings[0].resolve(settings);
      await tick();
      expect(useStore.getState().initialized).toBe(false);
      expect(seen).toEqual([]);
      reads.appearance[0].resolve(appearance);
      await pending;
      expect(seen).toHaveLength(1);
      expect(seen[0]).toMatchObject({
        initialized: true,
        settings,
        appearance,
        bootstrap,
      });
    } finally {
      unsubscribe();
    }
  });

  test("background refresh keeps the known screen and cannot undo newer publications", async () => {
    useStore.setState({ initialized: true, settings });
    const pending = refresh();
    const latestSettings = { ...settings, language: "en" as const };
    updateSettings({ language: "en" });
    messages.settings(latestSettings);
    const latestAppearance = { ...appearance, backdrop: "acrylic" as const };
    messages.appearance(latestAppearance);
    messages.projects(["latest"]);
    reads.bootstrap[0].resolve({ ...bootstrap, projects: ["stale"] });
    reads.appearance[0].resolve(appearance);
    await tick();
    expect(useStore.getState().initialized).toBe(true);
    expect(useStore.getState().settings).toBe(latestSettings);
    reads.settings[0].resolve(settings);
    await pending;
    expect(useStore.getState().settings).toBe(latestSettings);
    expect(useStore.getState().appearance).toBe(latestAppearance);
    expect(useStore.getState().bootstrap.projects).toEqual(["latest"]);
  });

  test("failed initialization leaves no fake empty or disconnected state and can be retried", async () => {
    const pending = refresh();
    reads.bootstrap[0].reject(new Error("offline"));
    reads.appearance[0].resolve(appearance);
    reads.settings[0].resolve(settings);
    await expect(pending).rejects.toThrow("offline");
    expect(useStore.getState()).toBe(initial);
    const retry = refresh();
    reads.bootstrap[1].resolve(bootstrap);
    reads.appearance[1].resolve(appearance);
    reads.settings[1].resolve(settings);
    await retry;
    expect(useStore.getState()).toMatchObject({ initialized: true, settings });
  });

  test("an invalid saved workspace falls back to one empty pane", async () => {
    cachedWorkspaces.set(
      "pig.pane-workspace",
      JSON.stringify({
        paneTree: {
          type: "split",
          axis: "rows",
          weights: [0.5, 0.5],
          children: [
            { type: "pane", id: 1 },
            { type: "pane", id: 1 },
          ],
        },
        activePane: 1,
        panes: { 1: { sessionId: "old" } },
      }),
    );
    const pending = refresh();
    reads.bootstrap[0].resolve(bootstrap);
    reads.appearance[0].resolve(appearance);
    reads.settings[0].resolve(settings);
    await pending;
    expect(useStore.getState()).toMatchObject({
      initialized: true,
      paneTree: initial.paneTree,
      panes: initial.panes,
      activePane: 1,
    });
    expect(useStore.getState().active).toBeUndefined();
  });

  test("new windows start empty and each reload reads only its own workspace", async () => {
    const start = async (workspaceId: string) => {
      useStore.setState(initial, true);
      const index = reads.bootstrap.length;
      const pending = refresh();
      reads.bootstrap[index].resolve({ ...bootstrap, workspaceId });
      reads.settings[index].resolve(settings);
      reads.appearance[index].resolve(appearance);
      await pending;
    };
    const workspace = (id: number) => ({
      paneTree: { type: "pane" as const, id },
      activePane: id,
      panes: { [id]: {} },
    });
    cachedWorkspaces.set("pig.pane-workspace", JSON.stringify(workspace(2)));
    await start("legacy");
    expect(useStore.getState()).toMatchObject(workspace(2));

    await start("second");
    expect(useStore.getState()).toMatchObject(workspace(1));
    useStore.setState(workspace(3));
    await start("legacy");
    expect(useStore.getState()).toMatchObject(workspace(2));
    await start("second");
    expect(useStore.getState()).toMatchObject(workspace(3));
  });

  test("an installed-package event distinguishes a confirmed empty list from an unread list", () => {
    expect(useStore.getState().installedLoaded).toBe(false);
    messages.installed([]);
    expect(useStore.getState()).toMatchObject({
      installed: [],
      installedLoaded: true,
    });
  });

  test("startup loads packages in the background and preserves newer update events", async () => {
    const pending = refresh();
    reads.bootstrap[0].resolve(bootstrap);
    reads.appearance[0].resolve(appearance);
    reads.settings[0].resolve(settings);
    await pending;
    expect(reads.installed).toHaveLength(1);
    expect(useStore.getState().installedLoaded).toBe(false);
    const pkg: InstalledPackage = {
      source: "npm:fixture",
      scope: "user",
      types: ["extension"],
      updateAvailable: false,
    };
    reads.installed[0].resolve([pkg]);
    await tick();
    expect(useStore.getState()).toMatchObject({
      installed: [pkg],
      installedLoaded: true,
    });
    const next = refresh();
    reads.bootstrap[1].resolve(bootstrap);
    reads.appearance[1].resolve(appearance);
    reads.settings[1].resolve(settings);
    await next;
    const updated = [{ ...pkg, updateAvailable: true }];
    messages.installed(updated);
    reads.installed[1].resolve([pkg]);
    await tick();
    expect(useStore.getState().installed).toBe(updated);
  });
}
