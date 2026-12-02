import { expect, test } from "bun:test";
import { remoteChat } from "./remote-chat";

test("read rotates a suspended view without redirecting old sends or receipt lookups", async () => {
  const a = { hostId: "host", sessionId: "chat", epoch: 1 };
  let epoch = 1;
  const info = { id: "chat", cwd: "root", title: "fixture", modified: 0 };
  const snapshot = () => ({
    address: { ...a, epoch },
    info,
    transcript: { records: [], running: false },
  });
  const receipts: number[] = [];
  const host = {
    listSessions: async () => [info],
    openSession: async () => snapshot(),
    sessionAddress: () => ({ ...a, epoch }),
    isSuspended: () => epoch === 2,
    wakeSession: async () => {
      epoch = 3;
      return snapshot();
    },
    readSessionSnapshot: async () => snapshot(),
    broker: { pending: () => [] },
    remoteReceipt: () => "unknown",
    prompt: async (addr: typeof a) => {
      if (addr.epoch !== epoch) throw Error("stale");
      return { disposition: "started" };
    },
    getPromptReceipt: (addr: typeof a) => {
      receipts.push(addr.epoch);
      return { state: "unknown" };
    },
  };
  const run = remoteChat(
    host as unknown as Parameters<typeof remoteChat>[0],
    () => ["root"],
  );
  const call = (q: unknown) => run("peer", q, () => {});
  const { chats } = (await call({ op: "list" })) as {
    chats: { chat: string }[];
  };
  const { view } = (await call({ op: "open", chat: chats[0].chat })) as {
    view: string;
  };
  epoch = 2;
  const resumed = (await call({ op: "read", view })) as { view: string };
  expect(resumed.view).toBeString();
  expect(resumed.view).not.toBe(view);
  const send = { op: "send", view, id: "one", text: "hello" };
  await expect(call(send)).rejects.toThrow("stale");
  await call({ op: "receipt", view, id: "one" });
  expect(receipts).toEqual([1]);
  expect(await call({ ...send, view: resumed.view })).toEqual({
    disposition: "started",
  });
});

test("remote reads share the full transcript once per seq, never host-only UI state", async () => {
  const address = { hostId: "host", sessionId: "chat", epoch: 1 };
  const info = { id: "chat", cwd: "root", title: "fixture", modified: 0 };
  const tool = {
    id: "t",
    kind: "message",
    message: { role: "toolResult", toolCallId: "c", content: [] },
  };
  const snapshot = {
    address,
    snapshotSeq: 4,
    info,
    sessionUI: { secret: true },
    sessionAccounts: { a: "b" },
    transcript: { records: [tool], tools: {}, running: false },
  };
  const host = {
    listSessions: async () => [info],
    openSession: async () => snapshot,
    sessionAddress: () => address,
    isSuspended: () => false,
    readSessionSnapshot: async () => snapshot,
    broker: { pending: () => [] },
  };
  const run = remoteChat(
    host as unknown as Parameters<typeof remoteChat>[0],
    () => ["root"],
  );
  const call = (q: unknown) =>
    run("peer", q, () => {}) as unknown as Promise<{
      chats: { chat: string }[];
      view: string;
      snapshot: Record<string, unknown> & {
        snapshotSeq: number;
        transcript: { records: unknown[] };
      };
    }>;
  const { chats } = await call({ op: "list" });
  const opened = await call({ op: "open", chat: chats[0].chat });
  expect(opened.snapshot.transcript.records).toEqual([tool]);
  expect(opened.snapshot.sessionUI).toBeUndefined();
  expect(opened.snapshot.sessionAccounts).toBeUndefined();
  expect(
    (await call({ op: "read", view: opened.view, seq: 4 })) as unknown,
  ).toEqual({
    waitingForHost: false,
  });
  expect(
    (await call({ op: "read", view: opened.view, seq: 3 })).snapshot
      .snapshotSeq,
  ).toBe(4);
});

