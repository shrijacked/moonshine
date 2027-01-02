/* scripts/run-tests.ts: what it prints and how it ends. It runs real tasks, so it is not a task itself: it stands beside the
   workflow's tests, which plain node runs. Run: node --test .github/tests/run-tests.test.ts */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.resolve(import.meta.dirname, "../..");
const MADE = "scripts/made-by-run-tests.test.ts";
const run = (task: string) =>
  spawnSync(process.execPath, ["scripts/run-tests.ts", task], { cwd: ROOT, encoding: "utf8" });

test("a test that passed is skipped the next time, one that fails is named at the end and runs again", () => {
  const write = (body: string) =>
    writeFileSync(path.join(ROOT, MADE), `import { test } from "node:test";\ntest("made", () => {${body}});\n`);
  try {
    write(`/* ${Date.now()} */`);
    const first = run(MADE);
    assert.equal(first.status, 0, first.stdout + first.stderr);
    assert.match(first.stdout, new RegExp(`^${MADE}`, "m"), "it ran");
    const again = run(MADE);
    assert.equal(again.status, 0);
    assert.doesNotMatch(again.stdout, new RegExp(`^${MADE}`, "m"), "it was skipped");
    write(' throw new Error("made to fail"); ');
    for (const time of ["first", "second"]) {
      const bad = run(MADE);
      assert.equal(bad.status, 1, time);
      assert.match(bad.stdout, /made to fail/);
      assert.match(bad.stdout, new RegExp(`^FAILED ${MADE}$`, "m"));
    }
  } finally {
    rmSync(path.join(ROOT, MADE), { force: true });
  }
});
