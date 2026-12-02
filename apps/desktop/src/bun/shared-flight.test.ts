import { expect, test } from "bun:test";
import { withPackageLock } from "./package-queue";
import { sharedFlight } from "./shared-flight";

test("the last departing consumer cancels actual work, not another caller's wait", async () => {
  const finished = Promise.withResolvers<void>();
  let owner!: AbortSignal;
  const flight = sharedFlight(async (signal) => {
    owner = signal;
    await finished.promise;
    signal.throwIfAborted();
  });
  const first = new AbortController(),
    second = new AbortController();
  const all = Promise.allSettled([
    flight.join(first.signal),
    flight.join(second.signal),
  ]);
  first.abort();
  expect(owner.aborted).toBe(false);
  second.abort();
  expect(owner.aborted).toBe(true);
  finished.resolve();
  expect((await all).map((r) => r.status)).toEqual(["rejected", "rejected"]);
});

test("six cancelled opens queued behind a package operation are removed before it completes", async () => {
  const gate = Promise.withResolvers<void>();
  const holder = withPackageLock(() => gate.promise);
  const controller = new AbortController();
  let calls = 0;
  const queued = Promise.allSettled(
    Array.from({ length: 6 }, () =>
      withPackageLock(async () => {
        calls++;
      }, controller.signal),
    ),
  );
  controller.abort();
  try {
    expect((await queued).every((r) => r.status === "rejected")).toBe(true);
  } finally {
    gate.resolve();
    await holder;
  }
  await withPackageLock(async () => {
    calls++;
  });
  expect(calls).toBe(1);
});