test("a disconnected opener is cancelled and receipt/control capacity survives slow work", async () => {
  const gate = Promise.withResolvers<never>();
  const cancelled: string[] = [];
  const run = remoteChat(
    {
      openSession: () => gate.promise,
      cancelOpen: ({ openId }: { openId: string }) => cancelled.push(openId),
    } as unknown as Parameters<typeof remoteChat>[0],
    () => ["root"],
  );
  const call = (q: unknown, s?: AbortSignal) => run("peer", q, () => {}, s);
  const [p] = (await call({ op: "projects" })) as {
    id: string;
    name: string;
    path: string;
  }[];
  const ctl = new AbortController();
  const tasks = Array.from({ length: 6 }, () =>
    call({ op: "new", project: p.id }, ctl.signal),
  );
  ctl.abort();
  expect(
    (await Promise.allSettled(tasks)).every((x) => x.status === "rejected"),
  ).toBe(true);
  expect(cancelled.length).toBe(6);
  await expect(call({ op: "new", project: p.id })).rejects.toThrow("busy");
  expect(await call({ op: "projects" })).toEqual([p]);
  gate.reject(Error("fixture settled"));
  await Bun.sleep(0);
  await expect(call({ op: "new", project: p.id })).rejects.toThrow(
    "fixture settled",
  );
});

test("folders browse from drive roots and register a chosen folder", async () => {
  const registered: string[] = [];
  const run = remoteChat(
    {} as Parameters<typeof remoteChat>[0],
    () => ["root"],
    async (cwd, check) => {
      check();
      registered.push(cwd);
      return cwd;
    },
  );
  const call = (q: unknown) => run("peer", q, () => {});
  type Folder = { id: string; path: string };
  const roots = (await call({ op: "folders" })) as Folder[];
  expect(roots.length).toBeGreaterThan(0);
  const children = (await call({
    op: "folders",
    parent: roots[0].id,
  })) as Folder[];
  const target = children[0] ?? roots[0];
  const added = (await call({ op: "addFolder", folder: target.id })) as Folder;
  expect(added.path).toBe(target.path);
  expect(registered).toEqual([target.path]);
  await expect(call({ op: "folders", parent: "0".repeat(64) })).rejects.toThrow(
    "Invalid",
  );
});

test("two connections with the same send ID share one dispatch but not cancellation authority", async () => {
  const scope = "root",
    address = { hostId: "host", sessionId: "chat", epoch: 1 };
  const info = { id: "chat", cwd: scope, title: "fixture" };
  let prepare = Promise.withResolvers<void>(),
    calls = 0,
    dispatches = 0,
    cancels = 0;
  const run = remoteChat(
    {
      listSessions: async () => [info],
      openSession: async () => ({ address, info }),
      async prompt(_params: unknown, _admit: unknown, authorize: () => void) {
        calls++;
        await prepare.promise;
        authorize();
        dispatches++;
        return { disposition: "started" };
      },
      cancelPrompt() {
        cancels++;
      },
    } as unknown as Parameters<typeof remoteChat>[0],
    () => [scope],
  );
  const request = (op: unknown, ctl?: AbortController, check = () => {}) =>
    run("same-peer", op, check, ctl?.signal);
  const { chats } = (await request({ op: "list" })) as {
    chats: { chat: string }[];
  };
  const { view } = (await request({ op: "open", chat: chats[0].chat })) as {
    view: string;
  };
  const send = { op: "send", id: "one", view, text: "hello" };
  for (const disconnect of [0, 1]) {
    prepare = Promise.withResolvers<void>();
    const clients = [new AbortController(), new AbortController()];
    const results = Promise.allSettled(
      clients.map((ctl) => request(send, ctl)),
    );
    await expect(request({ ...send, text: "conflict" })).rejects.toThrow(
      "REQUEST_ID_CONFLICT",
    );
    clients[disconnect].abort();
    prepare.resolve();
    const pair = await results;
    expect(pair[disconnect].status).toBe("rejected");
    expect(pair[1 - disconnect].status).toBe("fulfilled");
  }
  expect({ calls, dispatches, cancels }).toEqual({
    calls: 2,
    dispatches: 2,
    cancels: 0,
  });
  prepare = Promise.withResolvers<void>();
  const clients = [new AbortController(), new AbortController()];
  const results = Promise.allSettled(clients.map((ctl) => request(send, ctl)));
  for (const ctl of clients) ctl.abort();
  prepare.resolve();
  expect((await results).every((r) => r.status === "rejected")).toBe(true);
  expect({ calls, dispatches, cancels }).toEqual({
    calls: 3,
    dispatches: 2,
    cancels: 1,
  });
});
