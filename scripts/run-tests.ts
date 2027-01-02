#!/usr/bin/env node
/* node scripts/run-tests.ts [<task>] [any option of vp run]: pnpm test, pnpm run test:all, and the public checks.
   Runs tests as tasks of Vite+ (scripts/lib/test-tasks.ts), so a file whose code did not change since it last passed is
   skipped. Vite+ prints the output of a skipped file again; here only the files that run have a line, a failure is
   printed whole, and the failed files are named once more at the end. */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { lstatSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { stripVTControlCharacters } from "node:util";

const ROOT = path.resolve(import.meta.dirname, "..");
const [task = "tests", ...options] = process.argv.slice(2);
// in a copy of the repository the packages are a link out of it (journeys/lib/repo-copy.ts), where Vite+ sees no change
const copy = lstatSync(path.join(ROOT, "node_modules")).isSymbolicLink() ? ["--no-cache"] : [];
const vp = path.join(ROOT, "node_modules/vite-plus/bin/vp");
const child = spawn(process.execPath, [vp, "run", "--no-bail", "--log=grouped", ...copy, ...options, task], {
  cwd: ROOT,
  stdio: ["inherit", "pipe", "inherit"]
});
const ended = once(child, "exit");

const failed = new Set<string>();
let block = "";
for await (const written of createInterface({ input: child.stdout })) {
  const line = stripVTControlCharacters(written); // FORCE_COLOR puts colours between the words read here
  block = /^── \[[^#]+#(.+)\] ──$/.exec(line)?.[1] ?? block;
  if (line === "Failed tests:") failed.add(block);
  const passed = /^[.\s]*$/.test(line) || line.startsWith("── [") || /cache hit, replaying|\$ node -e 0 /.test(line);
  if (!passed) console.log(line.replace(/^\[[^#]+#(.+?)\] \$ [^○⊘]*/, "$1 "));
}
for (const file of failed) console.log(`FAILED ${file}`);
const [code] = await ended;
process.exitCode = code ?? 1;
