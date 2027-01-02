#!/usr/bin/env node
/* node scripts/check-lint.ts [--update]
   The lint of every file: Vite+'s linter for the code (scripts/lib/code-style.ts) and Biome for the stylesheets, which
   the first does not read (biome.json). The findings each file held when a rule came in are listed per rule in
   scripts/lint-baseline.json; a count may only shrink and a file not listed must hold none (scripts/lib/ratchet.ts). */
import { spawnSync } from "node:child_process";
import path from "node:path";
import type { Counts } from "./lib/ratchet.ts";
import { ratchet } from "./lib/ratchet.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const counts: Counts = {};

/** The report a linter writes as JSON. Without one, or with a part left out, the lint has checked nothing. */
function reportOf(name: string, file: string, args: string[]) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "node_modules", file), ...args], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 1 << 28
  });
  try {
    const report = JSON.parse(r.stdout);
    if (!report.summary?.diagnosticsNotPrinted) return report;
  } catch {
    // said below
  }
  console.log(r.stdout.slice(0, 5000), r.stderr);
  console.log(`FAIL lint: ${name} gave no whole report (see its output above)`);
  process.exit(1);
}

function add(rule: string, file: string) {
  counts[rule] ??= {};
  counts[rule][file] = (counts[rule][file] ?? 0) + 1;
}

const lint = ["lint", "--report-unused-disable-directives", "--format=json"];
for (const d of reportOf("Vite+", "vite-plus/bin/vp", lint).diagnostics) add(d.code ?? d.message, d.filename);

const biome = ["lint", "--reporter=json", "--max-diagnostics=none", "."];
for (const d of reportOf("Biome", "@biomejs/biome/bin/biome", biome).diagnostics) {
  const file = typeof d.location?.path === "string" ? d.location.path : d.location?.path?.file;
  if (file && d.severity !== "info" && d.severity !== "information") add(d.category ?? "lint", file);
}

process.exit(
  ratchet({
    counts,
    file: path.join(ROOT, "scripts/lint-baseline.json"),
    command: "node scripts/check-lint.ts",
    update: process.argv.includes("--update")
  })
);
