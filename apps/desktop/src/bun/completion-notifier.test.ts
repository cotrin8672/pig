import { expect, spyOn, test } from "bun:test";
import type { DesktopState } from "../shared/desktop-state";
import type { UIRequest } from "../shared/extension-ui";
import type { Snapshot } from "../shared/rpc-schema";
import { emptyTranscript } from "../shared/transcript";
import { createCompletionNotifier } from "./completion-notifier";
import { UIRequestBroker } from "./ui-request-broker";

test("completion notifier clears completion only when needed and notifies once", () => {
  let clears = 0,
    completions = 0,
    notices = 0,
    system = 0,
    attended = true;
  const desktop: DesktopState = { sessions: {} };
  const receive = createCompletionNotifier({
    desktopState: {
      value: desktop,
      clearCompletion: () => {
        clears++;
        desktop.sessions.chat = { pinned: true };
        return Promise.resolve();
      },
      completeSession: () => {
        completions++;
        return Promise.resolve();
      },
    },
    language: () => "en",
    report: (error) => {
      throw error;
    },
    notify: () => notices++,
    attended: () => attended,
    showSystemNotification: () => system++,
  });
  const snapshot: Snapshot = {
    address: { hostId: "host", sessionId: "chat", epoch: 1 },
    snapshotSeq: 1,
    info: { id: "chat", cwd: "fixture", title: "Chat", modified: 1 },
    transcript: { ...emptyTranscript(), running: true },
    effort: "off",
    effortLevels: [],
  };
  for (let i = 0; i < 100; i++) receive({ type: "snapshot", snapshot });
  expect(clears).toBe(1);
  desktop.sessions.chat.completion = { id: "late", outcome: "success" };
  receive({ type: "snapshot", snapshot });
  expect(clears).toBe(2);
  snapshot.transcript = { ...snapshot.transcript, running: false };
  receive({ type: "snapshot", snapshot });
  receive({ type: "snapshot", snapshot });
  expect(completions).toBe(1);
  expect(notices).toBe(1);
  expect(system).toBe(0);
  attended = false;
  snapshot.transcript = { ...snapshot.transcript, running: true };
  receive({ type: "snapshot", snapshot });
  snapshot.transcript = { ...snapshot.transcript, running: false };
  receive({ type: "snapshot", snapshot });
  expect(system).toBe(1);
  receive({ type: "closed", address: snapshot.address, reason: "close" });
  expect(receive.tracked()).toBe(0);
});

for (const language of ["ja", "en"] as const) {
  test(`Ask desktop notifications (${language})`, async () => {
    let attended = true,
      writes = 0,
      notices = 0,
      fail = false;
    const system: string[] = [];
    const receive = createCompletionNotifier({
      desktopState: {
        value: { sessions: {} },
        clearCompletion: async () => writes++,
        completeSession: async () => writes++,
      },
      language: () => language,
      report: (error) => {
        throw error;
      },
      notify: () => notices++,
      attended: () => attended,
      showSystemNotification: (body) => {
        if (fail) throw new Error("Unavailable");
        system.push(body);
      },
    });
    const broker = new UIRequestBroker(receive);
    broker.setAvailable(true);
    const ask: UIRequest & { kind: "ask" } = {
      hostId: "host",
      sessionId: "chat",
      epoch: 1,
      uiId: "attended",
      kind: "ask",
      title: "Where?",
      questions: [
        {
          question: "Where?",
          options: [],
          allowMultiple: false,
          allowFreeform: true,
        },
      ],
      allowComment: false,
    };
    const first = broker.request(ask);
    broker.resolve({ ...ask, kind: "cancel" });
    await first;
    expect(system).toEqual([]);

    attended = false;
    const waiting = { ...ask, uiId: "waiting" };
    const second = broker.request(waiting);
    const message =
      language === "ja"
        ? "回答待ち: Where?"
        : "Waiting for your answer: Where?";
    expect(system).toEqual([message]);
    expect(broker.pending()).toEqual([waiting]);
    receive({
      type: "notify",
      address: ask,
      level: "info",
      message: "Progress",
    });
    broker.resolve({
      ...waiting,
      kind: "ask",
      value: [{ kind: "freeform", text: "Here" }],
    });
    await second;
    expect(system).toEqual([message]);

    const confirm = {
      ...ask,
      uiId: "confirm",
      kind: "confirm" as const,
      message: "Allow?",
    };
    const confirmation = broker.request(confirm);
    broker.resolve({ ...confirm, kind: "cancel" });
    await confirmation;
    broker.setAvailable(false);
    await broker.request({ ...ask, uiId: "unavailable" });
    expect(system).toEqual([message]);

    broker.setAvailable(true);
    fail = true;
    const log = spyOn(console, "error").mockImplementation(() => {});
    try {
      const failed = { ...ask, uiId: "failed-notification" };
      const pending = broker.request(failed);
      expect(broker.pending()).toEqual([failed]);
      expect(log).toHaveBeenCalledTimes(1);
      const value = [{ kind: "freeform" as const, text: "Still answerable" }];
      broker.resolve({ ...failed, kind: "ask", value });
      expect(await pending).toMatchObject({ kind: "ask", value });
    } finally {
      log.mockRestore();
    }
    expect(writes).toBe(0);
    expect(notices).toBe(0);
    expect(receive.tracked()).toBe(0);
  });
}
