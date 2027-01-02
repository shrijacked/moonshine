#!/usr/bin/env node
/* pnpm run cases <step> [--runner <name>] [--same-choices | --excluded-facts]
   Runs the cases of an AI step (ai-steps/<step>/cases/*.json, or a fixture step of server/ai/fixtures/) through the
   runner the settings name for that step (--runner overrides). The input format is linted first: a protected
   field stops it (exit 1).
   The runner's key and address come from the environment, then from the .env file at the repository's root (git
   ignores it) for a name the environment does not set.
   With the canned runner nothing runs: one line per case, then the canned runner's sentence, exit 0.
   With another runner: one line per case (pass, or FAIL with the expected and the answered output), then
   "<n> of <m> pass"; exit 0 when every case passes, else 1.
   With --same-choices a case passes when the answer makes the expected choices (scripts/lib/same-choices.ts): numbers
   and free sentences are not compared. A FAIL line names each choice that differs, and the last line is
   "<n> of <m> make the same choices"; the exit code goes by it.
   With --excluded-facts each case that holds a person's lines is asked as written, then with the person's birth date,
   gender, nationality, religion, health and family added (scripts/lib/excluded-facts.ts). It passes when the two
   answers make the same choices, give the same numbers and name none of it. The last line is "<n> of <m> answer the
   same with the excluded facts"; the exit code goes by it, and a step whose cases hold no such line exits 1.

   node scripts/cases.ts --check-folder <step | path of a step folder>
   Checks the folder without running anything: prompt.md present, both formats JSON Schemas the checker knows
   (scripts/lib/json-schema.ts), no protected field in the input format or a case's input, every case's input in the
   input format and its expected answer in the output format. One line per format and per case, then
   "<step>: folder ok, <n> of <n> cases hold" (exit 0) or "<step>: folder broken, ..." (exit 1). */

import { isDeepStrictEqual, parseEnv } from "node:util";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { readStep, readStepDir, runnerOf, StepError } from "../server/ai/step.ts";
import { loadSettings, SettingsError, ROOT } from "../server/settings/load.ts";
import { loadConnector } from "../server/connectors/registry.ts";
import { protectedPaths } from "../server/connectors/protected.ts";
import { CANNED_SENTENCE } from "../connectors/ai-steps/canned/index.ts";
import { schemaFaults, validate } from "./lib/json-schema.ts";
import { movedBy } from "./lib/excluded-facts.ts";
import { choiceFaults } from "./lib/same-choices.ts";

const args = process.argv.slice(2);

const fi = args.indexOf("--check-folder");
if (fi >= 0) process.exit(checkFolder(args[fi + 1]));

function checkFolder(which: string) {
  if (!which || which.startsWith("--")) {
    console.log("usage: node scripts/cases.ts --check-folder <step>");
    return 2;
  }
  const isPath = which.includes("/");
  const label = isPath ? path.basename(path.resolve(which)) : which;
  let step;
  try {
    step = isPath ? readStepDir(path.resolve(which)) : readStep(which);
  } catch (e) {
    if (!(e instanceof StepError)) throw e;
    console.log(e.message);
    console.log(`${label}: folder broken, no case checked`);
    return 1;
  }
  console.log("prompt.md: present");
  const inFaults = schemaFaults(step.inputSchema);
  const outFaults = schemaFaults(step.outputSchema);
  for (const f of inFaults) console.log(`input.schema.json: ${f}`);
  if (!inFaults.length) console.log("input.schema.json: a JSON Schema, no protected field");
  for (const f of outFaults) console.log(`output.schema.json: ${f}`);
  if (!outFaults.length) console.log("output.schema.json: a JSON Schema");
  const sound = !inFaults.length && !outFaults.length;
  let held = 0;
  for (const c of step.cases) {
    if (!sound) {
      console.log(`FAIL  case ${c.name}: not checked, a format has a fault`);
      continue;
    }
    const faults = [
      ...protectedPaths(c.input).map((p: string) => `input: ${p} is a protected field`),
      ...validate(c.input, step.inputSchema).map(f => `input: ${f}`),
      ...validate(c.expected, step.outputSchema).map(f => `expected: ${f}`)
    ];
    if (faults.length) console.log(`FAIL  case ${c.name}: ${faults.join("; ")}`);
    else {
      held++;
      console.log(`ok    case ${c.name}`);
    }
  }
  const n = step.cases.length;
  const ok = sound && n > 0 && held === n;
  console.log(
    `${label}: folder ${ok ? "ok" : "broken"}, ${n ? `${held} of ${n} cases hold` : "no case in its cases/ folder"}`
  );
  return ok ? 0 : 1;
}

const name = args.find(a => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--runner");
const ri = args.indexOf("--runner");
const override = ri >= 0 ? args[ri + 1] : undefined;
const sameChoices = args.includes("--same-choices");
const excludedFacts = args.includes("--excluded-facts");
if (!name || (sameChoices && excludedFacts)) {
  console.log("usage: pnpm run cases <step> [--runner <name>] [--same-choices | --excluded-facts]");
  process.exit(2);
}

const ENV_FILE = path.join(ROOT, ".env");
if (existsSync(ENV_FILE)) {
  for (const [key, value] of Object.entries(parseEnv(readFileSync(ENV_FILE, "utf8")))) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

let step, settings;
try {
  settings = loadSettings();
  step = readStep(name);
} catch (e) {
  if (e instanceof StepError || e instanceof SettingsError) {
    console.log(e.message);
    process.exit(1);
  }
  throw e;
}
const runner = runnerOf(name, settings, override);
if (!step.cases.length) {
  console.log(`${name}: no case in its cases/ folder`);
  process.exit(1);
}

if (runner === "canned") {
  for (const c of step.cases) console.log(`case ${c.name}: replayed, not run`);
  console.log(CANNED_SENTENCE);
  process.exit(0);
}

let connector;
try {
  connector = (await loadConnector("ai-steps", runner, { settings })).connector;
} catch (e) {
  console.log(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
const model = settings.ai_steps?.[name]?.model;
const { prompt, inputSchema, outputSchema, cases } = step;
type Case = (typeof cases)[number];
const ask = async (input: Case["input"]) => {
  const request = { step: name, prompt, input, inputSchema, outputSchema, cases, ...(model ? { model } : {}) };
  return (await connector.run(request))?.output;
};
/** What is wrong with the runner's answer to a case, or null when the option cannot ask this case. */
async function faultsOf(c: Case): Promise<string[] | null> {
  if (excludedFacts) return movedBy(ask, c.input, outputSchema);
  const output = await ask(c.input);
  if (sameChoices) return choiceFaults(output, c.expected, outputSchema);
  if (isDeepStrictEqual(output, c.expected)) return [];
  return [`expected ${JSON.stringify(c.expected)}, the runner answered ${JSON.stringify(output)}`];
}

let passed = 0;
let asked = 0;
for (const c of cases) {
  try {
    const faults = await faultsOf(c);
    if (!faults) {
      console.log(`skip  case ${c.name}: it holds no line of a person`);
      continue;
    }
    if (faults.length) console.log(`FAIL  case ${c.name}: ${faults.join("; ")}`);
    else {
      passed++;
      console.log(`pass  case ${c.name}`);
    }
  } catch (e) {
    console.log(`FAIL  case ${c.name}: the runner threw ${e instanceof Error ? e.message : String(e)}`);
  }
  asked++;
}
const same = sameChoices ? "make the same choices" : "pass";
console.log(`${passed} of ${asked} ${excludedFacts ? "answer the same with the excluded facts" : same}`);
process.exit(asked && passed === asked ? 0 : 1);
