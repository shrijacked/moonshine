/* The route timeout stops the runner call. Invented data only. No model is called.
   Run: node --test server/app/routes/v3/ai-ask-step-abort.test.ts */

import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { askStep, useStepRunner } from "./_ai-map.ts";
import { createDirectRunner } from "../../../../connectors/ai-steps/direct/index.ts";
import { httpChat } from "../../../../connectors/ai-steps/direct/lib/chat-http.ts";
import { startChatStandIn } from "../../../../connectors/ai-steps/direct/tests/chat-stand-in.ts";
import createNexus from "../../../../connectors/ai-steps/nexus/index.ts";
import { readStep } from "../../../ai/step.ts";
import canned from "../../../../connectors/ai-steps/canned/index.ts";
import { createFixtureRunner } from "../../../connectors/fixtures/ai-steps/index.mjs";

const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms));
const KEY = "invented-key-4821";
const echo = readStep("fixture-echo");
const firstCase = echo.cases[0] ?? { name: "invented", input: { text: "invented" }, expected: { echo: "invented" } };
const echoReq = (more: { signal?: AbortSignal } = {}) => ({
  step: "fixture-echo",
  prompt: echo.prompt,
  input: firstCase.input,
  inputSchema: echo.inputSchema,
  outputSchema: echo.outputSchema,
  cases: echo.cases,
  ...more
});

test("askStep timeout aborts the runner and the runner does not finish", async () => {
  let finished = false;
  let aborted = false;
  useStepRunner(async (_step, _input, signal) => {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        finished = true;
        resolve();
      }, 400);
      const stop = () => {
        aborted = true;
        clearTimeout(timer);
        reject(Object.assign(new Error("the AI step was stopped"), { code: "unavailable" }));
      };
      if (signal?.aborted) {
        stop();
        return;
      }
      signal?.addEventListener("abort", stop, { once: true });
    });
    return { output: { invented: true }, sample: false };
  });
  try {
    await assert.rejects(
      () => askStep("read-need", { needText: "invented", today: "2026-12-31" }, 50),
      (err: unknown) => err instanceof Error && "timedOut" in err && err.timedOut === true
    );
    await wait(500);
    assert.equal(aborted, true, "the runner was not aborted");
    assert.equal(finished, false, "the runner finished after the timeout");
  } finally {
    useStepRunner(null);
  }
});

test("a retry starts after the first runner has stopped", async () => {
  let inFlight = 0;
  let firstStopped = false;
  useStepRunner(async (_step, _input, signal) => {
    inFlight++;
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, 400);
        const stop = () => {
          firstStopped = true;
          clearTimeout(timer);
          reject(Object.assign(new Error("the AI step was stopped"), { code: "unavailable" }));
        };
        if (signal?.aborted) {
          stop();
          return;
        }
        signal?.addEventListener("abort", stop, { once: true });
      });
      return { output: { invented: true }, sample: false };
    } finally {
      inFlight--;
    }
  });
  try {
    await assert.rejects(() => askStep("read-need", { needText: "invented", today: "2026-12-31" }, 50));
    assert.equal(firstStopped, true);
    assert.equal(inFlight, 0, "the first runner was still in flight");
    const second = askStep("read-need", { needText: "invented", today: "2026-12-31" }, 800);
    const got = await second;
    assert.deepEqual(got.output, { invented: true });
  } finally {
    useStepRunner(null);
  }
});

test("Direct stand-in stops when the signal aborts", async () => {
  const stand = await startChatStandIn({ port: 0 });
  try {
    stand.answerWith(async () => {
      await wait(400);
      return { status: 200, body: { choices: [{ message: { content: '{"echo":"invented"}' } }] } };
    });
    const chat = httpChat({ address: stand.url, key: KEY, timeoutMs: 5000 });
    const runner = createDirectRunner({ chat, model: "invented-model" });
    const controller = new AbortController();
    const started = Date.now();
    const pending = runner.run(echoReq({ signal: controller.signal }));
    await wait(50);
    controller.abort();
    await assert.rejects(pending, (err: unknown) => err instanceof Error && /stopped/.test(err.message));
    assert.ok(Date.now() - started < 350, "the Direct call waited for the delayed stand-in");
    await wait(450);
    assert.ok(stand.aborted.length >= 1, "the stand-in did not see the request close");
  } finally {
    await stand.close();
  }
});

test("Nexus stub stops when the signal aborts", async () => {
  let closed = false;
  const server = http.createServer((req, res) => {
    req.on("close", () => {
      if (!res.writableEnded) closed = true;
    });
    setTimeout(() => {
      if (closed || res.writableEnded) return;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ success: true, data: { output: { echo: "invented" } } }));
    }, 400);
  });
  await new Promise<void>(ok => server.listen(0, "127.0.0.1", () => ok()));
  const address = server.address();
  const port = address && typeof address === "object" ? address.port : 0;
  try {
    const runner = createNexus({
      settings: {},
      env: {
        NEXUS_BASE_URL: `http://127.0.0.1:${port}`,
        NEXUS_API_KEY: KEY,
        NEXUS_TASK_FIXTURE_ECHO: "task-echo"
      }
    });
    const controller = new AbortController();
    const started = Date.now();
    const pending = runner.run(echoReq({ signal: controller.signal }));
    await wait(50);
    controller.abort();
    await assert.rejects(pending, (err: unknown) => err instanceof Error && /stopped/.test(err.message));
    assert.ok(Date.now() - started < 350, "the Nexus call waited for the delayed stub");
    await wait(450);
    assert.equal(closed, true, "the Nexus stub did not see the request close");
  } finally {
    server.closeAllConnections();
    await new Promise(ok => server.close(() => ok(undefined)));
  }
});

test("canned and the fixture runner refuse a signal that is already aborted", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () => canned.run(echoReq({ signal: controller.signal })),
    (err: unknown) => err instanceof Error && /stopped/.test(err.message)
  );
  await assert.rejects(
    () => createFixtureRunner().run(echoReq({ signal: controller.signal })),
    (err: unknown) => err instanceof Error && /stopped/.test(err.message)
  );
});
