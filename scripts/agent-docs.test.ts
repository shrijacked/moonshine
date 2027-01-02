/* What coding agents and new contributors are told is true: AGENTS.md, CONTRIBUTING.md and the skills of .claude/skills/.
   A command or a file that is gone sends a newcomer the wrong way, and nobody sees it but them.
   Run: node --test scripts/agent-docs.test.ts */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, globSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");
const here = (file: string) => existsSync(path.join(ROOT, file));

/* Every session loads AGENTS.md whole, and a reader follows a long list less well than a short one. What only one job
   needs goes in a skill or a guide, which load when that job comes up. */
const MOST_BYTES = 12_000;

const SKILLS = readdirSync(path.join(ROOT, ".claude/skills"));
const DOCS = ["AGENTS.md", "CONTRIBUTING.md", ...SKILLS.map(name => `.claude/skills/${name}/SKILL.md`)];

/** What a document writes as code: the lines of its code blocks and its inline code. */
function codeOf(text: string) {
  const blocks = [...text.matchAll(/^ *```.*\n([\s\S]*?)^ *```/gm)].flatMap(m => m[1].split("\n"));
  const inline = [...text.replace(/^ *```.*\n[\s\S]*?^ *```/gm, "").matchAll(/`([^`\n]+)`/g)].map(m => m[1]);
  return [...blocks, ...inline].map(line => line.trim());
}

test("AGENTS.md stays short enough to load into every session, and CLAUDE.md is the same text", () => {
  const bytes = Buffer.byteLength(read("AGENTS.md"));
  assert.ok(bytes <= MOST_BYTES, `AGENTS.md has ${bytes} bytes of ${MOST_BYTES}: move what one job needs into a skill`);
  assert.equal(read("CLAUDE.md").trim(), "@AGENTS.md");
});

test("both folders agents look in hold the same skills", () => {
  assert.equal(
    realpathSync(path.join(ROOT, ".agents/skills")),
    realpathSync(path.join(ROOT, ".claude/skills")),
    ".agents/skills is a link to ../.claude/skills"
  );
});

test("a skill carries its folder's name, and its description says when to use it", () => {
  for (const name of SKILLS) {
    const head = /^---\n([\s\S]*?)\n---\n/.exec(read(`.claude/skills/${name}/SKILL.md`))?.[1] ?? "";
    const description = /^description: (.+)$/m.exec(head)?.[1] ?? "";
    assert.equal(/^name: (.+)$/m.exec(head)?.[1], name);
    assert.match(description, /Use when/, `${name}: an agent picks a skill by its description alone`);
    assert.doesNotMatch(description, /^(I|You|We)\b/, `${name}: the third person`);
    assert.ok(description.length < 1024, `${name}: a longer description is cut`);
    for (const [, glob] of head.matchAll(/^ {2}- (.+)$/gm)) {
      assert.match(glob, /^".+"$/, `${name}: quotes around ${glob}, since a bare * means something else in YAML`);
      assert.ok(
        globSync(glob.slice(1, -1), { cwd: ROOT, exclude: f => f.includes("node_modules") }).length,
        `${name}: no file matches ${glob}`
      );
    }
  }
});

test("every command, file and link the documents name is there", () => {
  const { scripts }: { scripts: Record<string, string> } = JSON.parse(read("package.json"));
  const own = ["install", "exec"]; // pnpm's own commands
  const top = readdirSync(ROOT);
  const gone: string[] = [];
  for (const doc of DOCS) {
    const text = read(doc);
    for (const code of codeOf(text)) {
      const pnpm = /\bpnpm (?:run )?([\w:-]+)/.exec(code)?.[1];
      if (pnpm && !own.includes(pnpm) && !Object.hasOwn(scripts, pnpm)) gone.push(`${doc}: pnpm ${pnpm}`);
      /* a whole path of this repository, in a command or alone; one with <a part to fill in> or a * is a pattern */
      for (const word of code.split(/\s+/))
        if (/^[\w.-]+(\/[\w.-]+)+\/?$/.test(word) && top.includes(word.split("/")[0]) && !here(word))
          gone.push(`${doc}: ${word}`);
      const script = /\bnode .*?([\w./-]+\.(?:ts|mjs|js))\b/.exec(code)?.[1];
      if (script && !here(script)) gone.push(`${doc}: node ${script}`);
    }
    for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g))
      if (!/^(https?:|#)/.test(link) && !here(path.join(path.dirname(doc), link.replace(/#.*$/, ""))))
        gone.push(`${doc}: link ${link}`);
  }
  assert.deepEqual([...new Set(gone)], []);
});

test("no document states a count the code owns (AGENTS.md rule 12)", () => {
  const COUNT =
    /\b(?:\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:\w+\s+)?(?:AI steps|connectors|kinds|routes|screens|tables|migrations|journeys|test files|skills)\b/gi;
  for (const doc of DOCS) assert.deepEqual(read(doc).match(COUNT) ?? [], [], `${doc}: name the command that counts`);
});

test("the format hook never stops an agent, whatever it is handed", () => {
  for (const input of ["", "not json", "{}", JSON.stringify({ tool_input: { file_path: "/elsewhere/x.ts" } })]) {
    const r = spawnSync(process.execPath, [path.join(ROOT, "scripts/format-edited.ts")], { input, encoding: "utf8" });
    assert.deepEqual([r.status, r.stdout], [0, ""], input);
  }
});
