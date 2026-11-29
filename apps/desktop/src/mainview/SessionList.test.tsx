import { expect, mock, test } from "bun:test";
import { renderMarkup } from "../../scripts/ssr-markup";
import { ja } from "../shared/i18n";
import { useStore } from "./store";

// Keep the real list, menu and confirmation button; only the desktop bridge is absent in SSR.
mock.module("./rpc", () => ({
  rpc: {
    send: {},
    request: {},
  },
  openChat: async () => {},
  showPendingOpen: () => {},
  refreshSessions: async () => {},
  refresh: async () => {},
  openChatLink: async () => {},
  regenerate: async () => {},
}));
const { SessionList } = await import("./SessionList");
const { SidebarSessions } = await import("./SidebarSessions");
function render(opening = false, running = false, otherOpening = false) {
  const state = useStore.getInitialState();
  const previous = {
    ...state,
    active: state.active,
  };
  const session = {
    id: "test-session",
    cwd: "test-project",
    title: "Chat",
    modified: 1,
  };
  Object.assign(state, {
    settings: {
      ...state.settings,
      language: "ja",
    },
    bootstrap: {
      ...state.bootstrap,
      desktop: {
        sessions: {},
      },
    },
    sessions: {
      [session.cwd]: [session],
    },
    pendingUI: [],
    active: session.id,
    opening,
    snapshots: running
      ? {
          [session.id]: {
            info: session,
            ready: false,
            transcript: {
              running: true,
            },
          },
        }
      : {},
    pendingOpens: otherOpening
      ? {
          other: {
            cwd: "test-project",
            id: "other-chat",
          },
        }
      : {},
  });
  try {
    return renderMarkup(() => <SessionList cwd={session.cwd} />);
  } finally {
    Object.assign(state, previous);
  }
}
function deleteButton(html: string) {
  const tag = html.match(
    /<button\b[^>]*class="confirm-button session-menu-delete "[^>]*>/,
  )?.[0];
  expect(tag).toBeDefined();
  return tag ?? "";
}
test("session deletion uses the shared two-press button, not a delete dialog", () => {
  const html = render();
  expect(deleteButton(html)).not.toContain("disabled");
  expect(deleteButton(html)).toContain("aria-description=");
  expect(html).toContain(
    ja["This permanently deletes this chat’s local history."],
  );
  expect(html).toContain(
    'class="confirm-armed" aria-hidden="true">確定</span>',
  );
  expect(html).not.toContain("✓");
  // Rename and delete are both inline; no dialog blocks the sidebar.
  expect(html).not.toContain("<dialog");
});
test("deletion remains available while a session is running or opening", () => {
  expect(deleteButton(render(false, true))).not.toContain('disabled=""');
  expect(deleteButton(render(true, false))).not.toContain('disabled=""');
});
test("chat selection stays enabled during startup and another chat's startup does not lock actions", () => {
  const starting = render(true);
  expect(starting.match(/<button[^>]*class="thread"[^>]*>/)?.[0]).not.toContain(
    "disabled",
  );
  expect(deleteButton(render(false, false, true))).not.toContain("disabled");
});
test("collapsed lists mount no rows, while project headings expose a background wait", () => {
  const state = useStore.getInitialState();
  const previous = {
    ...state,
  };
  const session = {
    id: "waiting",
    cwd: "project",
    title: "Background",
    modified: 1,
  };
  Object.assign(state, {
    settings: {
      ...state.settings,
      language: "ja",
    },
    bootstrap: {
      ...state.bootstrap,
      projects: [session.cwd],
      generalCwd: "",
      desktop: {
        sessions: {},
      },
    },
    sessions: {
      [session.cwd]: [session],
    },
    snapshots: {},
    pendingUI: [
      {
        hostId: "waiting",
        sessionId: session.id,
        epoch: 1,
        uiId: "approval",
        kind: "confirm",
        title: "Continue?",
        message: "Continue?",
      },
    ],
  });
  try {
    expect(
      renderMarkup(() => <SessionList cwd={session.cwd} expanded={false} />),
    ).toBe("");
    const html = renderMarkup(() => <SidebarSessions />);
    expect(html).toContain(`aria-label="${ja["Waiting for your answer"]}: 1"`);
    expect(html).toContain('class="session-dot waiting"');
  } finally {
    Object.assign(state, previous);
  }
});
test("long lists include the selected chat within five unpinned slots without changing the row count", () => {
  const state = useStore.getInitialState();
  const previous = {
    ...state,
  };
  const sessions = Array.from(
    {
      length: 12,
    },
    (_, index) => ({
      id: `s${index}`,
      cwd: "many",
      title: `Chat ${index}`,
      modified: 100 - index,
    }),
  );
  Object.assign(state, {
    settings: {
      ...state.settings,
      language: "ja",
    },
    bootstrap: {
      ...state.bootstrap,
      desktop: {
        sessions: {
          s10: {
            pinned: true,
          },
        },
      },
    },
    sessions: {
      many: sessions,
    },
    snapshots: {},
    pendingUI: [],
    pendingOpens: {},
    page: "chat",
    active: "s8",
    opening: false,
  });
  try {
    const html = renderMarkup(() => <SessionList cwd="many" />);
    const titles = [...html.matchAll(/class="thread-title">([^<]+)</g)].map(
      (match) => match[1],
    );
    expect(titles).toEqual([
      "Chat 10",
      "Chat 0",
      "Chat 1",
      "Chat 2",
      "Chat 3",
      "Chat 8",
    ]);
    expect(html).toContain(`aria-label="${ja["Show older chats"]}"`);
    expect(html).toContain('aria-expanded="false"');
    for (const active of ["s0", "s4", "s8", "s11", "s10", undefined]) {
      state.active = active;
      const selected = renderMarkup(() => <SessionList cwd="many" />);
      const titles = [
        ...selected.matchAll(/class="thread-title">([^<]+)</g),
      ].map((match) => match[1]);
      expect(titles).toHaveLength(6);
      expect(titles).toContain("Chat 10");
      if (active) expect(titles).toContain(`Chat ${active.slice(1)}`);
      expect(selected).toContain('class="thread more-chats"');
    }
    state.pendingOpens = {
      starting: {
        cwd: "many",
      },
    };
    for (const active of ["s0", "s8", undefined]) {
      state.active = active;
      const html = renderMarkup(() => <SessionList cwd="many" />);
      expect([...html.matchAll(/class="thread-title">/g)]).toHaveLength(6);
    }
  } finally {
    Object.assign(state, previous);
  }
});
test("short lists have no more button", () => {
  expect(render()).not.toContain("more-chats");
});
