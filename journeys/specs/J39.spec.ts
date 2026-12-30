/* J39: Prism, from the key to the way out, on an app of its own with an EMPTY database. One key connects the people search and the
   messages; the member signs in to their own account; nothing is sent before an administrator turns real sending on; a skip is told
   to the search that found the person; once messages are stopped, no campaign is left sending at the service; and a new need's
   people are kept once, with their profile address, and it counts who its sequence wrote to.
   Prism is a stand-in on 127.0.0.1 that answers in the shapes of its public description. Invented data only. */

import { createServer } from "node:http";
import path from "node:path";
import { z } from "zod";
import { expect, step, test } from "../lib/journey.ts";
import type { JourneyFixtures } from "../lib/journey.ts";
import { plantFor } from "../lib/plant.ts";
import { listenLocal } from "../lib/stand-ins.ts";
import { recorded, reply } from "../../connectors/people-search/prism/recorded/replay.ts";

type Page = import("@playwright/test").Page;
type Json = import("../../server/connectors/contracts/_shapes.ts").Json;

const LEAD = { name: "Maren Oldwick", email: "maren.oldwick@agency.example", password: "quay-lamp-3315" };
const KEY = ["invented", "key", "J39", "7c2a"].join("-");
const ACCOUNT = "acc_invented_1";
const IDLE = "acc_idle";
const INSTALL = "invented-install";
const TIME = "2026-12-01T09:00:00.000Z";
const PAGE: { id: string; results: { id: string; name: string }[] } = recorded("search-page1.json");
const [FOUND, ADDED] = PAGE.results;
/** how many people a search reads to its end */
const ALL = PAGE.results.length + recorded("search-more.json").results.length;
/** what a search tells Prism of whom it holds already */
const Asked = z.object({ exclude_person_ids: z.array(z.string()) });
/** what it tells of the need: its lines under their marks, and the role that keeps what is said of its people */
const Marked = z.object({ query: z.string(), role_id: z.string() });
/** in a need for Talmerei: one of them works there, so the search leaves them out */
const KEPT = ALL - 1;
/** A found person as the page keeps one. */
const personOf = (p: { name: string }) => ({
  name: p.name,
  short: p.name,
  headline: "Planner",
  positions: [],
  languages: [],
  skills: []
});

/** The service: its accounts, its campaigns, and what it was asked. */
async function startPrism() {
  const asked: { what: string; body: Json }[] = [];
  const prism = {
    url: "",
    signedIn: false,
    asked,
    campaigns: new Map([["cmp_1", "active"]]),
    stop: () => {}
  };
  const list = (data: object[]) => ({ data, has_more: false, next_cursor: null });
  const account = {
    id: ACCOUNT,
    channel: "linkedin",
    name: LEAD.name,
    profile_url: "https://www.linkedin.com/in/maren-oldwick-inv",
    status: "active",
    daily_limit: 20,
    message_daily_limit: 50,
    connected_at: TIME,
    usage: {},
    resting_until: null
  };
  const campaign = (id: string) => ({
    id,
    role_id: "rol_1",
    account_id: ACCOUNT,
    channel: "linkedin",
    name: "Planners",
    status: prism.campaigns.get(id),
    stop_reason: null,
    steps: [],
    schedule: null,
    people: {},
    metadata: { install: INSTALL, sequence: "s1", key: "invented" },
    created_at: TIME,
    updated_at: TIME
  });
  const answer = (method: string, route: string, body: { [name: string]: Json } | null) => {
    const link = {
      id: "cnl_1",
      status: prism.signedIn ? "used" : "pending",
      account_id: prism.signedIn ? ACCOUNT : null,
      expires_at: "2099-01-01T00:00:00.000Z"
    };
    if (route === "/accounts/connect-links") return { ...link, url: "https://sign-in.example.com/invented" };
    if (route.startsWith("/accounts/connect-links/")) return link;
    if (route === "/accounts") return list(prism.signedIn ? [account] : []);
    if (route === `/accounts/${ACCOUNT}`) return account;
    if (route === "/campaigns") return list([...prism.campaigns.keys()].map(campaign));
    const id = /^\/campaigns\/([^/]+)$/.exec(route)?.[1];
    if (id) {
      if (method === "PATCH") prism.campaigns.set(id, String(body?.status));
      return campaign(id);
    }
    if (route.startsWith("/campaigns/") || route === "/events" || route === "/opt-outs") return list([]);
    return null;
  };
  const server = createServer((req, res) => {
    let text = "";
    req.on("data", d => (text += d));
    req.on("end", () => {
      const method = req.method ?? "GET",
        route = new URL(req.url ?? "/", "http://127.0.0.1").pathname.replace("/api/v1", ""),
        body = text ? JSON.parse(text) : null;
      const say = (status: number, out: object) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(out));
      };
      if (req.headers.authorization !== `Bearer ${KEY}`) return say(401, recorded("error-401.json"));
      prism.asked.push({ what: `${method} ${route}`, body });
      const own = answer(method, route, body);
      if (own) return say(200, own);
      const r = reply(method, route, body);
      say(r.status, r.body);
    });
  });
  prism.url = `http://127.0.0.1:${await listenLocal(server)}/api/v1`;
  prism.stop = () => {
    server.closeAllConnections();
    server.close();
  };
  return prism;
}

