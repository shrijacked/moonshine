/* scripts/run-tests.ts: what it prints and how it ends, in an invented project of one test.
   Run: node --test .github/tests/run-tests.test.ts */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const REPO = path.resolve(import.meta.dirname, "../..");
const CONFIG = `import { defineConfig } from "vite-plus";
export default defineConfig({
  run: { tasks: { "made.test.ts": { command: "node --test --test-reporter=dot made.test.ts", cache: { output: [] } } } }
});
`;

test("a test that passed is skipped the next time, one that fails is named at the end and runs again", t => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "ms-run-tests-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "scripts"));
  mkdirSync(path.join(root, "node_modules"));
  copyFileSync(path.join(REPO, "scripts/run-tests.ts"), path.join(root, "scripts/run-tests.ts"));
  symlinkSync(
    realpathSync(path.join(REPO, "node_modules/vite-plus")),
    path.join(root, "node_modules/vite-plus"),
    "dir"
  );
  writeFileSync(path.join(root, "package.json"), '{ "name": "invented", "private": true, "type": "module" }\n');
  writeFileSync(path.join(root, "vite.config.ts"), CONFIG);
  const write = (body: string) =>
    writeFileSync(
      path.join(root, "made.test.ts"),
      `import { test } from "node:test";\ntest("made", () => {${body}});\n`
    );
  /* without the variable by which node tells a test file it runs inside another: the made test would then not run */
  const { NODE_TEST_CONTEXT: _, ...env } = process.env;
  const run = () =>
    spawnSync(process.execPath, ["scripts/run-tests.ts", "made.test.ts"], {
      cwd: root,
      encoding: "utf8",
      env: { ...env, FORCE_COLOR: "1" }
    });

  write("");
  const first = run();
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.match(first.stdout, /^made\.test\.ts/m, "it ran");
  const again = run();
  assert.equal(again.status, 0);
  assert.doesNotMatch(again.stdout, /^made\.test\.ts/m, "it was skipped");
  write(' throw new Error("made to fail"); ');
  for (const time of ["first", "second"]) {
    const bad = run();
    assert.equal(bad.status, 1, time);
    assert.match(bad.stdout, /made to fail/);
    assert.match(bad.stdout, /^FAILED made\.test\.ts$/m);
  }
});
