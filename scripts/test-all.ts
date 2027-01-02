#!/usr/bin/env node
/* pnpm run test:all [--part <n>/<of>] [any option of node --test]
   Runs every test file of the repository on the Postgres DATABASE_URL names. With --part, only that share of the
   files: the public checks run the parts on several machines at the same time (.github/workflows/checks.yml).
   scripts/test-seconds.json holds the seconds of the slow files, so the parts end together. A number that is out of
   date makes one part longer than another; it never leaves a file out. */
import { spawn } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dealParts, partArg, readSeconds } from "./lib/parts.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOLDERS = ["server", "connectors", "src", "brand", "sample", "scripts", "public", "journeys", "ai-steps"];
/** A file nobody timed: mostly the start of its process. */
const USUAL_SECONDS = 1.2;

/** Every test file of test:all, sorted. */
export const testFiles = () => globSync(`{${FOLDERS.join(",")}}/**/*.test.ts`, { cwd: ROOT }).sort();

/** The test files of one part. The files that read the big shared database (crm-copy/read/tests/_world.ts) stay in
    one part: filling it takes longer than most of the tests that read it. */
export function filesOfPart(n: number, of: number) {
  const seconds = readSeconds(path.join(ROOT, "scripts/test-seconds.json"));
  const world: { name: string; seconds: number }[] = [];
  const groups = [world];
  for (const name of testFiles()) {
    const file = { name, seconds: seconds[name] ?? USUAL_SECONDS };
    if (/\/_world\.ts"/.test(readFileSync(path.join(ROOT, name), "utf8"))) world.push(file);
    else groups.push([file]);
  }
  return dealParts(groups, of)[n - 1];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const part = partArg(args);
  const options = args.filter((a, i) => a !== "--part" && args[i - 1] !== "--part");
  const files = part ? filesOfPart(part.n, part.of) : testFiles();
  const child = spawn(process.execPath, ["--test", ...options, ...files], { cwd: ROOT, stdio: "inherit" });
  child.on("exit", code => {
    process.exitCode = code ?? 1;
  });
}
