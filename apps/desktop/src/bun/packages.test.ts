import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SUPPORTED_EXTENSIONS } from "../shared/supported-extensions";
import {
  coalescePackageReload,
  PromptQueue,
  withPackageLock,
} from "./package-queue";
import {
  mapSearchItem,
  packageOperation,
  packagePreviews,
  parsePreviews,
  repoUrl,
  searchPackages,
} from "./packages";

test("repository links normalize git transports and fall back only to GitHub", () => {
  expect(repoUrl("git+https://github.com/a/b.git")).toBe(
    "https://github.com/a/b",
  );
  expect(repoUrl("git://github.com/a/b.git")).toBe("https://github.com/a/b");
  expect(repoUrl(undefined, "https://github.com/a/b")).toBe(
    "https://github.com/a/b",
  );
  expect(repoUrl("javascript:alert(1)", "https://example.com")).toBeUndefined();
});
test("search cards map keywords, publisher and optional download counts", () => {
  const card = mapSearchItem({
    package: {
      name: "example",
      version: "1",
      keywords: ["pi-extension", "skills"],
      publisher: { username: "author" },
      links: { npm: "https://npmjs.com/package/example" },
    },
    downloads: { monthly: 42 },
  });
  expect(card).toMatchObject({
    name: "example",
    version: "1",
    types: ["extension", "skill"],
    publisher: "author",
    monthlyDownloads: 42,
  });
  expect(mapSearchItem({ package: {} }).monthlyDownloads).toBeNull();
  for (const monthly of [null, -1, 1.5, "42", NaN, Infinity])
    expect(
      mapSearchItem({ downloads: { monthly } }).monthlyDownloads,
    ).toBeNull();
  expect(mapSearchItem({ downloads: { monthly: 0 } }).monthlyDownloads).toBe(0);
});
test("previews accept only requested HTTPS images and fill missing names with null", () => {
  expect(
    parsePreviews(
      {
        previews: [
          {
            name: "a",
            media: { type: "image", url: "https://example.com/a.png" },
          },
          {
            name: "b",
            media: { type: "image", url: "http://example.com/b.png" },
          },
          { name: "c", media: { type: "video", url: "https://example.com/c" } },
          {
            name: "extra",
            media: { type: "image", url: "https://example.com" },
          },
        ],
      },
      ["a", "b", "c", "missing"],
    ),
  ).toEqual({
    a: "https://example.com/a.png",
    b: null,
    c: null,
    missing: null,
  });
  expect(parsePreviews(null, ["a"])).toEqual({ a: null });
});
test("untrusted search and preview inputs fail before fetching", async () => {
  await expect(
    searchPackages({ query: "x".repeat(201), page: 0 }),
  ).rejects.toThrow();
  await expect(searchPackages({ query: "", page: -1 })).rejects.toThrow();
  await expect(searchPackages({ query: "", page: 200 })).rejects.toThrow();
  await expect(searchPackages(null)).rejects.toThrow();
  await expect(
    packagePreviews({ names: Array(65).fill("a") }),
  ).rejects.toThrow();
});
test("resource queue serializes work and recovers after errors", async () => {
  const events: number[] = [];
  const first = withPackageLock(async () => {
    await Promise.resolve();
    events.push(1);
    throw new Error("expected");
  });
  const second = withPackageLock(async () => {
    events.push(2);
  });
  await expect(first).rejects.toThrow("expected");
  await second;
  expect(events).toEqual([1, 2]);
});

