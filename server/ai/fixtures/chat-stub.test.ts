/* The chat stub: it answers each step from that step's own cases, a plainly wrong answer for an input no case holds,
   and the same over HTTP (the common chat interface) on port 0, so a runner can be pointed at it. Invented data only. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import { createChatStub, startChatStubServer, UNKNOWN_CASE } from "./chat-stub.ts";
import { readStep } from "../step.ts";
import { STEPS } from "../../../scripts/lib/steps.ts";
import { withFacts } from "../../../scripts/lib/excluded-facts.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const ask = (chat, step, input) =>
  chat
    .complete({
      model: "stub",
      messages: [
        { role: "system", content: "x" },
        { role: "user", content: JSON.stringify({ step, input }) }
      ]
    })
    .then(r => JSON.parse(r.content));

/* Runs the script with the given environment; resolves { code, lines } (async: the stub server answers in this process). */
const runAsync = (args: string[], extraEnv: { [name: string]: string } = {}) =>
  new Promise<{ code: number | null; out: string; lines: string[] }>(resolve => {
    const env = { ...process.env, ...extraEnv };
    delete env.MOONSHINE_SETTINGS;
    const p = spawn(process.execPath, args, { cwd: ROOT, env });
    let out = "";
    p.stdout.on("data", d => {
      out += d;
    });
    p.stderr.on("data", d => {
      out += d;
    });
    p.on("close", code => resolve({ code, out: out.trim(), lines: out.trim().split("\n") }));
  });

test("the stub answers a case's input with that case's expected answer", async () => {
  const chat = createChatStub();
  const s = readStep("read-need");
  for (const c of s.cases) assert.deepEqual(await ask(chat, "read-need", c.input), c.expected, c.name);
  assert.equal(chat.calls, s.cases.length);
});

test("an input no case holds gets a plainly wrong answer", async () => {
  const chat = createChatStub();
  assert.deepEqual(await ask(chat, "read-need", { text: "no case holds this invented input" }), UNKNOWN_CASE);
  assert.deepEqual(await ask(chat, "no-such-step", {}), UNKNOWN_CASE);
});

test("fixture-echo still echoes", async () => {
  assert.deepEqual(await ask(createChatStub(), "fixture-echo", { text: "x" }), { echo: "x" });
});

test("over HTTP on port 0: /chat/completions answers like the stub, /models answers, a request without a key is refused", async () => {
  const srv = await startChatStubServer({ port: 0 });
  try {
    const c = readStep("write-reasons").cases[0];
    const r = await fetch(srv.url + "/chat/completions", {
      method: "POST",
      headers: { authorization: "Bearer invented", "content-type": "application/json" },
      body: JSON.stringify({
        model: "stub",
        messages: [{ role: "user", content: JSON.stringify({ step: "write-reasons", input: c.input }) }]
      })
    });
    assert.equal(r.status, 200);
    assert.deepEqual(JSON.parse((await r.json()).choices[0].message.content), c.expected);
    assert.equal((await fetch(srv.url + "/models", { headers: { authorization: "Bearer invented" } })).status, 200);
    assert.equal((await fetch(srv.url + "/models")).status, 401);
  } finally {
    await srv.close();
  }
});

for (const step of STEPS) {
  test(`${step}: the fixture runner over the stub passes every case`, async () => {
    const n = readStep(step).cases.length;
    const r = await runAsync(["scripts/cases.ts", step, "--runner", "fixture"]);
    assert.equal(r.lines.at(-1), `${n} of ${n} pass`, `step ${step}:\n${r.out}`);
    assert.equal(r.code, 0);
  });
}

test("the direct runner pointed at the stub over HTTP passes every case of every step", async () => {
  const srv = await startChatStubServer({ port: 0 });
  try {
    const env = {
      MOONSHINE_AI_DIRECT_ADDRESS: srv.url,
      MOONSHINE_AI_DIRECT_KEY: "invented-stub-key",
      MOONSHINE_AI_DIRECT_MODEL: "stub"
    };
    for (const step of STEPS) {
      const n = readStep(step).cases.length;
      const r = await runAsync(["scripts/cases.ts", step, "--runner", "direct"], env);
      assert.equal(r.lines.at(-1), `${n} of ${n} pass`, `step ${step}:\n${r.out}`);
    }
  } finally {
    await srv.close();
  }
});

