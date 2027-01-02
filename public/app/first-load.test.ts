/* What a page makes the browser fetch before it shows anything: the scripts and styles its built index.html names, packed
   as the server sends them. A screen's own code loads when the screen opens (AGENTS.md, rule 18), so these numbers only
   grow by accident. Reads dist/, which `pnpm run build` makes.
   Run: pnpm run build && node --test public/app/first-load.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const DIST = path.resolve(import.meta.dirname, "../../dist");
/** The most each page may fetch, in kB. Lower a number when you make a page lighter; raise one only with the reason in the pull request. */
const MOST = { ui: 360, welcome: 10 };

for (const [page, most] of Object.entries(MOST))
  test(`the first load of ${page} stays under ${most} kB`, () => {
    const index = path.join(DIST, "app", page, "index.html");
    assert.ok(existsSync(index), "no built page: run `pnpm run build` first");
    const named = readFileSync(index, "utf8").matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g);
    const files = [...new Set([...named].map(m => m[1]))];
    assert.ok(files.length, "the page names its scripts");
    const sizes = files.map(f => ({ f, kb: gzipSync(readFileSync(path.join(DIST, f))).length / 1000 }));
    const total = sizes.reduce((sum, s) => sum + s.kb, 0);
    const heaviest = sizes.sort((a, b) => b.kb - a.kb).slice(0, 3);
    assert.ok(
      total <= most,
      `${Math.round(total)} kB. The heaviest: ${heaviest.map(s => `${s.f} ${Math.round(s.kb)} kB`).join(", ")}. Load what only a click opens with import(), at the click.`
    );
  });
