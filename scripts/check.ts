#!/usr/bin/env node
/* pnpm run check [<name>...]: every check of the repository that is not a server test or a click test, all at the same
   time. One line for each that passed; what a failed one said stands at the end, with the command that runs it alone.
   With names it runs only those: `pnpm run check lint types`. The public checks run this same command.
   Exit 0 all passed, 1 one failed, 2 an unknown name. */
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
/** The slow ones first, so that none of them starts last and runs alone. */
export const CHECKS: { [name: string]: string } = {
  types: "node scripts/check-types.ts",
  contracts: "node .github/scripts/list-checks.ts contracts",
  rules: "node scripts/check-code-rules.ts",
  cases: "node .github/scripts/list-checks.ts cases",
  lint: "node scripts/check-lint.ts",
  policies: "node scripts/check-policies.ts",
  dead: "pnpm run lint:dead",
  shipped: "pnpm run lint:shipped",
  // the public patterns, and the invented test patterns for the firm classes
  markers: "MS_FIRM_PATTERNS=scan/fixtures/test-firm-patterns.json node scripts/scan-markers.ts --classes all --list",
  workflow: "node --test .github/tests/*.test.ts",
  layout: "pnpm exec vp fmt --check",
  copies: "pnpm run lint:copies",
  connectors: "node server/server.ts --check",
  probes: "pnpm run pretest",
  settings: "node server/settings/check.ts"
};

/** What a failed check printed, without its lines about what passed. */
const said = (out: string) =>
  out
    .split("\n")
    .filter(line => !/^pass\b/i.test(line))
    .join("\n")
    .trim();

/** Runs one command; answers what it printed, and whether it passed. */
const run = (command: string) =>
  new Promise<{ ok: boolean; out: string }>(resolve => {
    const child = spawn("bash", ["-c", command], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    for (const from of [child.stdout, child.stderr]) from.on("data", text => (out += text));
    child.once("close", code => resolve({ ok: code === 0, out }));
  });

async function main(names: string[]) {
  const unknown = names.filter(name => !(name in CHECKS));
  if (unknown.length) {
    console.log(`no check named ${unknown.join(", ")}; there are: ${Object.keys(CHECKS).join(", ")}`);
    return 2;
  }
  const waiting = Object.keys(CHECKS).filter(name => !names.length || names.includes(name));
  const failed: string[] = [];
  const lane = async () => {
    for (let name = waiting.shift(); name; name = waiting.shift()) {
      const began = Date.now();
      const { ok, out } = await run(CHECKS[name]);
      console.log(`${ok ? "pass" : "FAIL"} ${name} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
      if (!ok) failed.push(`\n== ${name}: ${CHECKS[name]}\n${said(out)}`);
    }
  };
  await Promise.all(Array.from({ length: os.availableParallelism() }, lane));
  if (failed.length) console.log(failed.join("\n"));
  return failed.length ? 1 : 0;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