const win = (p: Page) => p.locator("[data-ck-veil]");
const tile = (p: Page, kind: string) => p.locator(`[data-cx-tile^="${kind}"]`);

test("J39: Prism, from the key to the way out", async ({ page, app, repoCopy }: JourneyFixtures & { page: Page }) => {
  test.setTimeout(120_000);
  const copy = repoCopy();
  const prism = await startPrism();
  const started = await app.startCopy(copy, {
    settings: path.join(copy, "moonshine.settings.yaml"),
    env: { APP_PRISM_BASE: prism.url, APP_PRISM_KEY_FILE: "/nonexistent", APP_LIVE_SENDS: "" }
  });
  const plant = plantFor(started.databaseUrl);
  const at = (view: string) => `${started.url}/app/ui/index.html?view=${view}`;
  const doc = (key: string, value: object) =>
    plant.sql(
      `insert into app_state (key, value) values ($1, $2::jsonb)
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [key, JSON.stringify(value)]
    );
  /** A sequence whose campaign runs at the service, as the sequences job leaves one. */
  const running = async () => {
    prism.campaigns.set("cmp_1", "active");
    await doc("@server/install", { id: INSTALL });
    await doc("x.sequences", {
      v: 1,
      d: {
        list: [
          {
            id: "s1",
            name: "Planners",
            need: null,
            owner: IDLE,
            state: "active",
            sent: 0,
            steps: [{ ch: "inv", d: 0, b: "" }]
          }
        ],
        enrolled: { s1: [] },
        runs: {
          s1: {
            "@campaign": {
              client: "cli_1",
              role: "rol_1",
              campaign: "cmp_1",
              status: "active",
              owner: IDLE,
              account: ACCOUNT,
              by: "prism"
            }
          }
        },
        tests: []
      }
    });
  };
  page.setDefaultTimeout(8000);
  await page.context().route(
    u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname),
    r => r.abort()
  );
  await page.goto(at("o01-home"));
  await page.locator("#go").click();
  await page.locator("#x-name").fill(LEAD.name);
  await page.locator("#x-email").fill(LEAD.email);
  await page.locator("#x-password").fill(LEAD.password);
  await page.locator("#go").click();
  await page.locator("#x-team").fill("Harbour team");
  await page.locator("#go").click();
  await expect(page.locator("[data-setup]")).toBeVisible();

  const pickPrism = async (kind: string) => {
    await tile(page, kind)
      .getByRole("button", { name: /^(Connect|Change)/ })
      .click();
    await win(page).getByText("Prism", { exact: true }).first().click();
  };
  const connect = async (key: string) => {
    await win(page).locator("input[type=password]").fill(key);
    await win(page).locator(".ck-test").first().click();
  };

  /** the verdicts the service was told of a person, at the search that found them */
  const told = (id: string) =>
    prism.asked
      .filter(a => a.what === `POST /searches/${PAGE.id}/people/${id}/feedback`)
      .map(a => (a.body && typeof a.body === "object" && "verdict" in a.body ? a.body.verdict : null));

  await step("J39#1", async () => {
    const msg = "J39: expected: a wrong key is refused in words, and nothing is connected";
    await page.goto(at("o01-connections"));
    await pickPrism("people-search");
    await connect("invented-wrong-key");
    await expect(win(page), msg).toContainText("refused the key");
    await expect(tile(page, "people-search"), msg).toHaveAttribute("data-state", "not connected");
  });

  await step("J39#2", async () => {
    const msg = "J39: expected: one key connects the people search and the messages, and the credits left are said";
    await connect(KEY);
    await expect(tile(page, "people-search"), msg).toHaveAttribute("data-state", "connected");
    await expect(tile(page, "messaging"), msg).toContainText("Your own account is not connected yet");
    await expect(tile(page, "people-search"), msg).toContainText("1,840 credits left");
  });

  await step("J39#3", async () => {
    const msg = "J39: expected: the member signs in on Prism's page, and the line says that nothing is sent yet";
    const popup = page.waitForEvent("popup");
    await win(page)
      .getByRole("button", { name: /^Sign in to/ })
      .click();
    await popup;
    prism.signedIn = true;
    const own = page.locator("[data-cx-me-card]");
    await expect(own, msg).toContainText("once real sending is on", { timeout: 20_000 });
    await expect(page.locator('[data-cx-sending="off"]'), msg).toContainText("nothing is sent");
  });

  await step("J39#4", async () => {
    const msg = "J39: expected: real sending is turned on with two presses, and turning it off pauses what runs";
    const off = page.locator('[data-cx-sending="off"]'),
      on = page.locator('[data-cx-sending="on"]');
    await off.getByRole("switch").click();
    const sure = page.getByRole("alertdialog");
    await expect(sure, msg).toContainText("start writing to people");
    await sure.getByRole("button", { name: "Turn it on" }).click();
    await expect(on, msg).toBeVisible();
    await expect(page.locator("[data-cx-me-card]"), msg).toContainText("Messages are sent from your account");
    await running();
    await on.getByRole("switch").click();
    await expect(off, msg).toBeVisible();
    expect(prism.campaigns.get("cmp_1"), msg).toBe("paused");
  });

  await step("J39#5", async () => {
    const msg = "J39: expected: a found person who is skipped is told to the search that found them, with no reason";
    const run = await page.evaluate(async () => {
      const r = await fetch("/api/v3/people-search/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ criteria: { fields: { titles: { inc: ["Planner"] } } }, max: 3 })
      });
      return r.json();
    });
    expect(run.people?.[0]?.id, msg).toBe(FOUND.id);
    await plant.doc("x.needs", [
      {
        id: 1390001,
        need: "Quay planner",
        client: "Northmere Quays",
        state: "running",
        mine: true,
        critOK: { at: TIME, by: LEAD.name },
        added: [{ id: FOUND.id, s: 0 }]
      }
    ]);
    await plant.data({ people: [{ id: FOUND.id, pdl: true, xf: 1, name: null }] });
    await plant.doc("x.found", { [FOUND.id]: { person: personOf(FOUND), search: "Planners", at: TIME } });
    await plant.sql("update app_state set key = 'x.found.0' where key = 'x.found'"); // the page reads the numbered documents
    await page.goto(at("o01-needs"));
    await page.locator("#view [data-s-need]").filter({ hasText: "Quay planner" }).first().click();
    await page.goto(at("o01-need&tab=people"));
    await page.locator('#view [data-tp="people"] [data-t-row]').filter({ hasText: FOUND.name }).click();
    await page.locator("#view [data-s-skip]").click();
    await page.locator("#view [data-rs-in]").fill("Invented reason that stays here");
    await page.keyboard.press("Enter");
    await expect.poll(() => told(FOUND.id), { message: msg }).toEqual(["rejected"]);
  });

  await step("J39#6", async () => {
    const msg = "J39: expected: a person added from the search's own page is told as one who fits";
    await plant.doc("x.searches", [
      {
        id: 1390002,
        name: "Planners",
        src: "people search",
        way: "sentence",
        text: "Planners",
        ok: { at: TIME, by: LEAD.name },
        at: TIME,
        fields: { titles: { inc: ["Planner"], exc: [], range: null } },
        need: 0,
        state: "Running",
        sched: "Once",
        found: 1,
        pdlPeople: [{ ...personOf(ADDED), id: ADDED.id, pdl: true }],
        runs: [["1 December 09:00", 1, 1]],
        fresh: 0
      }
    ]);
    await page.goto(at("o01-searches"));
    await page.locator("#view tr[data-sr-open]").filter({ hasText: "Planners" }).click();
    await page.locator("#view [data-t-row]").filter({ hasText: ADDED.name }).click();
    await page.locator("[data-sr-add]").click();
    await page.locator("[data-rs-in]").fill("Invented reason that stays here too");
    await page.keyboard.press("Enter");
    await expect.poll(() => told(ADDED.id), { message: msg }).toEqual(["accepted"]);
  });

  await step("J39#7", async () => {
    const msg =
      "J39: expected: once messages are stopped, no campaign is left sending at Prism, and the search still works";
    await running();
    await page.goto(at("o01-connections"));
    await pickPrism("messaging");
    await win(page).getByRole("button", { name: "Stop using it" }).click();
    await expect(win(page), msg).toContainText("Running sequences are paused");
    await win(page).getByRole("button", { name: "Stop using it" }).click();
    await expect(tile(page, "messaging"), msg).toHaveAttribute("data-state", "not connected");
    expect(prism.campaigns.get("cmp_1"), msg).toBe("paused");
    await expect(tile(page, "people-search"), msg).toHaveAttribute("data-state", "connected");
  });

  await step("J39#8", async () => {
    const msg = "J39: expected: messages come back with the box left empty";
    await pickPrism("messaging");
    await win(page).locator(".ck-test").first().click();
    await expect(tile(page, "messaging"), msg).toHaveAttribute("data-state", "connected");
  });

  const TITLE = "Yard planner";
  const linksKept = async () => {
    const rows = await plant.sql(
      `select p.kept->'person'->>'linkedin' as link from app_state, jsonb_each(value->'d') as p(id, kept)
       where key like 'x.found.%' and p.id like $1`,
      [`%${FOUND.id}`]
    );
    return rows.map(r => r.link);
  };
  await step("J39#9", async () => {
    const msg =
      "J39: expected: the people of a need's first search keep their profile address, one kept without it gets it, and a second search pays for nobody again and doubles nobody";
    expect(await linksKept(), msg).toEqual([null]);
    await page.goto(at("o01-newneed"));
    await page.getByPlaceholder("Type the client's name").fill("Talmerei");
    await page.getByRole("button", { name: /New client/ }).click();
    const next = page.locator("[data-s-next]"),
      open = page.getByRole("button", { name: /Open the need/ });
    await next.click();
    await page.locator("#view textarea").first().fill(`${TITLE}\n\nWhat we ask\n- Scheduling`);
    await next.click();
    await page.locator("[data-clarify-name]").fill("Scheduling");
    await page.locator('[data-clarify="new"]').click();
    await page.getByRole("option", { name: "Must-have", exact: true }).click();
    await expect(async () => {
      if (!(await open.isVisible())) await next.click({ timeout: 1000 });
      await expect(open).toBeVisible({ timeout: 1500 });
    }, msg).toPass({ timeout: 30_000 });
    await expect(page.locator("[data-s-frun]"), msg).toContainText(
      "1 person was left out by your team's rules of contact"
    );
    const { query, role_id } = Marked.parse(prism.asked.findLast(x => x.what === "POST /searches")?.body);
    expect([query, role_id], msg).toEqual([
      expect.stringMatching(/Every person must meet:\s"Scheduling"/),
      "rol_invented1"
    ]);
    await open.click();
    /* one line a person, and one over each group: who the agency knew has no score from the search */
    const groups = page.locator("#view [data-t-gh]"),
      rows = page.locator('#view [data-tp="people"] [data-t-row]').filter({ hasNot: page.locator("[data-t-gh]") });
    await expect(rows, msg).toHaveCount(KEPT);
    await expect(groups, msg).toContainText([/You know them already\s*1 person/, /Found by .*3 people/]);
    await expect.poll(linksKept, { message: msg }).toEqual([expect.stringContaining("linkedin.com/in/")]);
    await page.goto(at("o01-need&tab=searches"));
    await page.getByPlaceholder(/Write who you look for/).fill("Planners in Ghent");
    await page.getByRole("button", { name: "Run search" }).click();
    await page.getByRole("button", { name: /Run the search/ }).click();
    /* the two planted above stand under ids the page never writes: the one whose words match was found before, so only the other is again */
    await expect(page.locator("#view"), msg).toContainText("1 new");
    const { body = null } = prism.asked.findLast(x => x.what === "POST /searches") ?? {},
      { exclude_person_ids: sent } = Asked.parse(body),
      heldIds = [...PAGE.results, ...recorded("search-more.json").results].map((r: { id: string }) => r.id);
    expect(sent.toSorted(), msg).toEqual(heldIds.filter(id => id !== ADDED.id).toSorted());
    await page.goto(at("o01-need&tab=people"));
    await expect(rows, msg).toHaveCount(KEPT);
    await expect(page.locator('[data-s-step="0"]'), msg).toContainText(String(KEPT));
  });

  await step("J39#10", async () => {
    const msg = "J39: expected: the first sequence is made from the empty page";
    await plant.sql("delete from app_state where key = 'x.sequences'");
    await page.goto(at("o01-sequences"));
    await page.locator("[data-sq-pick]").first().click();
    await page.getByRole("button", { name: "Use this sequence" }).click();
    await expect(page.getByRole("button", { name: /Check step 1/ }), msg).toBeVisible();
  });

  await step("J39#11", async () => {
    const msg = "J39: expected: the need counts who its sequence wrote to and who replied";
    const [{ place }] = await plant.sql(
      "select n.ordinality - 1 as place from app_state, jsonb_array_elements(value->'d') with ordinality n where key = 'x.needs' and n.value->>'need' = $1",
      [TITLE]
    );
    const [first, second] = (
      await plant.sql(
        `select a.value->>'id' as id from app_state, jsonb_array_elements(value->'d'->($1::int)->'added') a where key = 'x.needs'`,
        [place]
      )
    ).map(r => r.id);
    const went = { 0: { ch: "inv", at: "10:00", on: TIME, by: "campaign", dry: false } };
    await doc("x.sequences", {
      v: 1,
      d: {
        list: [
          {
            ...{ id: "s2", name: "Yard planners", need: Number(place), owner: IDLE, state: "active", sent: 0 },
            steps: [{ ch: "inv", d: 0, b: "" }]
          }
        ],
        enrolled: { s2: [first, second] },
        runs: { s2: { [first]: { steps: went }, [second]: { steps: went, accepted: true, stopped: "replied" } } },
        tests: []
      }
    });
    await page.goto(at("o01-need&tab=people"));
    await expect(page.locator('[data-s-step="2"]'), msg).toContainText("Contacted2");
    await expect(page.locator('[data-s-step="3"]'), msg).toContainText("Replied1");
  });

  await step("J39#12", async () => {
    const msg =
      "J39: expected: with no CRM the clients are the ones the needs name, each with its needs and their people";
    await page.goto(at("o01-clients"));
    const line = page.locator("#view [data-t-row]").filter({ hasText: "Talmerei" });
    await expect(line, msg).toContainText("1 open");
    await expect(page.locator("#view [data-t-row]").filter({ hasText: "Northmere Quays" }), msg).toBeVisible();
    await line.getByRole("button", { name: "Talmerei" }).click();
    await expect(page.locator('[data-cl2-state="own"]'), msg).toContainText(TITLE);
    await expect(page.locator('[data-cl2-state="own"]'), msg).toContainText(`${KEPT} people`);
  });

  await step("J39#13", async () => {
    const msg = "J39: expected: beside the table, what a person did, knows and speaks, and no heading over nothing";
    await page.goto(at("o01-need&tab=people"));
    await page.locator('#view [data-tp="people"] [data-t-row]').filter({ hasText: FOUND.name }).click();
    const known = page.locator(".ms-side.person");
    for (const said of ["8 years", "Dutch, English", "Scheduling, Cost control", "Brivane", "Lumenhal"])
      await expect(known, msg).toContainText(said);
    /* the search says how the person fits: the need's own criteria would say the same of everybody */
    await expect(known, msg).toContainText("out of 100, from Prism");
    await expect(known, msg).not.toContainText("Assessment criteria");
    const network = `${msg} (a link to a profile says the network it opens, not the service that searched)`;
    await expect(page.getByRole("link", { name: `Open ${FOUND.name} in LinkedIn` }).first(), network).toBeVisible();
    await page.goto(at("o01-person&p=0"));
    await expect(page.getByRole("link", { name: "LinkedIn profile" }), network).toBeVisible();
  });

  await step("J39#14", async () => {
    const msg =
      "J39: expected: what is said in the calibration stays in the app until more people are asked for, then reaches Prism before that search";
    const paid = () => prism.asked.findIndex(a => a.what === "POST /searches"),
      verdicts = () => prism.asked.filter(a => a.what.endsWith("/feedback")).map(a => a.body);
    prism.asked.length = 0;
    await page.goto(at("o01-need&tab=people"));
    await page.locator("#top").getByRole("button", { name: "Calibrate" }).click();
    await expect(page.locator("[data-review-count]"), msg).toHaveText(/^0 of \d reviewed$/);
    await page.locator('[data-review="yes"]').click();
    await page.getByRole("button", { name: "Scheduling", exact: true }).click();
    await page.getByPlaceholder("Other reason (optional)").fill("Invented words that stay here");
    await page.locator('[data-review="save"]').click();
    /* one person is left to judge at this point, so the decisions show by themselves */
    await expect(page.getByRole("heading", { name: "Next people" }), msg).toBeVisible();
    expect([paid(), verdicts().length], msg).toEqual([-1, 0]);
    await page.getByRole("button", { name: "Find 25 more like these" }).click();
    await expect(page.locator("[data-cal-next]"), msg).toContainText("found nobody new");
    expect(verdicts(), msg).toEqual([{ verdict: "accepted", note: "What mattered: Scheduling" }]);
    expect(paid(), msg).toBeGreaterThan(prism.asked.findIndex(a => a.what.endsWith("/feedback")));
  });
  prism.stop();
});
