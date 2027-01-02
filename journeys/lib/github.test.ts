/* The stand-in's reading of a workflow file, and its run of one (journeys/lib/github.ts).
   Run: node --test journeys/lib/github.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { filled, githubCopy, standInCommand, workflowJobs } from "./github.ts";

const WORKFLOW = `name: invented checks
on:
  pull_request:
env:
  WHO: workflow
  DATABASE_URL: postgres://invented
jobs:
  list:
    name: the list
    outputs:
      kinds: \${{ steps.list.outputs.kinds }}
    steps:
      - id: list
        run: echo 'kinds=["crm","email"]' >> "$GITHUB_OUTPUT"
  kinds:
    name: kind (\${{ matrix.kind }})
    needs: list
    strategy:
      matrix:
        kind: \${{ fromJSON(needs.list.outputs.kinds) }}
    steps:
      - env:
          KIND: \${{ matrix.kind }}
        run: test "$KIND" = crm || test "$KIND" = email
  parts:
    name: part (\${{ matrix.part }})
    services:
      postgres:
        ports: ["54329:5432"]
    strategy:
      fail-fast: false
      matrix:
        part: ["1/2", "2/2"]
    steps:
      - uses: ./.github/actions/setup
        with:
          browser: true
      - env:
          PART: \${{ matrix.part }}
        run: |
          corepack enable
          pnpm install --frozen-lockfile && test "$WHO" = workflow
          for n in 1 2; do
            test "$PART" = "$n/2" && exit 0
          done
          exit 1
  database:
    name: no database
    steps:
      - run: test -z "$DATABASE_URL"
  broken:
    name: broken
    steps:
      - run: echo "invented fault"; exit 3
  after:
    name: after broken
    needs: broken
    steps:
      - run: echo "never printed"
  all:
    name: all checks
    needs: [kinds, parts, broken]
    if: always()
    steps:
      - env:
          RESULTS: \${{ join(needs.*.result, ' ') }}
        run: echo "$RESULTS"; [[ ! "$RESULTS" =~ failure ]]
`;

test("a workflow's jobs: a matrix written in the file or read from a job, one need or several, always()", () => {
  const jobs = new Map(workflowJobs(WORKFLOW).map(j => [j.id, j]));
  assert.deepEqual(jobs.get("parts")?.matrix, { key: "part", values: ["1/2", "2/2"] });
  assert.deepEqual(jobs.get("kinds")?.matrix, { key: "kind", values: { job: "list", output: "kinds" } });
  assert.deepEqual(jobs.get("kinds")?.needs, ["list"]);
  assert.deepEqual(jobs.get("all")?.needs, ["kinds", "parts", "broken"]);
  assert.equal(jobs.get("all")?.always, true);
  assert.equal(jobs.get("after")?.always, false);
  assert.equal(jobs.get("parts")?.runs.length, 1, "a uses step is no command");
  assert.deepEqual(workflowJobs(WORKFLOW.replace("pull_request:", "schedule:")), [], "no pull request starts it");
  assert.throws(() =>
    workflowJobs(WORKFLOW.replace("fail-fast: false", "").replace("part: [", "os: [a]\n        part: ["))
  );
});

test("only the commands that leave this machine are replaced: what stands beside them still runs", () => {
  const ran = (block: string) => {
    const r = standInCommand(block);
    return "command" in r ? r.command : r.local;
  };
  assert.equal(ran("corepack enable"), ":");
  assert.equal(ran("corepack enable\npnpm install --frozen-lockfile\nnode check.ts"), ":\n:\nnode check.ts");
  assert.equal(ran("pnpm install \\\n  --frozen-lockfile && node check.ts"), ":&& node check.ts");
  assert.equal(ran('pnpm run journeys --passing --part "$PART"'), "node --test journeys/lib/*.test.ts");
  assert.equal(ran("pnpm run pretest"), "pnpm run pretest");
  assert.equal(ran('"$RUNNER_TEMP/gitleaks" git --config .gitleaks.toml .'), "secret-scan");
});

test("an expression the stand-in does not know is refused, never run as an empty word", () => {
  assert.equal(filled(`\${{ matrix.part }} \${{ needs.a.result }}`, { part: "1/2" }, { a: "success" }), "1/2 success");
  assert.equal(filled(`\${{ contains(needs.*.result, 'failure') }}`, {}, { a: "success", b: "failure" }), "true");
  assert.throws(() => filled(`\${{ github.sha }}`, {}, {}), /does not know the expression/);
});

test("a pull request runs its checks: each in its order, a failed one named, and the last job told of it", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ms-github-test-"));
  const repo = path.join(dir, "repo");
  const git = (...args: string[]) => {
    const who = ["-c", "user.name=Invented Tester", "-c", "user.email=tester@example.com"];
    const r = spawnSync("git", [...who, "-C", repo, ...args], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  };
  mkdirSync(path.join(repo, ".github", "workflows"), { recursive: true });
  writeFileSync(path.join(repo, ".github", "workflows", "checks.yml"), WORKFLOW);
  git("init", "-q");
  git("add", "-A");
  git("commit", "-q", "-m", "invented");
  const hub = await githubCopy({ dir: path.join(dir, "hub"), repo });
  try {
    git("push", "-q", hub.remoteUrl, "HEAD:refs/heads/change");
    const form = new URLSearchParams({ branch: "change", title: "Invented change" });
    await fetch(`${hub.url}/pull`, { method: "POST", body: form });
    const states = () => Object.fromEntries(hub.pullRequest("change").checks.map(c => [c.name, c.state]));
    const going = () => Object.values(states()).some(s => s === "queued" || s === "running");
    for (let i = 0; i < 200 && (i === 0 || going()); i += 1) await new Promise(r => setTimeout(r, 50));
    assert.deepEqual(states(), {
      "the list": "passed",
      "part (1/2)": "passed",
      "part (2/2)": "passed",
      "no database": "passed",
      broken: "failed",
      "after broken": "failed",
      "all checks": "failed",
      "kind (crm)": "passed",
      "kind (email)": "passed"
    });
    const page = await (await fetch(`${hub.url}/pull/1/checks`)).text();
    assert.match(page, /invented fault/);
    assert.match(page, /success success failure/);
    assert.doesNotMatch(page, /never printed/);
  } finally {
    await hub.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});
