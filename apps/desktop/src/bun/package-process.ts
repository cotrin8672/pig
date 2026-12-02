import { ownedProcess } from "./owned-process";

export function packageProcess<T>(
  task: string,
  source?: string,
  timeout = 300_000,
) {
  const entry = new URL(
    import.meta.url.endsWith(".ts") ? "./package-task.ts" : "./package-task.js",
    import.meta.url,
  );
  return ownedProcess<T>(
    entry,
    [task, ...(source ? [source] : [])],
    timeout,
    "Package process timed out; check installed packages before retrying.",
  );
}
