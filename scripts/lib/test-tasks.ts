/* The tests as tasks of Vite+ (vite.config.ts, `run`): one task per test file, named like the file. Vite+ notes every file
   a task opens, lists or looks for, its child processes included, and skips the task until one of them changes. So a run
   holds exactly the tests a change can break, and nobody lists which those are.
   The tests that need no database are `pnpm test`; all of them are `pnpm run test:all`; the public checks run all of them
   in parts, on several machines at the same time (.github/workflows/checks.yml). */
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { dealParts, readSeconds } from "./parts.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const FOLDERS = ["server", "connectors", "src", "brand", "sample", "scripts", "public", "journeys", "ai-steps"];
/** On how many machines the public checks run the server tests. */
export const PARTS = 5;
/** A file nobody timed: mostly the start of its process. */
const USUAL_SECONDS = 1.2;
const SECONDS = readSeconds(path.join(ROOT, "scripts/test-seconds.json"));
const WORLD = "server/app/crm-copy/read/tests";
/** What a group of files is called in the output and in scripts/test-seconds.json: its file, or its folder. */
const labelOf = (files: string[]) => (files.length > 1 ? WORLD : files[0]);
const secondsOf = (files: string[]) => SECONDS[labelOf(files)] ?? files.length * USUAL_SECONDS;

/** The tests of `pnpm test`: they need no database. */
const WITHOUT_DATABASE = [
  "brand/**/*.test.ts",
  "sample/**/*.test.ts",
  "scripts/*.test.ts",
  "server/connectors/**/*.test.ts",
  "server/ai/**/*.test.ts",
  "server/settings/**/*.test.ts",
  "public/**/*.test.ts",
  "server/app/crm-copy/read/tests/connector-ids.test.ts",
  "server/app/schedule/sequences.test.ts",
  "server/app/schedule/tests/messaging-events.test.ts",
  "server/app/usecases/connections/tests/sign-in-link.test.ts",
  "server/app/routes/v3/state-owner.test.ts",
  "connectors/_lib/nexus-client/tests/adapter.test.ts",
  "connectors/people-search/prism/prism.test.ts",
  "connectors/people-search/prism/criteria.test.ts",
  "connectors/messaging/prism/prism.test.ts",
  "connectors/messaging/prism/prism-inbox.test.ts",
  "connectors/people-search/prism/contact.test.ts",
  "server/app/usecases/inbox/tests/reply-message.test.ts",
  "server/app/schedule/tests/opt-outs.test.ts",
  "server/app/found/contact.test.ts",
  "connectors/email/**/*.test.ts",
  "journeys/seed-drives/tests-md.test.ts"
];

const find = (...globs: string[]) => globSync(globs, { cwd: ROOT }).sort();

/** Every test file, sorted. */
export const testFiles = () => find(`{${FOLDERS.join(",")}}/**/*.test.ts`);

/** The test files, each a group of its own, save those that read the big shared database (crm-copy/read/tests/_world.ts):
    filling it takes longer than most of the tests that read it, so they run as one task. */
function testGroups(): string[][] {
  const world = new Array<string>();
  const alone = new Array<string[]>();
  for (const file of testFiles())
    if (/\/_world\.ts"/.test(readFileSync(path.join(ROOT, file), "utf8"))) world.push(file);
    else alone.push([file]);
  return [world, ...alone].filter(files => files.length);
}

/** The test files of each part. scripts/test-seconds.json holds the seconds of the long files, as a run on GitHub prints them,
    so the parts end together. A number that is out of date makes one part longer than another; it never leaves a file out. */
export const partsOfTests = () =>
  dealParts(
    testGroups().map(files => files.map(name => ({ name, seconds: secondsOf(files) / files.length }))),
    PARTS
  );

/** The name of a task. Vite+ starts tasks from the last name to the first, so a long one has its seconds in front
    ("~057 <file>") and starts before the short ones: none is left running alone at the end. */
const nameOf = (files: string[]) =>
  (labelOf(files) in SECONDS ? `~${String(secondsOf(files)).padStart(3, "0")} ` : "") + labelOf(files);

/** The tasks. A test sees DATABASE_URL and the usual variables of the system, no other: one that another variable can
    change would be skipped when it should run. */
export function testTasks() {
  const cache = { env: ["DATABASE_URL"], untrackedEnv: ["NODE_COMPILE_CACHE"], output: [] };
  const groups = testGroups();
  const taskOf = new Map(groups.flatMap(files => files.map(file => [file, nameOf(files)])));
  const all = (files: string[]) => ({
    command: "node -e 0",
    dependsOn: [...new Set(files.map(file => taskOf.get(file) ?? file))],
    cache: false
  });
  return {
    screens: { command: "vp build --logLevel error" },
    ...Object.fromEntries(
      groups.map(files => [
        nameOf(files),
        { command: `node --test --test-reporter=dot ${files.join(" ")}`, dependsOn: ["screens"], cache }
      ])
    ),
    tests: all(testFiles()),
    "tests-without-database": all(find(...WITHOUT_DATABASE)),
    ...Object.fromEntries(partsOfTests().map((files, i) => [`tests-${i + 1}`, all(files)]))
  };
}
