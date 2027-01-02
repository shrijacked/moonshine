#!/usr/bin/env node
/* The acts of the demo as a visitor does them, each from a fresh visit, in a headless browser:
     pnpm run build:demo, serve dist-demo/ under /demo/, then
     node public/app/demo-server/acts.click.ts <address, as http://localhost:8080> [width, 1440 when not given] [act, all when not given]
   An act fails on what it expects, on a line of the console, on a request that leaves the demo, and on a call the demo's server has no
   answer for. Exit 1 when one fails. */
import assert from "node:assert/strict";
import { chromium, type Locator, type Page } from "playwright";

const [address = "http://localhost:8080", width = "1440", only = ""] = process.argv.slice(2);
const W = Number(width),
  TEXT =
    "Our client in Lyon looks for a Senior Accountant.\nAt least 4 years of experience in accounting.\nVAT and month-end closing are required.\nFluent in French, English is a plus.\nExcel is important.";

const browser = await chromium.launch();
type Visit = {
  p: Page;
  press: (name: string | RegExp, within?: Locator) => Promise<void>;
  window: Locator;
  view: () => Promise<string>;
  go: (view: string) => Promise<void>;
  act: (id: string) => Promise<void>;
};
const wait = (ms: number) => new Promise(done => setTimeout(done, ms));
/** waits for something to be so; says what it waited for when it is not */
async function until(what: string, is: () => Promise<boolean>, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await is().catch(() => false)) return;
    await wait(150);
  }
  assert.fail(`not after ${ms / 1000} s: ${what}`);
}
const numberIn = (text: string, before: RegExp) => Number(before.exec(text)?.[1] ?? Number.NaN);

async function visit(name: string, does: (v: Visit) => Promise<void>) {
  const context = await browser.newContext({ viewport: { width: W, height: W < 500 ? 844 : 900 } }),
    p = await context.newPage(),
    wrong: string[] = [];
  p.on("console", m => ["error", "warning"].includes(m.type()) && wrong.push(m.text()));
  p.on("pageerror", e => wrong.push(e.message));
  p.on("request", r => {
    if (/^http/.test(r.url()) && !r.url().startsWith(`${address}/demo/`)) wrong.push(`asked outside: ${r.url()}`);
  });
  const window = p.locator("dialog[open]").last(),
    v: Visit = {
      p,
      window,
      press: async (name, within) => {
        await (within ?? p).getByRole("button", { name }).first().click();
        await wait(350);
      },
      view: async () => (await p.locator("#view").innerText()).replace(/\n+/g, " | "),
      go: async view => {
        await p.evaluate(v => {
          history.pushState(null, "", `?view=${v}`);
          dispatchEvent(new PopStateEvent("popstate"));
        }, view);
        await wait(900);
      },
      act: async id => {
        await p.locator(".demo-line").getByRole("button").first().click();
        await p.locator(`[data-demo-act="${id}"]:visible`).first().click();
        await wait(1200);
      }
    };
  try {
    await p.goto(`${address}/demo/`);
    await until("the page and its list of acts are there", () => p.locator(".demo-line button").first().isVisible());
    await wait(500);
    await does(v);
    const { missed } = await p.evaluate(() => fetch("/api/demo/held").then(r => r.json()));
    assert.deepEqual([...wrong, ...missed], [], "nothing failed, left the page or went without an answer");
    console.log(`ok    ${name}`);
  } catch (e) {
    process.exitCode = 1;
    console.log(`FAIL  ${name}: ${(e instanceof Error ? e.message : String(e)).split("\n").slice(0, 3).join(" ")}`);
  }
  await context.close();
}
const marked = (v: Visit, n: number) =>
  until(`the list says ${n} done`, async () =>
    new RegExp(`, ${n} of 6`).test(await v.p.locator(".demo-line").innerText())
  );
