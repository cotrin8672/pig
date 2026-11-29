/** @jsxImportSource @solidjs/web */
import { createEffect, createMemo, createSignal } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { ProviderUsageView } from "./ProviderUsageView";
import { rpc } from "./rpc";
import { useStore } from "./store";

/** Subscription lifecycle only; all scheduling and acquisition live in the Host. */
export function ProviderUsage() {
  const entries = useStore((s) => s.providerUsage);
  const display = useStore((s) => s.settings.usageDisplay);
  const initialized = useStore((s) => s.initialized);
  const host = useStore((s) => s.hostId);
  const [now, setNow] = createSignal(Date.now);
  const [refreshing, setRefreshing] = createSignal(false);
  createEffect(
    createMemo(() => [initialized(), host()], {
      equals: shallow,
    }),
    () => {
      const _current = initialized(),
        _current2 = host();
      if (!_current || !_current2) return;
      let live = true;
      const before = useStore.getState().providerUsage;
      void rpc.request
        .providerUsage()
        .then((providerUsage) => {
          if (live && useStore.getState().providerUsage === before)
            useStore.setState({
              providerUsage,
            });
        })
        .catch(() => {});
      const visibility = () =>
        rpc.send.usageActive({
          active: !document.hidden,
        });
      visibility();
      document.addEventListener("visibilitychange", visibility);
      return () => {
        live = false;
        document.removeEventListener("visibilitychange", visibility);
        rpc.send.usageActive({
          active: false,
        });
      };
    },
  );
  createEffect(
    createMemo(() => [entries().length], {
      equals: shallow,
    }),
    () => {
      const _current3 = entries();
      if (!_current3.length) return;
      const timer = setInterval(() => {
        if (!document.hidden) setNow(Date.now());
      }, 1000);
      return () => clearInterval(timer);
    },
  );
  const refresh = async () => {
    if (refreshing()) return;
    setRefreshing(true);
    try {
      await rpc.request.refreshProviderUsage();
    } catch {
      /* Usage is best-effort; the host publishes safe per-source errors. */
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <ProviderUsageView
      entries={entries()}
      display={display()}
      now={now()}
      refreshing={refreshing()}
      onRefresh={() => {
        void refresh();
      }}
    />
  );
}
