import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  flush,
  getOwner,
  isDisposed,
  onCleanup,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import {
  addressKey,
  type ChatSnapshot,
  prependHistory,
  sameAddress,
} from "./chat-snapshot";
import { remoteHistory } from "./remote-workspace";
import { rpc } from "./rpc";
import { isStaleSessionRead, showError, useStore } from "./store";

const ROWS_PER_FRAME = 8;
function cursorKey(snapshot: ChatSnapshot) {
  const cursor = snapshot.transcript.history;
  return cursor?.before
    ? JSON.stringify([
        addressKey(snapshot.address),
        cursor.revision,
        cursor.before,
      ])
    : undefined;
}

/** Prefetch one page near the top; retain all loaded history and native scrolling. */
export function useHistoryPaging(
  snapshot: Accessor<ChatSnapshot>,
  thread: Accessor<HTMLElement | null | undefined>,
  preparePrepend: () => void,
) {
  const owner = getOwner();
  let disposed = false;
  onCleanup(() => {
    disposed = true;
  });
  const alive = () => !disposed && (!owner || !isDisposed(owner));
  const [edge, bindEdge] = createSignal<HTMLDivElement>();
  const root = createMemo(() => {
    edge();
    return thread();
  });
  type Failure = { key: string; message: string; retryAt: number };
  type Reveal = {
    owner: string;
    first: string;
    revision: string;
    hidden: number;
  };
  let failure: Failure | undefined,
    scrollingUntil = 0,
    batchSize = ROWS_PER_FRAME;
  const flights = new Map<string, Promise<void>>();
  const [error, setError] = createSignal<Failure>();
  const [pending, setPending] = createSignal<string>();
  const [reveal, setReveal] = createSignal<Reveal>();
  const hiddenRecords = createMemo(() => {
    const current = snapshot(),
      batch = reveal();
    return batch &&
      batch.owner === addressKey(current.address) &&
      batch.revision === current.transcript.history?.revision &&
      batch.first === current.transcript.records[0]?.id
      ? batch.hidden
      : 0;
  });
  const key = createMemo(() =>
    hiddenRecords() ? undefined : cursorKey(snapshot()),
  );
  createEffect(root, (element) => {
    if (!element) return;
    const scrolling = () => {
      scrollingUntil = performance.now() + 120;
    };
    const events = ["wheel", "touchmove", "keydown"] as const;
    for (const event of events)
      element.addEventListener(event, scrolling, { passive: true });
    return () => {
      for (const event of events) element.removeEventListener(event, scrolling);
      scrollingUntil = 0;
    };
  });
  createEffect(
    createMemo(
      () => ({ batch: reveal(), hidden: hiddenRecords(), root: root() }),
      { equals: shallow },
    ),
    (state) => {
      const batch = state.batch;
      if (!batch || !state.hidden || !state.root) return;
      let frame = 0,
        cancelled = false;
      const mountBatch = () => {
        if (cancelled || !alive()) return;
        const current = snapshot();
        if (
          addressKey(current.address) !== batch.owner ||
          current.transcript.history?.revision !== batch.revision ||
          current.transcript.records[0]?.id !== batch.first
        )
          return;
        const element = thread();
        if (
          performance.now() < scrollingUntil &&
          element &&
          element.scrollTop > element.clientHeight
        ) {
          frame = requestAnimationFrame(mountBatch);
          return;
        }
        const start = performance.now(),
          count = batchSize;
        preparePrepend();
        flush(() =>
          setReveal((current) =>
            current !== batch
              ? current
              : current.hidden > count
                ? { ...current, hidden: current.hidden - count }
                : undefined,
          ),
        );
        batchSize =
          performance.now() - start > 8
            ? Math.max(1, Math.floor(count / 2))
            : Math.min(ROWS_PER_FRAME, count + 1);
      };
      frame = requestAnimationFrame(mountBatch);
      return () => {
        cancelled = true;
        cancelAnimationFrame(frame);
      };
    },
  );

  function loadEarlier(): Promise<void> {
    if (!alive()) return Promise.resolve();
    const current = snapshot(),
      requestKey = key(),
      cursor = current.transcript.history;
    if (!requestKey || requestKey !== cursorKey(current) || !cursor?.before)
      return Promise.resolve();
    const saved = useStore.getState().snapshots[current.info.id];
    if (
      !saved ||
      !sameAddress(saved.address, current.address) ||
      cursorKey(saved) !== requestKey
    )
      return Promise.resolve();
    const existing = flights.get(requestKey);
    if (existing) return existing;
    const { before, revision } = cursor,
      address = current.address,
      sessionId = current.info.id;
    const isCurrent = () => alive() && cursorKey(snapshot()) === requestKey;
    failure = undefined;
    setError(undefined);
    setPending(requestKey);
    const flight = Promise.resolve().then(async () => {
      try {
        if (!isCurrent()) return;
        const page = await (remoteHistory(sessionId, { revision, before }) ??
          rpc.request.getSessionHistory({ ...address, revision, before }));
        if (!isCurrent()) return;
        const authoritative = useStore.getState().snapshots[sessionId];
        if (
          !authoritative ||
          !sameAddress(authoritative.address, address) ||
          cursorKey(authoritative) !== requestKey
        )
          return;
        if (!page.history || page.history.revision !== revision)
          throw new Error(
            "History revision did not match the requested cursor",
          );
        if (page.history.before === before)
          throw new Error("History cursor did not advance");
        const next = prependHistory(authoritative, page, before);
        if (next === authoritative) return;
        flush(() => {
          preparePrepend();
          if (page.records.length)
            setReveal({
              owner: addressKey(address),
              first: page.records[0].id,
              revision,
              hidden: page.records.length,
            });
          useStore.setState((state) => ({
            snapshots: { ...state.snapshots, [sessionId]: next },
          }));
        });
      } catch (cause) {
        if (!isCurrent() || isStaleSessionRead(cause)) return;
        const failed = {
          key: requestKey,
          message: String(cause),
          retryAt: performance.now() + 500,
        };
        failure = failed;
        setError(failed);
        showError(cause);
      } finally {
        if (flights.get(requestKey) === flight) flights.delete(requestKey);
        if (alive())
          setPending((active) => (active === requestKey ? undefined : active));
      }
    });
    flights.set(requestKey, flight);
    return flight;
  }
  createEffect(
    createMemo(() => [key(), root(), edge()] as const, { equals: shallow }),
    ([requestKey, element, sentinel]) => {
      if (!requestKey || !element || !sentinel) return;
      let disposed = false,
        nearTop = false,
        observedHeight: number | undefined,
        observer: IntersectionObserver | undefined;
      const request = () => {
        if (
          !disposed &&
          alive() &&
          cursorKey(snapshot()) === requestKey &&
          nearTop &&
          element.clientHeight > 0 &&
          failure?.key !== requestKey
        )
          void loadEarlier();
      };
      const observe = () => {
        if (disposed) return;
        const height = element.clientHeight;
        if (height === observedHeight) return;
        observedHeight = height;
        observer?.disconnect();
        observer = new IntersectionObserver(
          (entries) => {
            if (disposed) return;
            nearTop = entries.some((entry) => entry.isIntersecting);
            if (!nearTop && failure?.key === requestKey) {
              failure = undefined;
              setError(undefined);
            }
            request();
          },
          {
            root: element,
            rootMargin: `${Math.max(320, 3 * height)}px 0px 0px 0px`,
          },
        );
        observer.observe(sentinel);
      };
      observe();
      const resize = new ResizeObserver(observe);
      resize.observe(element);
      const retry = () => {
        if (failure?.key === requestKey) {
          failure = undefined;
          setError(undefined);
          request();
        }
      };
      const retryOnIntent = (event: Event) => {
        if (event instanceof WheelEvent && event.deltaY >= 0) return;
        if (
          event instanceof KeyboardEvent &&
          !["ArrowUp", "PageUp", "Home"].includes(event.key)
        )
          return;
        const failed = failure;
        if (
          nearTop &&
          failed?.key === requestKey &&
          performance.now() >= failed.retryAt
        )
          retry();
      };
      element.addEventListener("wheel", retryOnIntent, { passive: true });
      element.addEventListener("keydown", retryOnIntent);
      element.addEventListener("touchstart", retryOnIntent, { passive: true });
      window.addEventListener("focus", retry);
      window.addEventListener("online", retry);
      return () => {
        disposed = true;
        observer?.disconnect();
        resize.disconnect();
        element.removeEventListener("wheel", retryOnIntent);
        element.removeEventListener("keydown", retryOnIntent);
        element.removeEventListener("touchstart", retryOnIntent);
        window.removeEventListener("focus", retry);
        window.removeEventListener("online", retry);
      };
    },
  );
  return {
    edge: bindEdge,
    get hiddenRecords() {
      return hiddenRecords();
    },
    loadEarlier,
    get loadingHistory() {
      const current = key();
      return current !== undefined && pending() === current;
    },
    get historyError() {
      const current = key(),
        failed = error();
      return current !== undefined && failed?.key === current
        ? failed.message
        : undefined;
    },
  };
}
