import { expect, test } from "bun:test";
import { access, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AdapterRuntime } from "./adapter-runtime";
import type { AdapterBackend } from "./adapter-source";
import { IsolatedAdapters, isolatedConfig } from "./isolated-adapters";

test("stuck config evaluation and a stuck session adapter are terminated independently", async () => {
  const root = await mkdtemp(join(tmpdir(), "pig-config-isolation-")),
    file = join(root, "config.ts");
  const late = join(root, "did-not-stop");
  const runtimes: IsolatedAdapters[] = [];
  try {
    const loader = isolatedConfig(file, 500);
    const loop = `const end=Date.now()+1200;while(Date.now()<end){};writeFileSync(${JSON.stringify(late)},"late");`;
    await writeFile(
      file,
      `import {writeFileSync} from "node:fs";${loop} export default {apiVersion:1};`,
    );
    expect(await loader.reload()).toBe(false);
    expect(loader.error).toContain("timed out");
    await writeFile(
      file,
      `import {writeFileSync} from "node:fs";export default {apiVersion:1,keymaps:[{keys:"ctrl+k",when:"chat",adapter:"fixture",command:"run"}],sessionAdapters:[{id:"fixture",connect(ctx){if(ctx.session.id==="blocked"){${loop}}ctx.commands.register({id:"run",title:"Run",run(){ctx.pi.emit("ran",1)}});}}]};`,
    );
    expect(await loader.reload()).toBe(true);
    let ran = 0;
    const make = (id: string) => {
      const backend: AdapterBackend = {
        session: { id, cwd: root },
        entries: () => [],
        tools: () => [],
        commands: () => [],
        isStreaming: () => false,
        subscribe: () => () => {},
        onEvent: () => () => {},
        onBus: () => () => {},
        assertCurrent() {},
        async invoke() {},
        emit() {
          ran++;
        },
      };
      const runtime = new IsolatedAdapters(
        new AdapterRuntime({ apiVersion: 1 }, backend, () => {}),
        loader,
        backend,
        () => {},
        500,
      );
      runtimes.push(runtime);
      return runtime;
    };
    const good = make("healthy"),
      bad = make("blocked");
    await good.start();
    const stuck = bad.start();
    const run = () =>
      good.invoke({
        generation: good.snapshot().generation,
        adapterId: "fixture",
        commandId: "run",
      });
    await run();
    await stuck;
    expect(bad.snapshot().diagnostics[0].message).toContain("responding");
    await run();
    expect(ran).toBe(2);
    await Bun.sleep(1300);
    expect(
      await access(late).then(
        () => true,
        () => false,
      ),
    ).toBe(false);
    expect(await readdir(root)).toEqual(["config.ts"]);
  } finally {
    for (const runtime of runtimes) runtime.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
