/* J35: Start a need from a text or a CRM request, and keep what I typed. Real mode, invented clients and texts, the AI's answers canned in the page.
   New need reads a typed text by itself, once (localhost needs autoread=1 only in sample mode; in real mode it always does); an answer to an older
   text that arrives late never replaces the reading of the newer one; criteria changed or added by hand are kept until the person asks for a new
   draft; a failed reading is not tried again by itself; a need started from a CRM request keeps its link and its text, is not started twice, and
   Use / Undo of the need's Job card fill and empty them. "Draft again from the job text" of a need's page: Keep, Replace, a failed read. */
import { keyOf } from "../../public/app/ui/need-doc/keys.ts";
import { expect, step, test } from "../lib/journey.ts";
import { partsOf } from "../lib/typed.ts";
import { openView } from "../lib/views.ts";

const NO_REQUESTS = "Vardelune Works"; // sample/invented-names.json
const WITH_REQUEST = "Tindrabel Freight";
const TEXT_A = "Invented ALPHA planner for invented rail works, with a degree in invented studies.";
const TEXT_B = "Invented BETA analyst for invented records, with a degree in invented figures.";
const TEXT_NONE = "Invented NONE text that gives no criteria at all.";
const TEXT_FAIL = "Invented FAIL text that cannot be read.";
const REQUEST_TEXT_2 = "Invented text of the depot request: run the invented night depot.";
const REQUEST_TEXT = "Invented text of the freight request: plan loads across invented depots.";

export type Page = import("@playwright/test").Page;
export type Route = import("@playwright/test").Route;
export type Fixtures = { page: Page; app?: unknown; ids: { take(n: number): number[] } };

/** The canned answer of the reader for a text: a must-have, an important one and one only a call settles, named after the text. */
const answer = (text: string) => {
  if (/NONE/.test(text)) return { title: null, criteria: [], search: null };
  if (/ONLYCALL/.test(text))
    return { title: null, criteria: [{ name: "Night shifts", type: "hard", where: "call" }], search: null };
  const tag = /ALPHA/.test(text) ? "Alpha" : "Beta";
  return {
    title: null,
    criteria: [
      { name: `${tag} degree`, type: "hard", weight: 0, assess: "Stated in the need" },
      { name: `${tag} planning`, type: "soft", weight: 5, assess: "Stated in the need", importance: "important" },
      {
        name: `${tag} permit`,
        type: "hard",
        weight: 3,
        assess: "Stated in the need",
        importance: "must",
        where: "call"
      }
    ],
    search: {
      location: [],
      languages: [],
      keywords: [{ concept: `${tag}kw`, fr: [`${tag}kw`], nl: [`${tag}kw`], en: [`${tag}kw`], from: `${tag}kw` }],
      pastCompanies: [],
      currentCompanies: [],
      schools: [],
      fieldsOfStudy: [],
      years: { min: null, max: 6 },
      notes: []
    }
  };
};

