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
/** A file this many seconds long is named at the end, for the numbers by which the files are dealt to the machines. */
const LONG = 5;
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
const started = new Map<string, number>();
const long: { [file: string]: number } = {};
let block = "";
for await (const written of createInterface({ input: child.stdout })) {
  // FORCE_COLOR puts colours between the words read here; a long file's task has its seconds in front of its name
  const line = stripVTControlCharacters(written).replace(/^((?:── )?\[[^#]+#)~[\d.]+ /, "$1");
  const begun = /^\[[^#]+#(.+?)\] \$ .*(?:executing|cache disabled)$/.exec(line)?.[1];
  if (begun) started.set(begun, performance.now());
  const ends = /^── \[[^#]+#(.+)\] ──$/.exec(line)?.[1];
  const seconds = Math.round((performance.now() - (started.get(ends ?? "") ?? performance.now())) / 1000);
  if (ends && seconds >= LONG) long[ends] = seconds;
  block = ends ?? block;
  if (line === "Failed tests:") failed.add(block);
  const passed = /^[.\s]*$/.test(line) || line.startsWith("── [") || /cache hit, replaying|\$ node -e 0 /.test(line);
  if (!passed) console.log(line.replace(/^\[[^#]+#(.+?)\] \$ [^○⊘]*/, "$1 "));
}
if (Object.keys(long).length)
  console.log(`seconds of the long files (scripts/test-seconds.json): ${JSON.stringify(long)}`);
for (const file of failed) console.log(`FAILED ${file}`);
const [code] = await ended;
process.exitCode = code ?? 1;
