import { expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ownedProcess } from "./owned-process";

test("six non-cooperative owned tasks exit before cancellation settles", async () => {
  const root = await mkdtemp(join(tmpdir(), "pig-process-cancel-"));
  const script = join(root, "task.mjs");
  const control = new AbortController();
  let tasks: Promise<PromiseSettledResult<unknown>[]> | undefined;
  try {
    await writeFile(
      script,
      `import {writeFileSync} from "node:fs";
      if(process.argv[2]){writeFileSync(process.argv[2],String(process.pid));for(;;){}}
      process.send({value:"ok"});process.disconnect();`,
    );
    const entry = pathToFileURL(script);
    tasks = Promise.allSettled(
      Array.from({ length: 6 }, (_, i) =>
        ownedProcess(
          entry,
          [join(root, String(i))],
          8000,
          "test deadline",
          control.signal,
        ),
      ),
    );
    const until = Date.now() + 5000;
    while ((await readdir(root)).length !== 7) {
      if (Date.now() > until) throw Error("Children did not start");
      await Bun.sleep(10);
    }
    control.abort();
    expect(
      (await tasks).every(
        (r) =>
          r.status === "rejected" && r.reason.message === "Operation cancelled",
      ),
    ).toBe(true);
    for (let i = 0; i < 6; i++) {
      const pid = Number(await readFile(join(root, String(i)), "utf8"));
      expect(() => process.kill(pid, 0)).toThrow();
    }
    expect(await ownedProcess(entry, [], 5000, "test deadline")).toBe("ok");
  } finally {
    control.abort();
    await tasks;
    await rm(root, { recursive: true, force: true });
  }
}, 15_000);