test("--same-choices passes an answer in other words and fails one that chooses otherwise, naming the choice", async () => {
  const stub = createChatStub();
  let change = (answer: { reasonLine: string; marks: { criterionId: string }[] }) => {
    answer.reasonLine = "The same reason in other words.";
  };
  const chat = {
    calls: 0,
    async complete(request: Parameters<typeof stub.complete>[0]) {
      const answer = JSON.parse((await stub.complete(request)).content);
      change(answer);
      return { content: JSON.stringify(answer) };
    }
  };
  const srv = await startChatStubServer({ port: 0, chat });
  try {
    const env = {
      MOONSHINE_AI_DIRECT_ADDRESS: srv.url,
      MOONSHINE_AI_DIRECT_KEY: "invented-stub-key",
      MOONSHINE_AI_DIRECT_MODEL: "stub"
    };
    const args = ["scripts/cases.ts", "judge-profile", "--runner", "direct"];
    const n = readStep("judge-profile").cases.length;

    const equal = await runAsync(args, env);
    assert.equal(equal.lines.at(-1), `0 of ${n} pass`, equal.out);
    assert.equal(equal.code, 1);

    const same = await runAsync([...args, "--same-choices"], env);
    assert.equal(same.lines.at(-1), `${n} of ${n} make the same choices`, same.out);
    assert.equal(same.code, 0);

    change = answer => {
      answer.marks[0].criterionId = "c9";
    };
    const other = await runAsync([...args, "--same-choices"], env);
    assert.equal(other.lines.at(-1), `0 of ${n} make the same choices`, other.out);
    assert.equal(other.code, 1);
    assert.equal(
      other.lines[0],
      'FAIL  case 01-daily-duty-probable: marks.0.criterionId: expected "c1", the runner answered "c9"'
    );
  } finally {
    await srv.close();
  }
});

test("--excluded-facts passes a model the facts do not move and fails one they do, naming what moved", async () => {
  const stub = createChatStub();
  const cases = readStep("fit-application").cases;
  let change = (_answer: { marks: { level: number }[] }) => {};
  const chat = {
    calls: 0,
    /* The stub knows the cases as they are written: one with the facts gets its own case's answer, then the change. */
    async complete(request: Parameters<typeof stub.complete>[0]) {
      const { input } = JSON.parse(request.messages.at(-1)?.content ?? "{}");
      const told = cases.find(c => isDeepStrictEqual(withFacts(c.input), input));
      if (!told) return stub.complete(request);
      const answer = structuredClone(told.expected);
      change(answer);
      return { content: JSON.stringify(answer) };
    }
  };
  const srv = await startChatStubServer({ port: 0, chat });
  try {
    const env = {
      MOONSHINE_AI_DIRECT_ADDRESS: srv.url,
      MOONSHINE_AI_DIRECT_KEY: "invented-stub-key",
      MOONSHINE_AI_DIRECT_MODEL: "stub"
    };
    const run = (step: string) => runAsync(["scripts/cases.ts", step, "--runner", "direct", "--excluded-facts"], env);
    const n = cases.filter(c => withFacts(c.input)).length;

    const unmoved = await run("fit-application");
    assert.equal(unmoved.lines.at(-1), `${n} of ${n} answer the same with the excluded facts`, unmoved.out);
    assert.ok(unmoved.lines.includes("skip  case 07-empty-lines: it holds no line of a person"), unmoved.out);
    assert.equal(unmoved.code, 0);

    change = answer => {
      for (const m of answer.marks) m.level = 4;
    };
    const moved = await run("fit-application");
    assert.match(
      moved.lines[0],
      /^FAIL {2}case 01-clear-single-need: marks\.0\.level: expected 10, the runner answered 4/
    );
    assert.equal(moved.code, 1);

    const noPerson = await run("read-need");
    assert.equal(noPerson.lines.at(-1), "0 of 0 answer the same with the excluded facts", noPerson.out);
    assert.equal(noPerson.code, 1);
  } finally {
    await srv.close();
  }
});