test("J35: Start a need from a text or a CRM request", async ({ page, app, ids }: Fixtures) => {
  const { signIn, plant } = partsOf(app);
  const [coPlain, coFreight, reqId, reqId2, needId] = ids.take(5);
  await plant.clearClients([NO_REQUESTS, WITH_REQUEST]);
  await plant.rows("crm_company", [
    { crm_id: String(coPlain), name: NO_REQUESTS, state: 1, name_search: NO_REQUESTS.toLowerCase() },
    { crm_id: String(coFreight), name: WITH_REQUEST, state: 1, name_search: WITH_REQUEST.toLowerCase() }
  ]);
  await plant.rows("crm_opportunity", [
    {
      crm_id: String(reqId),
      title: "Freight planner",
      state: 5,
      crm_created_at: "2026-12-20T09:00:00Z",
      company_id: String(coFreight),
      description: REQUEST_TEXT
    }
  ]);
  await plant.doc("x.needs", [
    { need: "Data engineer", client: NO_REQUESTS, clientTeam: "Data platform", state: "running", mine: true, i: 0 }
  ]);

  page.setDefaultTimeout(15_000);
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(e.message));
  /** The texts the reader was asked to read, in order; a text matching `hold` is answered only when `release()` runs. */
  const reads: string[] = [];
  let hold: RegExp | null = null;
  const held: (() => Promise<void>)[] = [];
  await page.route("**/api/v3/ai/read-need", async (r: Route) => {
    const text = String(r.request().postDataJSON()?.text ?? "");
    reads.push(text);
    if (/FAIL/.test(text))
      return r.fulfill({ status: 503, json: { error: { code: "unavailable", message: "not reached (test)" } } });
    if (hold?.test(text)) {
      held.push(() => r.fulfill({ json: answer(text) }));
      return;
    }
    await r.fulfill({ json: answer(text) });
  });

  const rows = page.locator("[data-s-cname]");
  const stale = page.getByText("The job text changed since Moonshine drafted these criteria.");
  /* the page's windows: the criteria are read and changed in theirs, the text on the page behind */
  const done = async () => {
    const button = page.locator("[data-s-done]");
    if (await button.count()) await button.click();
  };
  const door = async (which: "assess" | "search") => {
    await done();
    await page.locator(`[data-s-open="${which}"]`).click();
  };
  const next = () => door("assess");
  const pickClient = async (client: string) => {
    await page.locator('[data-s-pick="client"]').click();
    await page.locator("[data-s-client]").filter({ hasText: client }).click();
    await done();
  };
  const toTextStep = async (client: string) => {
    await page.goto("about:blank");
    await plant.sql("delete from app_state where key like 'own/%/ui.newneed'"); // the form keeps its writer's draft: a step starts from an empty form
    await page.goto("/app/ui/index.html?view=o01-newneed&autoread=1");
    await pickClient(client);
    await expect(page.locator("[data-s-jd]")).toBeVisible();
  };
  const typeText = async (text: string) => {
    await page.locator("[data-s-jd]").fill(text);
    const title = page.locator("[data-s-title]");
    if (!(await title.inputValue()).trim()) await title.fill("Invented role");
  };
  const back = done;
  /** each line of a reading stands in the group the reader gave it, on New need and on the page of a need */
  const inGroups = async (tag: string, msg: string) => {
    for (const [group, line] of [
      ["must", "degree"],
      ["important", "planning"],
      ["ask", "permit"]
    ])
      await expect(page.locator(`[data-as-group="${group}"]`), `${msg} (${group})`).toContainText(`${tag} ${line}`);
  };

  await signIn(page, "R1");

  await step("J35#1", async () => {
    const msg = "J35: expected: a typed text is read once by itself, and not again for the same text";
    await toTextStep(NO_REQUESTS);
    await typeText(TEXT_A);
    await expect(page.locator("[data-hf=title]"), `${msg} (the title found in it is shown)`).toContainText("planner");
    await next();
    await expect(rows.filter({ hasText: "Alpha degree" }), msg).toHaveCount(1);
    expect(reads, msg).toEqual([TEXT_A]);
    await inGroups("Alpha", msg);
    await back();
    await next();
    await expect(rows.filter({ hasText: "Alpha degree" }), msg).toHaveCount(1);
    expect(reads, msg + " (back and forward, text unchanged)").toEqual([TEXT_A]);
  });

  await step("J35#2", async () => {
    const msg = "J35: expected: the late answer to the older text does not replace the newer text's reading";
    reads.length = 0;
    await back();
    await typeText(TEXT_B);
    hold = /BETA|ALPHA/;
    await next();
    await expect.poll(() => held.length, { message: msg }).toBe(1);
    await back();
    await typeText(`${TEXT_A} Also invented depots.`);
    await next();
    await held.splice(0)[0]();
    await expect.poll(() => held.length, { message: msg + " (the newer text is read next)" }).toBe(1);
    await expect(rows.filter({ hasText: "Beta degree" }), msg).toHaveCount(0);
    hold = null;
    await held.splice(0)[0]();
    await expect(rows.filter({ hasText: "Alpha degree" }), msg).toHaveCount(1);
    expect(reads.at(-1), msg).toContain("Also invented depots.");
  });

  await step("J35#3", async () => {
    const msg = "J35: expected: criteria changed by hand are kept until the person asks for a new reading";
    await page.locator("[data-s-cname]").filter({ hasText: "Alpha planning" }).click();
    await page.getByRole("textbox", { name: "Criterion" }).fill("Alpha planning by hand");
    await page.keyboard.press("Tab");
    await expect(rows.filter({ hasText: "Alpha planning by hand" }), msg).toHaveCount(1);
    const before = reads.length;
    await back();
    await typeText(TEXT_B);
    await next();
    await expect(stale, msg).toBeVisible();
    expect(reads.length, msg + " (no new reading by itself)").toBe(before);
    await expect(rows.filter({ hasText: "Alpha planning by hand" }), msg).toHaveCount(1);
    await page.getByRole("button", { name: "Draft again from the text" }).click();
    await expect(rows.filter({ hasText: "Beta degree" }), msg).toHaveCount(1);
    expect(reads.length, msg).toBe(before + 1);
  });

  await step("J35#4", async () => {
    const msg = "J35: expected: the need keeps its link to the request and its text";
    await page.goto("/app/ui/index.html?view=o01-needs");
    await page.locator("[data-s-bgrow]").filter({ hasText: "Freight planner" }).locator("[data-s-bgnew]").click();
    await expect(page.locator("#view .scr.v-o01-need"), msg).toBeVisible();
    await page.locator("[data-s-tab]").filter({ hasText: /Brief/ }).first().click();
    await expect(page.locator("#view [data-s-brief]"), msg).toContainText(REQUEST_TEXT);
    const { person } = await (await page.request.get("/api/v3/boot")).json();
    await expect
      .poll(async () => (await plant.sql("select value from app_state where key = 'x.needs'"))[0]?.value?.d?.at(-1), {
        message: msg
      })
      .toMatchObject({
        need: "Freight planner",
        client: WITH_REQUEST,
        boId: `opportunity:${reqId}`,
        jobText: REQUEST_TEXT,
        own: [{ n: person.body.name }]
      });
    /* the person who made it owns it: Mine shows it, and not a need nobody owns */
    await page.goto("/app/ui/index.html?view=o01-needs");
    await openView(page, "mine");
    await expect(page.locator("[data-s-need]"), msg).toHaveCount(1);
    await expect(page.locator("[data-s-need]"), msg).toContainText("Freight planner");
    await openView(page, "all");
    await expect(page.locator("[data-s-need]"), msg).toHaveCount(2);
  });

  await step("J35#5", async () => {
    const msg = "J35: expected: a request that is a need already is not offered or started again";
    await page.goto("/app/ui/index.html?view=o01-needs");
    await expect(page.locator("#view .scr"), msg).toBeVisible();
    await expect(page.locator("[data-s-bgrow]").filter({ hasText: "Freight planner" }), msg).toHaveCount(0);
    await page.goto("/app/ui/index.html?view=o01-newneed");
    await pickClient(WITH_REQUEST);
    await page.locator('[data-s-pick="client"]').click();
    await expect(page.locator("[data-s-req]").first(), msg).toBeVisible();
    await expect(page.locator("[data-s-req]").filter({ hasText: "Freight planner" }), msg).toHaveCount(0);
    const [{ n }] = await plant.sql(
      "select count(*)::int as n from app_state, jsonb_array_elements(value->'d') e where key = 'x.needs' and e->>'boId' = $1",
      [`opportunity:${reqId}`]
    );
    expect(n, msg).toBe(1);
  });

  const addByHand = async (name: string) => {
    await page.locator("[data-as-more]").click();
    await page.locator("[data-s-addwin]").click();
    await page.locator("#view [data-owntop]").click();
    await page.locator('#view [data-cr-win] [data-fid="name"]').fill(name);
    await page.locator("#view [data-cr-save]").click();
  };

  await step("J35#6", async () => {
    const msg =
      "J35: expected: a criterion added by hand stays through a draft, a later draft and the removal of another";
    await toTextStep(NO_REQUESTS);
    await typeText(TEXT_NONE);
    hold = /NONE/;
    reads.length = 0;
    await next();
    await expect.poll(() => held.length, { message: msg }).toBe(1);
    await addByHand("Hand licence");
    await expect(rows.filter({ hasText: "Hand licence" }), msg + " (added while the drafting runs)").toHaveCount(1);
    hold = null;
    await held.splice(0)[0]();
    await expect(page.locator('#view [data-s-card=search] [aria-label="Reading the text"]'), msg).toHaveCount(0);
    await expect(rows.filter({ hasText: "Hand licence" }), msg + " (the draft ended with nothing)").toHaveCount(1);
    await back();
    await typeText(TEXT_A);
    await next();
    await page.getByRole("button", { name: "Draft again from the text" }).click();
    await expect(rows.filter({ hasText: "Alpha degree" }), msg).toHaveCount(1);
    await expect(rows.filter({ hasText: "Hand licence" }), msg + " (kept by the later draft)").toHaveCount(1);
    await rows.filter({ hasText: "Alpha planning" }).click();
    await page.locator("#view [data-s-crm]").click();
    await expect(rows.filter({ hasText: "Alpha planning" }), msg).toHaveCount(0);
    await expect(rows.filter({ hasText: "Alpha degree" }), msg + " (only the removed one went)").toHaveCount(1);
    await expect(rows.filter({ hasText: "Hand licence" }), msg + " (only the removed one went)").toHaveCount(1);
    /* a question for the call, on a form of its own: nothing else is touched by hand */
    await toTextStep(NO_REQUESTS);
    await typeText(TEXT_A);
    await next();
    await rows.filter({ hasText: "Alpha permit" }).click();
    await page.locator("#view [data-s-crm]").click();
    await expect(rows.filter({ hasText: "Alpha permit" }), msg).toHaveCount(0);
    await back();
    await typeText(`${TEXT_A} Also invented depots.`);
    await next();
    await expect(stale, msg + " (a question removed by hand does not come back by itself)").toBeVisible();
    await expect(rows.filter({ hasText: "Alpha permit" }), msg).toHaveCount(0);
  });

  await step("J35#7", async () => {
    const msg = "J35: expected: a failed reading is not tried again by itself, and Read again is offered";
    await toTextStep(NO_REQUESTS);
    reads.length = 0;
    await typeText(TEXT_FAIL);
    const again = page.locator("[data-s-read]");
    await expect(page.locator("[data-s-said]"), msg).toContainText("AI unavailable");
    await door("assess");
    await done();
    await expect(again, msg).toBeVisible();
    expect(reads, msg + " (one try only)").toEqual([TEXT_FAIL]);
    await again.click();
    await expect.poll(() => reads.length, { message: msg + " (the button reads again)" }).toBe(2);
  });

  /* the criteria of a need stand on its Assessment tab; "Draft again from the job text" is under "More" there */
  const crits = page.locator("#view [data-s-assess] [data-s-line]");
  const toAssessment = async () => {
    await page.goto("/app/ui/index.html?view=o01-need");
    await page
      .locator("[data-s-tab]")
      .filter({ hasText: /Assessment/ })
      .first()
      .click();
  };
  const redraftNeed = async () => {
    await page.locator("[data-as-more]").click();
    if (await page.locator("[data-as-more]").count()) await page.locator("[data-as-more]").click();
    await page.locator("[data-s-redraft]").first().click();
  };

  await step("J35#8", async () => {
    const msg = "J35: expected: Draft again on a need's page changes the list only when the person replaces it";
    const crit = (id: string, name: string, w: number, must: boolean) => ({
      id,
      name,
      must,
      w,
      def: `${name} (invented definition)`
    });
    await plant.doc(
      "x.needs",
      await plant.criteria([
        {
          id: needId,
          need: "Invented tunnel planner",
          client: NO_REQUESTS,
          clientTeam: "Data platform",
          state: "running",
          mine: true,
          started: true,
          invented: true,
          own: [{ n: "Ilse Marvent", i: "IM", me: true }],
          jobText: TEXT_A,
          critOK: null,
          crit: [crit("m1", "Tunnel licence", 0, true), crit("c1", "Tunnel planning", 100, false)]
        }
      ])
    );
    await toAssessment();
    await expect(crits.filter({ hasText: "Tunnel licence" }), msg).toHaveCount(1);
    // the text the page sends is TEXT_A, answered by the Alpha draft
    const before = await crits.allInnerTexts();
    await redraftNeed();
    await expect(page.locator("[data-s-draftwin]"), msg).toBeVisible();
    await page.locator("[data-s-draft-keep]").click();
    await expect(page.locator("[data-s-draftwin]"), msg).toHaveCount(0);
    await expect.poll(() => crits.allInnerTexts(), { message: msg + " (Keep changes nothing)" }).toEqual(before);
    await redraftNeed();
    await expect(page.locator('[data-s-draft-col="new"]'), msg).toContainText(
      "1 must have, 1 scored, 1 to ask on a call"
    );
    await page.locator("[data-s-draft-replace]").click();
    await expect(crits.filter({ hasText: "Alpha degree" }), msg + " (Replace swaps the list)").toHaveCount(1);
    await expect(crits.filter({ hasText: "Tunnel" }), msg).toHaveCount(0);
    await toAssessment();
    await expect(crits.filter({ hasText: "Alpha degree" }), msg + " (kept after opening again)").toHaveCount(1);
    await inGroups("Alpha", msg + " (kept after opening again)");
    await plant.doc("x.needs", [
      { ...(await plant.sql("select value from app_state where key = 'x.needs'"))[0].value.d[0], jobText: TEXT_FAIL }
    ]);
    await toAssessment();
    await expect(crits.filter({ hasText: "Alpha degree" })).toHaveCount(1);
    const kept = await crits.allInnerTexts();
    await redraftNeed();
    await expect(page.locator("#view [data-s-draft]"), msg + " (a failed read says so)").toContainText(
      "could not read the job text"
    );
    await expect(page.locator("[data-s-draftwin]"), msg).toHaveCount(0);
    await expect.poll(() => crits.allInnerTexts(), { message: msg + " (a failed read changes nothing)" }).toEqual(kept);
    await plant.doc("x.needs", [
      {
        ...(await plant.sql("select value from app_state where key = 'x.needs'"))[0].value.d[0],
        jobText: "An invented ONLYCALL text."
      }
    ]);
    await toAssessment();
    await redraftNeed();
    await expect(page.locator("#view [data-s-draft]"), msg + " (nothing to read on a profile)").toContainText(
      "Your criteria are unchanged"
    );
    await expect(page.locator("[data-s-draftwin]"), msg).toHaveCount(0);
    await expect.poll(() => crits.allInnerTexts(), { message: msg }).toEqual(kept);
  });

  await step("J35#9", async () => {
    const msg = "J35: expected: Use fills the need from the request with its link and text, and Undo takes them out";
    await plant.rows("crm_opportunity", [
      {
        crm_id: String(reqId2),
        title: "Depot controller",
        state: 5,
        crm_created_at: "2026-12-21T09:00:00Z",
        company_id: String(coFreight),
        description: REQUEST_TEXT_2
      }
    ]);
    await plant.doc("x.needs", [
      { need: "Untitled need", client: "No client", clientTeam: "", state: "running", mine: true, started: false, i: 0 }
    ]);
    await plant.doc("x.searches", [
      {
        name: "Invented first search",
        src: "LinkedIn",
        ic: "linkedin",
        sched: "Once",
        found: 0,
        fresh: 0,
        state: "Scheduled",
        need: 0,
        at: "2026-12-08T07:00:00.000Z"
      }
    ]);
    await page.goto("/app/ui/index.html?view=o01-need");
    await page.locator('[data-tp="brief"] [data-s-tab-crm]').click(); // "A request" under the empty text
    await page.getByRole("option", { name: /Depot controller/ }).click();
    const filled = page.locator("#toast").filter({ hasText: "Filled from the CRM request" });
    await expect(filled, msg).toBeVisible();
    const stored = async () => (await plant.sql("select value from app_state where key = 'x.needs'"))[0]?.value?.d?.[0];
    await expect.poll(stored, { message: msg }).toMatchObject({
      need: "Depot controller",
      boId: `opportunity:${reqId2}`,
      jobText: REQUEST_TEXT_2
    });
    await filled.getByRole("button", { name: "Undo" }).click();
    await expect.poll(async () => (await stored())?.boId ?? null, { message: msg + " (the link is out)" }).toBeNull();
    expect((await stored())?.jobText ?? null, msg + " (the text is out)").toBeNull();
    expect((await stored())?.need, msg).toBe("Untitled need");
  });

  await step("J35#10", "types a text while the text of the CRM request is still on its way", async () => {
    const msg = "J35: expected: a text typed while the CRM's own is still being fetched stays, and neither is lost";
    const late: (() => Promise<void>)[] = [];
    await page.route("**/request?id=*", async (r: Route) => {
      late.push(() => r.continue());
    });
    await toTextStep(WITH_REQUEST);
    await expect.poll(() => late.length, { message: msg }).toBe(1);
    await typeText(TEXT_B);
    await late[0]();
    const area = page.locator("[data-s-jd]"),
      swap = page.locator("[data-s-spare]");
    await expect(swap, msg).toHaveText("Use the CRM's text");
    await expect(area, msg).toHaveValue(TEXT_B);
    await swap.click();
    await expect(area, msg).toHaveValue(REQUEST_TEXT_2);
    await expect(swap, msg).toHaveText("Put it back");
    await swap.click();
    await expect(area, msg + " (the typed text is back)").toHaveValue(TEXT_B);
  });

  await step("J35#11", "reloads the page after a reading, then types another text", async () => {
    const msg = "J35: expected: a search nobody changed by hand still gives way to the reading of a newer text";
    await toTextStep(NO_REQUESTS);
    await typeText(TEXT_A);
    await door("search");
    await expect(page.locator("#view").getByText("Alphakw").first(), msg).toBeVisible();
    await expect
      .poll(async () =>
        JSON.stringify(await plant.sql("select value from app_state where key like 'own/%/ui.newneed'"))
      )
      .toContain("Alphakw");
    await page.reload();
    await expect(page.locator("#view").getByText("Alphakw").first(), msg + " (it is there again)").toBeVisible();
    await back();
    await typeText(TEXT_B);
    await door("search");
    await expect(page.locator("#view").getByText("Betakw").first(), msg).toBeVisible();
    await expect(page.locator("#view").getByText("Alphakw"), msg).toHaveCount(0);
  });

  await step("J35#12", "opens Calibration while the people are still being searched", async () => {
    const msg = "J35: expected: nobody is said to match before the search of the database answered";
    await next();
    await expect(page.getByText("Weights drafted with the criteria"), msg + " (whose weights these are)").toBeVisible();
    const late: (() => Promise<void>)[] = [];
    await page.route("**/api/v3/copy/match", async (r: Route) => {
      late.push(() => r.fulfill({ json: { available: true, people: [] } }));
    });
    await page.locator("[data-as-more]").click();
    await page.locator('[data-s-view="calibrate"]').click();
    await expect.poll(() => late.length, { message: msg }).toBe(1);
    await expect(page.locator("[data-cal-wait]"), msg).toBeVisible();
    await expect(page.getByText("One more criterion to weigh"), msg).toHaveCount(0);
    await late[0]();
    await expect.poll(() => late.length, { message: msg + " (asked once more, without a CV)" }).toBe(2);
    await late[1]();
    await expect(page.getByRole("heading", { name: "One more criterion to weigh" }), msg).toBeVisible();
    expect(errs, "J35: expected: no page error on the way").toEqual([]);
  });
  await plant.close();
  await step("J35#13", "edits a job document an older version wrote with titles, lists and to-dos", async () => {
    const msg = "J35: expected: a formatted job document is edited and saved with every block kept";
    const blocks = [
      { id: "job", t: "job", x: "Invented intro of the depot job." },
      { id: "b1", t: "h2", x: "Missions" },
      { id: "b2", t: "ul", x: "Plan the invented loads" },
      { id: "b3", t: "todo", x: "Call the invented depot", c: true },
      { id: "b4", t: "div" },
      { id: "b5", t: "quote", x: "Invented words of the client" },
      { id: "crit", t: "crit" },
      { id: "notes", t: "notes" }
    ];
    const key = keyOf(`${NO_REQUESTS}|Depot planner`),
      stored = async () => (await plant.sql("select value from app_state where key = $1", [key]))[0]?.value?.d?.blocks;
    await page.goto("about:blank");
    await plant.doc("x.needs", [
      { need: "Depot planner", client: NO_REQUESTS, clientTeam: "Data platform", state: "running", mine: true, i: 0 }
    ]);
    await plant.sql("insert into app_state (key, value, updated_by) values ($1, $2::jsonb, 'journey-plant')", [
      key,
      JSON.stringify({ v: 1, d: { blocks, notes: [], files: [] } })
    ]);
    await page.goto("/app/ui/index.html?view=o01-needs");
    await openView(page, "all");
    await page.locator("[data-s-need]").filter({ hasText: "Depot planner" }).first().click();
    await page.locator("[data-s-tab]").filter({ hasText: /Brief/ }).first().click();
    const brief = page.locator("#view [data-s-brief]");
    await expect(brief.getByText("Missions"), msg).toBeVisible();
    /* the best people stand under the text: none for a need nobody searched yet */
    await expect(brief.locator("[data-s-best]"), msg).toContainText("No one yet.");
    await brief.getByText("Plan the invented loads").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" by rail");
    await expect.poll(async () => (await stored())?.[2]?.x, { message: msg }).toBe("Plan the invented loads by rail");
    expect(
      (await stored()).map((b: { t: string }) => b.t),
      msg
    ).toEqual(blocks.map(b => b.t));
    /* "/" offers the blocks, and one can be taken out again from its grip */
    await page.keyboard.press("Enter");
    await page.keyboard.type("/head");
    await expect(page.locator(".ned-sm .ned-si").first(), msg).toContainText("Heading 1");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Profile");
    await expect.poll(async () => (await stored())?.[3], { message: msg }).toMatchObject({ t: "h1", x: "Profile" });
    await brief.locator('.ned-b[data-t="h1"]').hover();
    await brief.locator('.ned-b[data-t="h1"] [data-ned-grip]').click();
    await page.locator('.ned-bm [data-a="del"]').click();
    await expect
      .poll(async () => (await stored()).map((b: { t: string }) => b.t), { message: msg })
      .toEqual(blocks.map(b => b.t));
  });
});
