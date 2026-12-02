import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { killOwnedTree } from "./process-tree";

/** A caller may abandon its response, but the operation only settles after process exit. */
export function ownedProcess<T>(
  entry: URL,
  args: string[],
  timeout: number,
  timeoutMessage: string,
  signal?: AbortSignal,
): Promise<T> {
  signal?.throwIfAborted();
  const child = spawn(
    process.execPath,
    ["--no-env-file", fileURLToPath(entry), ...args],
    {
      stdio: ["ignore", "ignore", "inherit", "ipc"],
      detached: process.platform !== "win32",
      windowsHide: true,
    },
  );
  return new Promise((resolve, reject) => {
    let result: { value?: T; error?: string } | undefined;
    let failure: Error | undefined;
    const stop = (reason: Error) => {
      if (failure) return;
      failure = reason;
      killOwnedTree(child);
    };
    const cancel = () => stop(Error("Operation cancelled"));
    const timer = setTimeout(() => stop(Error(timeoutMessage)), timeout);
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) cancel();
    child.on("message", (message) => {
      result = message as typeof result;
    });
    child.on("error", (error) => {
      failure ??= error;
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      if (failure || code !== 0 || !result || result.error !== undefined)
        reject(
          failure ?? Error(result?.error ?? `Child process exited (${code})`),
        );
      else resolve(result.value as T);
    });
  });
}
