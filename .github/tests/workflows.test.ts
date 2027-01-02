/* Tests of the public checks workflow (.github/workflows/*.yml) and of its helper .github/scripts/list-checks.ts.
   They read files of this repository and run the helper on the fixture connectors; no outside service is called. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, globSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { AFTER_MERGE } from "../../journeys/run.ts";
import { CHECKS } from "../../scripts/check.ts";
import { PARTS, partsOfTests, testFiles } from "../../scripts/lib/test-tasks.ts";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const WF = path.join(REPO, ".github/workflows");
const files = existsSync(WF) ? readdirSync(WF).filter(f => /\.ya?ml$/.test(f)) : [];
const docs = files
  .map(f => ({ f, text: readFileSync(path.join(WF, f), "utf8") }))
  .map(d => ({ ...d, y: YAML.parse(d.text) }));
// the steps of a workflow, with those of the actions this repository holds (.github/actions/<name>/action.yml)
const localSteps = uses => YAML.parse(readFileSync(path.join(REPO, uses, "action.yml"), "utf8")).runs.steps;
const steps = y =>
  Object.values(y.jobs)
    .flatMap(j => j.steps || [])
    .flatMap(s => (s.uses?.startsWith("./") ? [s, ...localSteps(s.uses)] : [s]));
const helper = args =>
  spawnSync(process.execPath, [path.join(REPO, ".github/scripts/list-checks.ts"), ...args], {
    cwd: REPO,
    encoding: "utf8"
  });

test("there is a workflow, and no workflow names a repository secret", () => {
  assert.ok(files.length >= 1, "no file in .github/workflows");
  for (const d of docs) assert.doesNotMatch(d.text, /secrets\./, d.f);
});

test("a pull request from a copy runs the checks with read-only rights and no stored credential", () => {
  for (const { f, y } of docs) {
    const on = typeof y.on === "string" ? { [y.on]: null } : y.on;
    assert.ok("pull_request" in on, `${f}: runs on pull_request`);
    assert.ok(
      !("pull_request_target" in on) && !("workflow_run" in on),
      `${f}: never pull_request_target or workflow_run`
    );
    assert.deepEqual(y.permissions, { contents: "read" }, `${f}: permissions`);
    for (const s of steps(y)) {
      if (!s.uses) continue;
      assert.ok(
        s.uses === "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1" ||
          /^actions\/cache\/(restore|save)@55cc8345863c7cc4c66a329aec7e433d2d1c52a9$/.test(s.uses) ||
          s.uses === "./.github/actions/setup",
        `${f}: only official actions, pinned to a commit, and the setup of this repository (${s.uses})`
      );
      if (s.uses.startsWith("actions/checkout"))
        assert.equal(s.with?.["persist-credentials"], false, `${f}: checkout keeps no credential`);
    }
    for (const s of steps(y))
      if (s.run)
        assert.doesNotMatch(s.run, /github\.(event|head_ref)/, `${f}: a run line takes no text of the pull request`);
  }
});

test("the checks of J3.6 are each in a job's name: build, server tests, click tests, contracts, cases, marker scan, secret scanner", () => {
  const names = docs.flatMap(({ y }) => Object.values(y.jobs).map(j => String(j.name || "")));
  for (const want of [
    "build",
    "server tests",
    "click tests",
    "contract tests",
    "case tests",
    "private-marker scan",
    "secret scanner"
  ]) {
    assert.ok(
      names.some(n => n.includes(want)),
      `a job named ${want}; jobs: ${names.join(", ")}`
    );
  }
});

test("each job names the version of its machine and stops after a time", () => {
  for (const { f, y } of docs)
    for (const [id, job] of Object.entries(y.jobs)) {
      assert.match(job["runs-on"], /^ubuntu-\d+\.\d+$/, `${f}: ${id} runs on`);
      assert.ok(job["timeout-minutes"] <= 15, `${f}: ${id} timeout-minutes`);
    }
});

test('"all checks" waits for every other job and fails when one did not pass', () => {
  const { jobs } = docs.find(d => d.f === "checks.yml")?.y ?? {};
  const { "all-checks": gate, "long-journey": afterMerge, ...others } = jobs;
  assert.equal(afterMerge.if, "github.event_name == 'push'", "the one job a pull request does not wait for");
  assert.deepEqual([...gate.needs].sort(), Object.keys(others).sort());
  assert.equal(gate.if, "always()", "without it a failed job skips the gate, and a skipped check counts as passed");
  const [{ run }] = gate.steps;
  const says = RESULTS => spawnSync("bash", ["-c", run], { env: { ...process.env, RESULTS } }).status;
  assert.equal(says("success success"), 0);
  for (const bad of ["failure", "cancelled", "skipped"]) assert.equal(says(`success ${bad}`), 1, bad);
});

test("every command of the workflow exists: package scripts, node files, the gitleaks config", () => {
  const scripts = JSON.parse(readFileSync(path.join(REPO, "package.json"), "utf8")).scripts;
  const checks = {
    f: "scripts/check.ts",
    y: { jobs: { checks: { steps: Object.values(CHECKS).map(run => ({ run })) } } }
  };
  for (const { f, y } of [...docs, checks]) {
    for (const s of steps(y)) {
      if (!s.run) continue;
      for (const m of s.run.matchAll(/pnpm run ([\w:-]+)/g)) assert.ok(scripts[m[1]], `${f}: pnpm run ${m[1]}`);
      for (const m of s.run.matchAll(
        /(?:^|\s)node (?:--test )?((?:\.github\/|scripts\/|server\/|journeys\/)[\w./-]+\.(?:ts|m?js))/g
      ))
        assert.ok(existsSync(path.join(REPO, m[1])), `${f}: node ${m[1]}`);
      for (const m of s.run.matchAll(/^\.github\/[\w./-]+\.sh/g))
        assert.ok(statSync(path.join(REPO, m[0])).mode & 0o100, `${f}: ${m[0]} can be run`);
      if (/gitleaks /.test(s.run))
        assert.match(s.run, /--config \.gitleaks\.toml/, `${f}: gitleaks reads .gitleaks.toml`);
    }
  }
  assert.ok(existsSync(path.join(REPO, ".gitleaks.toml")));
});

test("list-checks contracts runs the kind's fixture and every connector folder of the kind, and counts them", () => {
  const kind = "sign-in";
  const folders = readdirSync(path.join(REPO, "connectors", kind), { withFileTypes: true })
    .filter(d => d.isDirectory() && !/^[_.]/.test(d.name))
    .map(d => d.name);
  const r = helper(["contracts", kind]);
  const lines = r.stdout.trim().split("\n");
  for (const n of ["fixture", ...folders]) assert.ok(lines.includes(`== ${kind} ${n}`), `ran ${n}`);
  const m = /^sign-in: (\d+) of (\d+) connectors pass$/.exec(lines.at(-1));
  assert.ok(m, lines.at(-1));
  assert.equal(Number(m[2]), folders.length + 1);
  assert.equal(r.status, m[1] === m[2] ? 0 : 1);
});

test("list-checks refuses an unknown kind", () => {
  const r = helper(["contracts", "no-such-kind"]);
  assert.equal(r.status, 2);
  assert.match(r.stdout + r.stderr, /unknown kind no-such-kind/);
});

test("the contract tests run for every kind, and the cases for every AI step", () => {
  const runs = docs.flatMap(({ y }) => steps(y).map(s => s.run));
  assert.ok(runs.includes("node scripts/check.ts"), "every check of scripts/check.ts");
  for (const want of ["contracts", "cases"]) assert.equal(CHECKS[want], `node .github/scripts/list-checks.ts ${want}`);
});

test("every test file runs in one part of the server tests, or in the build job", () => {
  const { jobs } = docs.find(d => d.f === "checks.yml")?.y ?? {};
  assert.deepEqual(
    jobs["server-tests"].strategy.matrix.part,
    Array.from({ length: PARTS }, (_, i) => i + 1)
  );
  assert.ok(
    jobs["server-tests"].steps.some(s => s.run === 'node scripts/run-tests.ts "tests-$PART"'),
    "the job runs its part"
  );
  const dealt = partsOfTests().flat().sort();
  assert.deepEqual(dealt, testFiles(), "the parts hold each file once");
  const all = globSync("**/*.test.{mjs,js,ts}", { cwd: REPO, exclude: f => f.includes("node_modules") });
  const reached = new Set([...dealt, ...globSync(".github/tests/*.test.ts", { cwd: REPO })]);
  assert.deepEqual(
    all.filter(f => !reached.has(f)),
    [],
    "test files that no check runs"
  );
});

test("a pull request takes the notes of the tests that passed, a merge never does", () => {
  const { jobs } = docs.find(d => d.f === "checks.yml")?.y ?? {};
  const restore = jobs["server-tests"].steps.filter(s => s.uses?.startsWith("actions/cache/restore"));
  assert.deepEqual(
    restore.map(s => s.if),
    ["github.event_name == 'pull_request'"]
  );
});

test("the click tests name every part once, and the long ones run after a merge", () => {
  const { jobs } = docs.find(d => d.f === "checks.yml")?.y ?? {};
  const parts = jobs.journeys.strategy.matrix.part;
  assert.deepEqual(
    parts,
    parts.map((_, i) => `${i + 1}/${parts.length}`)
  );
  assert.deepEqual(
    jobs["long-journey"].steps.flatMap(s => s.run ?? []),
    AFTER_MERGE.map(j => `pnpm run journeys ${j}`)
  );
});
