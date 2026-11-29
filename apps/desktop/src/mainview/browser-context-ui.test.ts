import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  fixtureBrowser,
  removeFixtureDirectory,
} from "../../scripts/ui-browser";
import { fixtureEdge } from "../../scripts/ui-fixture";

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "file fixtures load real ES modules over scoped loopback HTTP without file-access exemptions",
  async () => {
    const directory = await mkdtemp(join(tmpdir(), "pig-module-origin-ui-"));
    const root = join(directory, "www");
    await mkdir(root);
    await Bun.write(join(directory, "secret.txt"), "outside fixture");
    await Bun.write(
      join(root, "chunk.js"),
      'export const value="native module loaded";',
    );
    await Bun.write(
      join(root, "fixture.js"),
      'import {value} from "./chunk.js";window.__module=value;',
    );
    const entry = join(root, "index.html");
    await Bun.write(
      entry,
      '<!doctype html><script type="module" src="fixture.js"></script>',
    );
    try {
      const browser = await fixtureBrowser(
        fixtureEdge,
        root,
        pathToFileURL(entry).href,
      );
      try {
        expect(await browser.evaluate("location.protocol")).toBe("http:");
        expect(await browser.evaluate("window.__module")).toBe(
          "native module loaded",
        );
        expect(
          await browser.evaluate(
            'fetch("/%5c..%5csecret.txt").then(response=>response.status)',
          ),
        ).toBe(404);
      } finally {
        await browser.close();
      }
    } finally {
      await removeFixtureDirectory(directory);
    }
  },
  30_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "native wheel input reaches the right side of a wide fixture and dates use its pinned timezone",
  async () => {
    const directory = await mkdtemp(join(tmpdir(), "pig-wide-input-ui-"));
    const entry = join(directory, "index.html");
    await Bun.write(
      entry,
      '<!doctype html><div id="scroll" style="position:absolute;left:800px;top:40px;width:200px;height:150px;overflow:auto"><div style="height:1000px">native scrolling</div></div>',
    );
    try {
      const browser = await fixtureBrowser(
        fixtureEdge,
        directory,
        pathToFileURL(entry).href,
        { width: 1100, height: 600 },
        "Asia/Tokyo",
      );
      try {
        expect(
          await browser.evaluate(
            "Intl.DateTimeFormat().resolvedOptions().timeZone",
          ),
        ).toBe("Asia/Tokyo");
        await browser.command("Input.dispatchMouseEvent", {
          type: "mouseWheel",
          x: 900,
          y: 100,
          deltaX: 0,
          deltaY: 120,
        });
        for (let attempt = 0; attempt < 40; attempt++) {
          if (
            await browser.evaluate(
              "document.getElementById('scroll').scrollTop > 0",
            )
          )
            break;
          await Bun.sleep(25);
        }
        expect(
          await browser.evaluate("document.getElementById('scroll').scrollTop"),
        ).toBe(120);
      } finally {
        await browser.close();
      }
    } finally {
      await removeFixtureDirectory(directory);
    }
  },
  30_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "UI fixtures use independent browser storage on the same origin",
  async () => {
    const directory = await mkdtemp(join(tmpdir(), "pig-context-ui-"));
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: () =>
        new Response("<title>fixture</title>", {
          headers: { "content-type": "text/html" },
        }),
    });
    try {
      const open = async () =>
        fixtureBrowser(
          fixtureEdge,
          await mkdtemp(join(directory, "case-")),
          server.url.href,
        );
      const first = await open();
      try {
        await first.evaluate(
          "localStorage.setItem('isolation', 'first'); document.cookie='isolation=first'",
        );
        expect(await first.evaluate("localStorage.getItem('isolation')")).toBe(
          "first",
        );
        expect(await first.evaluate("document.cookie")).toBe("isolation=first");
      } finally {
        await first.close();
      }

      const second = await open();
      try {
        expect(
          await second.evaluate("localStorage.getItem('isolation')"),
        ).toBeNull();
        expect(await second.evaluate("document.cookie")).toBe("");
      } finally {
        await second.close();
      }
    } finally {
      await server.stop(true);
      await removeFixtureDirectory(directory);
    }
  },
  30_000,
);