const fakeDependencies = (mutate = async () => {}) => ({
  configured: async () => [],
  mutate,
  installed: async () => [],
});
test("package operations reject unsafe names, unconfigured sources and bad IDs", async () => {
  for (const name of ["-x", "a@1", "../x", "Uppercase"]) {
    await expect(
      packageOperation(
        "install",
        { opId: "test", name },
        () => {},
        () => {},
        async () => {},
        () => {},
        fakeDependencies(),
      ),
    ).rejects.toThrow("Invalid npm package name");
  }
  for (const action of ["update", "uninstall"] as const) {
    await expect(
      packageOperation(
        action,
        { opId: "test", source: "npm:unknown" },
        () => {},
        () => {},
        async () => {},
        () => {},
        fakeDependencies(),
      ),
    ).rejects.toThrow("not configured");
  }
  for (const opId of [undefined, "", 1, "x".repeat(201)]) {
    await expect(
      packageOperation(
        "install",
        { opId, name: "x" },
        () => {},
        () => {},
        async () => {},
        () => {},
        fakeDependencies(),
      ),
    ).rejects.toThrow("operation ID");
  }
});
test("persisted mutations finish and warn after reload failures", async () => {
  for (const reload of [
    async () => ["chat: broken"],
    async () => {
      throw new Error("broken");
    },
  ]) {
    const events: string[] = [];
    await packageOperation(
      "install",
      { opId: "test", name: "x" },
      (event) => events.push(event.status),
      () => {
        events.push("installed");
      },
      reload,
      (warning) => {
        events.push("warning");
        expect(warning).toContain(
          "Installed npm:x, but reloading 1 open chat(s) failed:",
        );
      },
      fakeDependencies(),
    );
    expect(events).toEqual(["running", "installed", "done", "warning"]);
  }
});
test("successful installs finish before reload and do not block other installs", async () => {
  let release = () => {};
  let started = () => {};
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  const events: string[] = [];
  const first = packageOperation(
    "install",
    { opId: "first", name: "first" },
    (event) => events.push(event.status),
    () => {},
    async () => {
      started();
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    },
    () => {},
    fakeDependencies(),
  );
  await ready;
  try {
    expect(events).toEqual(["running", "done"]);
    await packageOperation(
      "install",
      { opId: "second", name: "second" },
      () => {},
      () => {},
      async () => {},
      () => {},
      fakeDependencies(),
    );
  } finally {
    release();
    await first;
  }
});
test("list refresh failures cannot leave persisted installs running", async () => {
  const events: string[] = [];
  const warnings: string[] = [];
  let reloaded = false;
  await packageOperation(
    "install",
    { opId: "test", name: "x" },
    (event) => events.push(event.status),
    () => {},
    async () => {
      reloaded = true;
    },
    (warning) => warnings.push(warning),
    {
      ...fakeDependencies(),
      installed: async () => {
        throw new Error("manifest unavailable");
      },
    },
  );
  expect(events).toEqual(["running", "done"]);
  expect(reloaded).toBe(true);
  expect(warnings[0]).toContain("refreshing the installed list failed");
});
test("a queued install does not delay completion of a persisted install", async () => {
  let release = () => {};
  let started = () => {};
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  const events: string[] = [];
  const first = packageOperation(
    "install",
    { opId: "first", name: "first" },
    (event) => events.push(event.status),
    () => {},
    async () => {},
    () => {},
    fakeDependencies(),
  );
  const second = packageOperation(
    "install",
    { opId: "second", name: "second" },
    () => {},
    () => {},
    async () => {},
    () => {},
    fakeDependencies(async () => {
      started();
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    }),
  );
  await ready;
  try {
    await first;
    expect(events).toEqual(["running", "done"]);
  } finally {
    release();
    await second;
  }
});
test("late installed snapshots never replace a newer published snapshot", async () => {
  let release = () => {};
  let started = () => {};
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  const publications: string[] = [];
  const first = packageOperation(
    "install",
    { opId: "first", name: "first" },
    () => {},
    () => publications.push("first"),
    async () => {},
    () => {},
    {
      ...fakeDependencies(),
      installed: async () => {
        started();
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return [];
      },
    },
  );
  await ready;
  await packageOperation(
    "install",
    { opId: "second", name: "second" },
    () => {},
    () => publications.push("second"),
    async () => {},
    () => {},
    fakeDependencies(),
  );
  release();
  await first;
  expect(publications).toEqual(["second"]);
});
test("failed later mutations do not hide a successful installed snapshot", async () => {
  let release = () => {};
  let started = () => {};
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  let published = false;
  const first = packageOperation(
    "install",
    { opId: "first", name: "first" },
    () => {},
    () => {
      published = true;
    },
    async () => {},
    () => {},
    {
      ...fakeDependencies(),
      installed: async () => {
        started();
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return [];
      },
    },
  );
  await ready;
  await expect(
    packageOperation(
      "install",
      { opId: "second", name: "second" },
      () => {},
      () => {},
      async () => {},
      () => {},
      fakeDependencies(async () => {
        throw new Error("offline");
      }),
    ),
  ).rejects.toThrow("offline");
  release();
  await first;
  expect(published).toBe(true);
});
test("reload requests coalesce and changes during reload get another pass", async () => {
  let release = () => {};
  let started = () => {};
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  let calls = 0;
  const reload = coalescePackageReload(async () => {
    if (++calls === 1) {
      started();
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      throw new Error("stale reload");
    }
    return [];
  });
  const first = reload();
  const second = reload();
  expect(second).toBe(first);
  await ready;
  expect(calls).toBe(1);
  const third = reload();
  release();
  expect(await third).toEqual([]);
  await Promise.all([first, second]);
  expect(calls).toBe(2);
  await reload();
  expect(calls).toBe(3);
});
test("mutation failures emit running then error with action and source", async () => {
  const events: string[] = [];
  await expect(
    packageOperation(
      "install",
      { opId: "test", name: "x" },
      (event) => events.push(event.status),
      () => {
        throw new Error("must not push");
      },
      async () => {
        throw new Error("must not reload");
      },
      () => {},
      fakeDependencies(async () => {
        throw new Error("npm failed with code 1");
      }),
    ),
  ).rejects.toThrow("install failed for npm:x: npm failed with code 1");
  expect(events).toEqual(["running", "error"]);
});
test("ENOENT only diagnoses npm when the missing command refers to npm", async () => {
  for (const path of ["npm.cmd", "settings.json"]) {
    const failure = Object.assign(new Error(`spawn ${path} ENOENT`), {
      code: "ENOENT",
      path,
    });
    await expect(
      packageOperation(
        "install",
        { opId: "test", name: "x" },
        () => {},
        () => {},
        async () => {},
        () => {},
        fakeDependencies(async () => {
          throw failure;
        }),
      ),
    ).rejects.toThrow(
      path === "npm.cmd" ? "npm was not found" : "settings.json",
    );
  }
});
test("abort skips a queued prompt but allows a subsequent prompt", async () => {
  const queue = new PromptQueue();
  const session = {};
  let release = () => {};
  const blocker = withPackageLock(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  await Promise.resolve();
  let calls = 0;
  const pending = queue.start(session, async () => {
    calls++;
  });
  queue.abort(session);
  release();
  await blocker;
  await pending;
  expect(calls).toBe(0);
  await queue.start(session, async () => {
    calls++;
  });
  expect(calls).toBe(1);
});
test("installed enrichment does not hold the resource lock", async () => {
  let release = () => {};
  let started = () => {};
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  const operation = packageOperation(
    "install",
    { opId: "test", name: "x" },
    () => {},
    () => {},
    async () => {},
    () => {},
    {
      ...fakeDependencies(),
      installed: async () => {
        started();
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return [];
      },
    },
  );
  await ready;
  await withPackageLock(async () => {
    release();
  });
  await operation;
});
test("preview failures retry and overlapping requests share in-flight names", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    await Promise.resolve();
    return calls === 1
      ? new Response("unavailable", { status: 503 })
      : Response.json({ previews: [] });
  }) as unknown as typeof fetch;
  try {
    await Promise.all([
      packagePreviews({ names: ["test-retry"] }),
      packagePreviews({ names: ["test-retry"] }),
    ]);
    expect(calls).toBe(1);
    await packagePreviews({ names: ["test-retry"] });
    expect(calls).toBe(2);
    await packagePreviews({ names: ["test-retry"] });
    expect(calls).toBe(2);
  } finally {
    globalThis.fetch = original;
  }
});
test("installed discovery is nonblocking and resource loads cannot overlap mutations", async () => {
  const home = await mkdtemp(join(tmpdir(), "pig-installed-"));
  try {
    const script = `
      import { expect } from "bun:test";
      import { mkdir, writeFile } from "node:fs/promises";
      import { join } from "node:path";
      import { DefaultPackageManager } from "@earendil-works/pi-coding-agent";
      const agent = join(${JSON.stringify(home)}, ".pi/agent");
      const manifest = join(agent, "npm/node_modules/fixture");
      await mkdir(manifest, { recursive: true });
      await writeFile(join(agent, "settings.json"), JSON.stringify({ packages: ["npm:fixture"] }));
      await writeFile(join(manifest, "package.json"), JSON.stringify({ name: "fixture", version: "1.0.0" }));
      let release;
      const network = new Promise(resolve => { release = resolve; });
      DefaultPackageManager.prototype.checkForAvailableUpdates = async () => {
        await network;
        return [{ source: "npm:fixture", scope: "user", type: "npm", displayName: "fixture" }];
      };
      const { listInstalled } = await import(${JSON.stringify(new URL("./packages.ts", import.meta.url).href)});
      let push;
      const updated = new Promise(resolve => { push = resolve; });
      const initial = await listInstalled(push);
      expect(initial).toMatchObject([{ name: "fixture", version: "1.0.0", updateAvailable: false }]);
      release();
      expect(await updated).toMatchObject([{ name: "fixture", updateAvailable: true }]);
      const { withPackageLock } = await import(${JSON.stringify(new URL("./package-queue.ts", import.meta.url).href)});
      const { loadExclusive } = await import(${JSON.stringify(new URL("./session-host.ts", import.meta.url).href)});
      let unlock, mutationStarted;
      const ready = new Promise(resolve => { mutationStarted = resolve; });
      const mutation = withPackageLock(async () => {
        mutationStarted();
        await new Promise(resolve => { unlock = resolve; });
      });
      await ready;
      let loaded = false;
      const loading = loadExclusive(async () => { loaded = true; });
      await Promise.resolve();
      await Promise.resolve();
      expect(loaded).toBe(false);
      unlock();
      await Promise.all([mutation, loading]);
      expect(loaded).toBe(true);
      const { packageOperation } = await import(${JSON.stringify(new URL("./packages.ts", import.meta.url).href)});
      await packageOperation(
        "install", { opId: "fixture", name: "fixture" },
        () => {}, () => {}, () => loadExclusive(async () => []), () => {},
        { configured: async () => [], installed: async () => [], mutate: async () => {} },
      );
    `;
    const env: Record<string, string | undefined> = {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
    };
    delete env.PI_CODING_AGENT_DIR;
    delete env.PI_OFFLINE;
    const child = Bun.spawn([process.execPath, "--eval", script], {
      cwd: join(import.meta.dir, "../.."),
      env,
      stdout: "pipe",
      stderr: "pipe",
    });
    const [code, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    expect({ code, stdout, stderr }).toMatchObject({ code: 0 });
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}, 30_000);
test("replaced subagent is absent from supported and npm marketplace search", async () => {
  const name = "@ogulcancelik/pi-codex-subagents";
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    Response.json({
      total: 1,
      objects: [{ package: { name } }],
    })) as unknown as typeof fetch;
  try {
    for (const supported of [false, true]) {
      expect(
        await searchPackages({ query: name, supported, page: 0 }),
      ).toMatchObject({ items: [], total: 0 });
    }
  } finally {
    globalThis.fetch = original;
  }
});
test("verified title and web-search extensions are listed even if npm is unavailable", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(null, { status: 503 })) as unknown as typeof fetch;
  try {
    for (const [name, version] of [
      ["@pi-archimedes/session-name", "2.15.0"],
      ["pi-web-access", "0.48.0"],
    ]) {
      const { items } = await searchPackages({
        query: name,
        supported: true,
        page: 0,
      });
      expect(items).toMatchObject([{ name, version }]);
    }
  } finally {
    globalThis.fetch = original;
  }
});