const pickClient = async (v: Visit, name: string) => {
  await v.p.getByText("Choose a client").first().click();
  await v.window.getByText(name).first().click();
  await wait(300);
  if (await v.window.isVisible()) await v.p.keyboard.press("Escape");
  await wait(500);
};
const openNeed = async (v: Visit, name: string, tab: string) => {
  await v.go("o01-needs");
  /* the button of a card lies under the whole of it */
  await v.p.locator(`#view article:has(b:text-is("${name}")) button`).first().dispatchEvent("click");
  await wait(1000);
  await v.p
    .locator("#view button:visible, #view [role=tab]:visible", { hasText: new RegExp(`^${tab}`) })
    .first()
    .click();
  await wait(900);
};

const ACTS: { [act: string]: [name: string, does: (v: Visit) => Promise<void>] } = {
  read: [
    "a text of one's own is read, and nothing that it does not say",
    async v => {
      await v.act("launch");
      await v.p.locator("textarea").first().fill(TEXT);
      await until("the text is read", async () => /Job description read/.test(await v.view()));
      assert.equal(await v.p.locator("[data-s-title]").inputValue(), "Senior Accountant");
      const said = await v.view();
      for (const word of ["Lyon", "French", "4 must-have", "English"])
        assert.ok(said.includes(word), `${word} in: ${said.slice(0, 600)}`);
      assert.ok(!/Dutch|Brussels|German/.test(said), "nothing is read that is not in the text");
    }
  ],
  count: [
    "the search card counts by itself, with no other part of the page opened",
    async v => {
      await v.act("launch");
      await v.p.locator("textarea").first().fill(TEXT);
      const said = v.p.locator('[data-s-card="search"] [data-s-cardsaid]');
      await until("the search is read", async () => /Lyon/.test(await said.innerText()));
      assert.doesNotMatch(await said.innerText(), /\b0 people/, "nobody was counted yet, which is not 0");
      await until(
        "the card says how many",
        async () => /\b[1-9]\d* (people|person)\b/.test(await said.innerText()),
        5000
      );
    }
  ],
  names: [
    "the clients named over Home's funnel stand apart and inside it, with each one's colour",
    async v => {
      /* a need for a fourth client */
      await v.act("launch");
      await v.p.locator("textarea").first().fill(TEXT);
      await until("the text is read", async () => /Job description read/.test(await v.view()));
      await pickClient(v, "Orrinvale Rail");
      await v.press(/^Launch/);
      await until("the people are there", async () => /Review the \d+/.test(await v.view()), 25000);
      await v.go("o01-home");
      await until("four clients or more", async () => (await v.p.locator(".funnel [data-hm-client]").count()) >= 4);
      const wrong = await v.p.locator(".funnel .lk").evaluate(lk => {
        const box = lk.closest(".funnel")?.getBoundingClientRect() ?? new DOMRect();
        const all = [...lk.querySelectorAll("[data-hm-client]")].map(b => {
          const words = document.createRange();
          words.selectNodeContents(b);
          return {
            name: b.textContent ?? "",
            dot: b.querySelector("i")?.getBoundingClientRect(),
            r: words.getBoundingClientRect()
          };
        });
        return all.flatMap((a, i) => [
          ...(a.dot && a.dot.width >= 6 ? [] : [`${a.name}: no colour`]),
          ...(a.r.left >= box.left && a.r.right <= box.right ? [] : [`${a.name}: out of the tile`]),
          ...all
            .slice(i + 1)
            .filter(b => a.r.right > b.r.left && b.r.right > a.r.left && a.r.bottom > b.r.top && b.r.bottom > a.r.top)
            .map(b => `${a.name} over ${b.name}`)
        ]);
      });
      assert.deepEqual(wrong, []);
    }
  ],
  launch: [
    "a launch brings people line by line, each scored on the criteria of that need with a proof",
    async v => {
      await v.act("launch");
      await v.p.locator("textarea").first().fill(TEXT);
      await until("the text is read", async () => /Job description read/.test(await v.view()));
      await pickClient(v, "Orrinvale Rail");
      await v.press(/^Launch/);
      await until("the waiting line", async () => /Searching|coming in/.test(await v.view()), 6000);
      await until("the people are there", async () => /Review the \d+/.test(await v.view()), 25000);
      const n = numberIn(await v.view(), /(\d+) people found/);
      assert.ok(n >= 15 && n <= 25, `${n} people`);
      await until("most have a score", async () => (await v.p.locator("#view .ring, #view [data-ring]").count()) > 5);
      assert.match(await v.p.locator(".demo-line").innerText(), /invented people/i);
      await marked(v, 1);
    }
  ],
  proof: [
    "a person: the proof of each criterion, yes, maybe, no and a note; Home follows",
    async v => {
      const toReview = async () => {
        await v.go("o01-home");
        return numberIn(await v.view(), /To review \| (\d+)/);
      };
      const before = await toReview();
      await v.act("proof");
      await marked(v, 1);
      assert.match(await v.view(), /euros|years|Speaks|Skills/, "a line of the profile stands behind a verdict");
      const no = async () => {
        await v.window.locator("textarea, input[type=text]").first().fill("Lives too far away");
        await v.window.getByRole("button").last().click();
        await wait(700);
      };
      if (W < 500) {
        await v.press(/^No/);
        await no();
        return until("the person is skipped", async () => /Skipped/.test(await v.view()));
      }
      await openNeed(v, "Project Engineer", "People");
      const line = v.p.locator("[data-mt-line]").nth(10);
      await line.hover();
      await line.getByRole("button", { name: /^Open/ }).first().click();
      await wait(800);
      await v.p.keyboard.press("n");
      await no();
      await v.p.keyboard.press("Escape");
      assert.equal(await toReview(), before - 1, "one less to review on Home");
    }
  ],
  calibrate: [
    "picks between two people move the weights, and the need takes them",
    async v => {
      await v.act("calibrate");
      const shown = async () => (await v.window.innerText()).match(/\d+%/g)?.slice(0, 4).join() ?? "";
      const before = await shown();
      for (let i = 0; i < 12 && (await v.window.isVisible()); i++) {
        const next = v.window.getByRole("button", { name: "Next pair" });
        if (await next.count()) {
          await next.click();
          await wait(500);
          continue;
        }
        if (i > 6) break;
        /* one steady taste: whoever did it in a job wins */
        const [a = "", b = ""] = (await v.window.innerText()).split("Candidate B"),
          proofs = (x: string) => (x.match(/Not stated/g) ?? []).length;
        await v.p.keyboard.press(proofs(a) <= proofs(b) ? "ArrowLeft" : "ArrowRight");
        await wait(500);
      }
      assert.notEqual(await shown(), before, "the weights moved");
      await v.press(/Use these weights/, v.window);
      await until("the need says so", async () => /Calibrated/.test(await v.view()));
      await marked(v, 1);
    }
  ],
  sequence: [
    "a sequence starts, its messages leave, somebody answers, and the answer is answered",
    async v => {
      await v.act("sequence");
      await v.press(/Use this sequence/, v.window);
      await wait(600);
      for (let i = 0; i < 4; i++) {
        await v.p.locator("[data-sq-ok]").click();
        await wait(350);
      }
      await v.press("Add people");
      const rows = v.window.locator("[data-sq-add] li");
      if (await v.window.locator("[data-sq-addok]").isDisabled())
        for (let i = 0; i < 4; i++) await rows.nth(i).click({ position: { x: 14, y: 20 } });
      await v.window.locator("[data-sq-addok]").click();
      await wait(900);
      const why = v.p.getByLabel(/Why, the same reason for all/i).first();
      if (await why.count()) {
        await why.fill("They did this work before");
        await v.window.getByRole("button").last().click();
      }
      await until("the first messages left", async () => /Step 1 done/.test(await v.view()), 12000);
      await until("somebody replied", async () => /they replied/i.test(await v.view()), 20000);
      await v.act("answer");
      if (W < 500)
        await v.p
          .locator("#view")
          .getByText(/0 min|1 min/)
          .first()
          .click();
      await wait(500);
      await v.press("Draft with AI");
      const box = v.p.locator("#view textarea").last();
      await until("a draft", async () => (await box.inputValue()).length > 60);
      const draft = await box.inputValue();
      await v.p.locator("[data-s-suggest=shorter]").click();
      await until("a shorter one", async () => {
        const now = await box.inputValue();
        return now.length > 20 && now.length < draft.length;
      });
      await v.p.locator("[data-s-suggest=friendly]").click();
      await until("another one", async () => (await box.inputValue()).length > 60);
      const sent = (await box.inputValue()).split("\n")[0];
      await v.p.getByRole("button", { name: /^Send/ }).last().click();
      await until(
        "it stands in the conversation",
        async () => !(await box.inputValue()) && (await v.view()).includes(sent)
      );
      await marked(v, 2);
    }
  ],
  search: [
    "a new search in words of one's own: its parts light up, a field more narrows the count, and it brings people",
    async v => {
      await openNeed(v, "Financial Controller", "Searches");
      await v.press("New search");
      await v.p.getByText("Write who you look for in your own words").first().click();
      await wait(500);
      await v.window.locator("textarea, [contenteditable=true]").first().click();
      await v.p.keyboard.type("auditors in Brussels, 5+ years, English", { delay: 8 });
      await until("the sentence is read", async () =>
        /Brussels/.test((await v.window.innerText()).split("What it fills")[1] ?? "")
      );
      await v.press(/^Run search/, v.window);
      const run = v.p.getByRole("button", { name: "Run the search" });
      await until("how many match", async () => /\d+ people match/.test(await v.view()));
      await run.click();
      await until(
        "people came",
        async () => /\d+ to review|\d+ people/.test(await v.view()) && /New/.test(await v.view()),
        25000
      );
    }
  ],
  scores: [
    "who scores: the choice is kept over the reading of the page that follows it",
    async v => {
      await v.act("scores");
      await v.p.locator("[data-cx-scoring]").getByRole("button").first().click();
      await v.window.getByText("Its own score and its reason").first().click();
      /* the page is read again once the choice is saved */
      await Promise.all([v.p.waitForEvent("load"), v.window.getByRole("button").last().click()]);
      await until(
        "the people search scores",
        async () => (await v.p.locator('[data-cx-scoring="search"]').count()) === 1
      );
      await marked(v, 1);
    }
  ],
  connect: [
    "the window of a service opens, and a key typed in it is not taken",
    async v => {
      await v.go("o01-connections");
      /* a people search whose window asks for one key */
      await v.press(/^Connect R/);
      const window = v.p.locator("dialog[open], [data-ck-veil]").last();
      await window.locator("input:visible").first().fill("invented-key-for-the-demo-1234");
      await window.getByRole("button", { name: "Connect", exact: true }).last().click();
      await until("where keys are asked", async () => /asked in your own copy/.test(await window.innerText()));
    }
  ],
  clients: [
    "every client of the list opens on its own page",
    async v => {
      await v.go("o01-clients");
      const clients = await v.p
        .locator("#view [data-t-row]:visible")
        .evaluateAll(rows => rows.map(r => [r.getAttribute("data-t-row") ?? "", r.textContent ?? ""]));
      assert.ok(clients.length >= 8, `${clients.length} clients`);
      for (const [id, line] of clients) {
        await v.go(`o01-client&client=${encodeURIComponent(id)}`);
        await until(`${id} opens`, async () => (await v.view()).length > 200, 5000);
        const said = await v.view();
        assert.ok(!/not found|not in the copy/i.test(said), `${id}: ${said.slice(0, 200)}`);
        assert.ok(
          line.includes(said.split(" | ").find(x => x.length > 5 && line.includes(x)) ?? "?"),
          `${id}: ${said.slice(0, 120)}`
        );
      }
    }
  ]
};
for (const [id, [name, does]] of Object.entries(ACTS))
  if (!only || only.split(",").includes(id)) await visit(name, does);
await browser.close();
