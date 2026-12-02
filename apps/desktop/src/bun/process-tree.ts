import { type ChildProcess, spawn } from "node:child_process";
import { join } from "node:path";

/** POSIX callers start a detached process group; Windows terminates descendants by PID. */
export function killOwnedTree(child: ChildProcess) {
  if (!child.pid) return;
  if (process.platform === "win32") {
    const kill = spawn(
      join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe"),
      ["/pid", String(child.pid), "/t", "/f"],
      { windowsHide: true, stdio: "ignore" },
    );
    kill.once("error", () => child.kill());
    kill.once("exit", (code) => {
      if (code && child.exitCode === null && child.signalCode === null)
        child.kill();
    });
  } else {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
  }
}
