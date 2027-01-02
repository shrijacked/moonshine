#!/usr/bin/env node
/* The checks that run once per connector or AI step, read from the tree at run time (a new connector or AI step is
   checked with no edit of the workflow).

     node .github/scripts/list-checks.ts contracts [kind]  runs the contract tests (scripts/test-connector.ts) of the
                                                            kind's fixture and of every folder connectors/<kind>/<name>/,
                                                            then prints "<kind>: <n> of <m> connectors pass"; with no
                                                            kind, every kind
     node .github/scripts/list-checks.ts cases              checks the folder of every AI step, then runs its cases on
                                                            the canned runner (scripts/cases.ts)
   Exit 0 all pass, 1 a check failed, 2 wrong use. Every check runs, also after one that failed. A folder whose name
   starts with _ or . is shared code, not a connector. */

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KINDS } from "../../server/connectors/kinds.ts";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const folders = (dir: string) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter(d => d.isDirectory() && !/^[_.]/.test(d.name))
        .map(d => d.name)
        .sort()
    : [];

/** Runs one script of the repository and prints what it said. */
function passes(title: string, script: string, args: string[]) {
  console.log(`== ${title}`);
  const r = spawnSync(process.execPath, [path.join(REPO, script), ...args], { cwd: REPO, encoding: "utf8" });
  process.stdout.write(r.stdout + r.stderr);
  return r.status === 0;
}

const [what, only] = process.argv.slice(2);
const summary: { line: string; ok: boolean }[] = [];
if (what === "contracts") {
  if (only !== undefined && !KINDS.includes(only)) {
    console.log(`unknown kind ${only}; kinds: ${KINDS.join(", ")}`);
    process.exit(2);
  }
  for (const kind of only === undefined ? KINDS : [only]) {
    const names = ["fixture", ...folders(path.join(REPO, "connectors", kind))];
    const passed = names.filter(name => passes(`${kind} ${name}`, "scripts/test-connector.ts", [kind, name])).length;
    summary.push({ line: `${kind}: ${passed} of ${names.length} connectors pass`, ok: passed === names.length });
  }
} else if (what === "cases") {
  for (const step of folders(path.join(REPO, "ai-steps"))) {
    const folder = passes(`${step}: its folder`, "scripts/cases.ts", ["--check-folder", step]);
    const cases = passes(`${step}: its cases`, "scripts/cases.ts", [step]);
    summary.push({ line: `${step}: ${folder && cases ? "pass" : "FAIL"}`, ok: folder && cases });
  }
} else {
  console.log("usage: node .github/scripts/list-checks.ts contracts [kind] | cases");
  process.exit(2);
}
// the verdicts together at the end, so a failure is seen without scrolling
console.log(summary.map(s => s.line).join("\n"));
process.exit(summary.length && summary.every(s => s.ok) ? 0 : 1);