test("supported packages fetch exact scoped npm metadata rather than search rankings", async () => {
  const original = globalThis.fetch;
  const name = "@pi-archimedes/session-name";
  const urls: string[] = [];
  globalThis.fetch = (async (input) => {
    const url = String(input);
    urls.push(url);
    if (url === `https://registry.npmjs.org/${encodeURIComponent(name)}`)
      return Response.json({
        name,
        "dist-tags": { latest: "3.0.0" },
        time: { "3.0.0": "2026-11-01T00:00:00.000Z" },
        versions: {
          "3.0.0": {
            name,
            description: "Automatic session titles",
            keywords: ["pi-extension"],
            _npmUser: { name: "publisher" },
            repository: { url: "git+https://github.com/example/titles.git" },
          },
        },
      });
    if (
      url ===
      `https://api.npmjs.org/downloads/point/last-month/${encodeURIComponent(name)}`
    )
      return Response.json({ package: name, downloads: 123 });
    throw new Error(`Unexpected URL: ${url}`);
  }) as typeof fetch;
  try {
    const result = await searchPackages({
      query: name,
      supported: true,
      page: 0,
    });
    expect(urls).toHaveLength(2);
    expect(result).toMatchObject({
      total: 1,
      items: [
        {
          name,
          version: "3.0.0",
          description: "Automatic session titles",
          publisher: "publisher",
          date: "2026-11-01T00:00:00.000Z",
          monthlyDownloads: 123,
          types: ["extension"],
          repoUrl: "https://github.com/example/titles",
        },
      ],
    });
  } finally {
    globalThis.fetch = original;
  }
});
test("all supported packages retain descriptions and unknown counts offline", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("offline");
  }) as unknown as typeof fetch;
  try {
    const { items } = await searchPackages({
      query: "",
      supported: true,
      page: 0,
    });
    expect(items).toHaveLength(SUPPORTED_EXTENSIONS.length);
    for (const pkg of SUPPORTED_EXTENSIONS)
      expect(items.find((item) => item.name === pkg.name)).toMatchObject({
        version: pkg.verified,
        description: pkg.description,
        monthlyDownloads: null,
      });
    expect(items.every((item) => item.description.trim().length > 0)).toBe(
      true,
    );
  } finally {
    globalThis.fetch = original;
  }
});
test("registry and download failures preserve independently available supported package data", async () => {
  const original = globalThis.fetch;
  const pkg = SUPPORTED_EXTENSIONS[0];
  let registry: unknown;
  let downloads: unknown;
  globalThis.fetch = (async (input) =>
    String(input).startsWith("https://registry.npmjs.org/")
      ? registry === undefined
        ? new Response(null, { status: 503 })
        : Response.json(registry)
      : downloads === undefined
        ? new Response(null, { status: 503 })
        : Response.json(downloads)) as typeof fetch;
  try {
    const load = async () =>
      (await searchPackages({ query: pkg.name, supported: true, page: 0 }))
        .items[0];
    downloads = { package: pkg.name, downloads: 0 };
    expect(await load()).toMatchObject({
      description: pkg.description,
      version: pkg.verified,
      monthlyDownloads: 0,
    });
    registry = {
      name: pkg.name,
      "dist-tags": { latest: "9.0.0" },
      versions: { "9.0.0": { name: pkg.name, _npmUser: { name: "author" } } },
    };
    downloads = undefined;
    expect(await load()).toMatchObject({
      description: pkg.description,
      version: "9.0.0",
      publisher: "author",
      monthlyDownloads: null,
    });
    registry = { name: "unrelated-package" };
    downloads = { package: "unrelated-package", downloads: 100 };
    expect(await load()).toMatchObject({
      version: pkg.verified,
      description: pkg.description,
      monthlyDownloads: null,
    });
    expect(
      await searchPackages({ query: "", supported: true, page: 1 }),
    ).toEqual({
      items: [],
      total: 0,
      pageSize: 50,
    });
  } finally {
    globalThis.fetch = original;
  }
});

test("oversized registry responses are rejected", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(" ".repeat(5 * 1024 * 1024 + 1))) as unknown as typeof fetch;
  try {
    await expect(
      searchPackages({ query: "size-test", page: 0 }),
    ).rejects.toThrow("exceeds 5 MB");
  } finally {
    globalThis.fetch = original;
  }
});
