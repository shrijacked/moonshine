/* J33: The words a person reads. On the pages' own sample data (?nostore=1), every screen says the role and stage words of the
   settings and the names the settings give the connected services; with none given it says the product's own words and never an outside
   service's name. Then the labels of the Clients, Client, People and Team screens, and the threads of the Inbox: whose each
   one is and which can be answered. It took over drive-words, drive-service-names, drive-small-texts, drive-labels-two,
   drive-small-three, drive-dash-names and drive-inbox-threads of journeys/seed-drives. */
import { test, expect, step } from "../lib/journey.ts";
import { partsOf } from "../lib/typed.ts";
import { crmWord } from "../lib/crm-word.ts";
import { REPO } from "../lib/repo-copy.ts";

export type Page = import("@playwright/test").Page;
export type Locator = import("@playwright/test").Locator;
export type Fixtures = { page: Page; app?: unknown };

const PRODUCT = {
  recruiter: "Recruiter",
  lead: "Team lead",
  stages: ["Sourced", "Selected", "Contacted", "Replied", "Interviewed", "Submitted"],
  search: "people search",
  network: "network",
  email: "e-mail"
};
const GIVEN = {
  recruiter: "Scout",
  lead: "Squad lead",
  stages: ["Found", "Picked", "Written to", "Answered", "Met", "Sent on"],
  search: "Scoutbase",
  network: "Pigeon",
  email: "Inkwell"
};
const SETTINGS = {
  words: { roles: { recruiter: GIVEN.recruiter, lead: GIVEN.lead }, stages: GIVEN.stages },
  connectors: { "people-search": { label: GIVEN.search }, messaging: { label: "Relaybox" }, crm: { label: "CRM" } },
  messaging: {
    channels: [
      { id: "network", label: GIVEN.network },
      { id: "email", label: GIVEN.email }
    ]
  }
};
const SERVICES = [
  "LinkedIn",
  "Outlook",
  "Microsoft",
  "Unipile",
  "Sales Navigator",
  "People Data Labs",
  "Nexus",
  "renidly"
];
/* not a role, a stage or a service the settings name: the paid seat's own name, and sentences that use a plain verb */
const PLAIN = /LinkedIn Recruiter|Recruiter seat|Found by |Contacted (by the firm|in the last)/g;

/** What each screen draws of them on opening; lines of one screen stand together, so it is opened once. at: where, when it is not the screen's own part;
    attr: what a mark with no written words says, in this attribute. */
const SCREENS: {
  q: string;
  says: (w: typeof PRODUCT) => string[];
  at?: string;
  press?: string;
  attr?: "aria-label" | "data-tip" | "data-say-line";
}[] = [
  { q: "view=o01-home", says: w => [w.stages[2], w.stages[3], w.search] },
  { q: "view=o01-home", says: w => [w.recruiter], at: ".side" },
  { q: "view=o01-needs", says: w => [w.stages[3], w.stages[5]] },
  { q: "view=o01-need", says: w => [w.stages[0], w.stages[4]] }, // the funnel
  { q: "view=o01-need&tab=people", says: w => [w.stages[2]] },
  /* the small mark beside a name says which search brought the person, to a screen reader and in its tip */
  { q: "view=o01-need&tab=people", says: w => [w.search], at: "#view .nd-by[role=img]", attr: "aria-label" },
  { q: "view=o01-need&tab=people", says: w => [w.search], at: "#view .nd-by[role=img]", attr: "data-tip" },
  { q: "view=o01-need&tab=searches", says: w => [w.search] },
  /* the sources of the list are told in the tip of its count */
  { q: "view=o01-people", says: w => [w.search], at: "#view [data-pp-sources]", attr: "data-say-line" },
  { q: "view=o01-person", says: w => [w.stages[5], w.network] },
  { q: "view=o01-profile", says: w => [w.stages[3]] },
  { q: "view=o01-searches", says: w => [w.search] },
  { q: "view=o01-criteria", says: () => [] }, // it names no service now; read all the same for a word it must not draw
  { q: "view=o01-search&state=manual", says: w => [w.search] },
  { q: "view=o01-sequences", says: w => [w.stages[3], w.email] },
  { q: "view=o01-inbox", says: w => [w.search] },
  { q: "view=o01-inbox&state=thread", says: w => [w.stages[3]], at: ".ms-over" }, // the person beside it
  { q: "view=o01-team", says: w => [w.lead], at: "[data-ta-rolew]" },
  { q: "view=o01-team", says: w => [w.recruiter], press: "i", at: "[data-tm-roles]" }
];

/** The word whole, not a part of another. */
const whole = (w: string, flags?: string) =>
  new RegExp(`(^|[^A-Za-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z]|$)`, flags);

test("J33: The words a person reads", async ({ page, app }: Fixtures) => {
  test.setTimeout(240_000);
  const { signIn, plant } = partsOf(app);
  await plant.close();
  page.setDefaultTimeout(15_000); // a missing button names its step at once, not at the end of the test
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const open = async (query: string) => {
    await page.goto(`/app/ui/index.html?${query}&nostore=1&nopdl=1`);
    await expect(page.locator("#view .scr"), `J33: expected: the page of ${query} draws`).toBeVisible();
  };
  const word = crmWord(REPO);
  const names = [...SERVICES, word[0].toUpperCase() + word.slice(1), word.toUpperCase()];
  /** Every screen says its words of `say` and none of `never`. */
  const readScreens = async (say: typeof PRODUCT, never: string[]) => {
    let here = "";
    for (const s of SCREENS) {
      if (s.q !== here) await open(s.q);
      here = s.q;
      if (s.press) await page.keyboard.press(s.press);
      const place = page.locator(s.at ?? "#view");
      const attr = s.attr;
      const read = async () =>
        attr
          ? await place.evaluateAll((es, a) => es.map(e => e.getAttribute(a) ?? ""), attr)
          : await place.allInnerTexts();
      for (const w of s.says(say))
        await expect
          .poll(async () => (await read()).join(" | "), { message: `J33: expected: ${s.q} says "${w}"` })
          .toMatch(whole(w, "i"));
      const text = (await page.locator("body").innerText()).replace(PLAIN, "");
      const wrong = never.filter(w => whole(w).test(text));
      expect(wrong, `J33: expected: ${s.q} draws no replaced word and no outside name (it draws ${wrong})`).toEqual([]);
    }
  };
  const settings = "**/api/v3/boot/app";

  await signIn(page, "R1");

  await step("J33#1", async () => {
    await page.route(settings, r => r.fulfill({ json: SETTINGS }));
    await readScreens(GIVEN, [PRODUCT.recruiter, PRODUCT.lead, ...PRODUCT.stages, ...names]);
    await page.unroute(settings);
  });

  await step("J33#2", async () => {
    await page.route(settings, r => r.fulfill({ json: { connectors: {}, messaging: { channels: [] } } }));
    await readScreens(PRODUCT, names);
    await page.unroute(settings);
  });

  await step("J33#3", async () => {
    const msg = "J33: expected: the label a person reads";
    // the Clients list: the count of its clients
    await open("view=o01-clients");
    await expect(page.locator("[data-cls-total]"), msg).toHaveText(/^\s*\d[\d,]*/);
    // a client nobody holds: plain words, the name asked for, and the way back
    for (const [q, said] of [
      ["view=o01-client", /not found/i],
      ["view=o01-client&client=Sorrelune+Systems", /This client was not found.*Sorrelune Systems/s]
    ]) {
      await open(`${q}`);
      const none = page.locator("[data-cl2-state='missing']");
      await expect(none, msg).toContainText(said);
      await expect(none, msg).not.toContainText(/\bcopy\b|address/i);
      await none.locator("[data-cl2-toclients]").click();
      await expect(page.locator("#view .cls"), `${msg} (Back to Clients)`).toBeVisible();
    }
    // a client: since when, and its number in the CRM its contacts come from
    await open("view=o01-client&client=Brivane+Group");
    const about = page.locator('#view [data-cl2-card="about"]');
    await expect(about, msg).toContainText("Client since");
    await expect(about.locator('[data-cl2-set="since"]'), msg).toHaveText(/^\s*\d{4}\s*$/);
    await expect(about, msg).toContainText(/CRM\s*client-brivane/);
    // Home warns of an account of the team that stopped, and says whose
    await open("view=o01-home");
    await page.locator("[data-hm-connections]").click();
    await expect(page.locator("[data-hm-signedout]").first(), msg).toContainText("Signed out");
    await page.keyboard.press("Escape");
    // Members: the sends nobody counted yet are marked as a sample
    await open("view=o01-team");
    /* the mark stands beside the week's figures */
    await expect(page.locator("[data-tm-figures]").filter({ hasText: "sample" }).first(), msg).toBeVisible();
    // People, whose lines cut a long name: the name carries itself whole in its tip
    await open("view=o01-people");
    const cut = page.locator("#view .pp .ms-open");
    await expect(cut.first(), msg).toBeVisible();
    expect(
      await cut.evaluateAll(es => es.map(e => e.textContent).filter((n, i) => n !== es[i].getAttribute("data-tip"))),
      `${msg} (the names with no tip)`
    ).toEqual([]);
  });

  await step("J33#4", async () => {
    const msg = "J33: expected: every column of a list has its own label, with one column less and with every column";
    for (const [name, at] of [
      ["Clients", ".cls"],
      ["People", ".pp"]
    ]) {
      await open(`view=o01-${name.toLowerCase()}`);
      const list = page.locator(`#view ${at}`);
      const named = async () => {
        const heads = list.locator("thead th").filter({ hasNot: page.getByRole("checkbox") });
        await expect(heads.first(), msg).toBeVisible();
        /* the last head of a list may be the button that adds a column: it is named, and it is no column */
        const data = heads.filter({ hasNot: page.locator("[data-mt-add-col]") });
        const words = (await data.allInnerTexts()).map(t => t.trim());
        expect(words.length, `${msg} (${name})`).toBeGreaterThan(1);
        expect(
          words.filter(t => !t),
          `${msg} (${name}: a column with no label)`
        ).toEqual([]);
        return words.length;
      };
      const shown = await named();
      /* two tables stand in the app: the new one switches each column, the older one ticks it and has "Show all" */
      const drawnNew = await page.locator("[data-mt-columns]").count();
      await page.locator(drawnNew ? "[data-mt-columns]" : '[data-t-menu="cols"]').click();
      const hidden = page.locator('[data-mt-switch][aria-checked="false"]');
      await page
        .locator(drawnNew ? '[data-mt-switch][aria-checked="true"]' : "[data-t-ci] input:checked")
        .first()
        .click();
      await expect.poll(named, { message: `${msg} (${name}: one column less)` }).toBe(shown - 1);
      if (drawnNew) while (await hidden.count()) await hidden.first().click();
      else await page.locator("[data-t-colall]").click();
      await expect.poll(named, { message: `${msg} (${name}: every column)` }).toBeGreaterThanOrEqual(shown);
    }
  });

  // the Inbox: the sample person of the open thread also has a thread a colleague holds
  const own = page.locator("[data-ib-conversation]"); // the conversation in the middle
  const beside = page.locator(".ib-beside"); // the one read beside it
  const threads = page.locator("[data-ib-list] [data-s-th]");
  /** the list under another turn: Mine, Team (a colleague holds it), Waiting, Done */
  const turn = (id: "me" | "col" | "cand") => page.locator(`[data-s-turn="${id}"]`).click();
  /** the lines of the list that are the open person's */
  const theirs = async () => threads.filter({ hasText: (await own.locator("[data-ib-name]").innerText()).trim() });
  /** the thread of the page's address, with the panel of the person it opens on closed */
  const openThread = async () => {
    await open("view=o01-inbox&state=thread");
    await expect(page.locator(".ms-over")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator(".ms-over")).toHaveCount(0);
  };

  await step("J33#5", async () => {
    const msg = "J33: expected: the colleague's thread is read beside my own, and only mine can be answered";
    await openThread();
    const lines = await theirs();
    /* my own line, then the colleague's under Team: each with its channel, need and holder */
    for (const held of ["me", "colleague"]) {
      if (held === "colleague") await turn("col");
      await expect(lines, msg).toHaveCount(1);
      for (const part of [".ib-av .ms-sign", "[data-ib-need]", `[data-held="${held}"]`])
        await expect(lines.locator(part), `${msg} (its channel, need and holder)`).toHaveCount(1);
    }
    await openThread();
    await expect(own.locator('[data-ib-by="colleague"]'), msg).toHaveCount(0);
    await own.locator("[data-ib-more]").click();
    await page.locator("[data-ib-with]").click();
    await expect(beside, msg).toContainText("thread");
    await expect(beside.locator('[data-ib-by="colleague"]'), msg).not.toHaveCount(0);
    await expect(beside.locator("textarea"), msg).toHaveCount(0);
    await expect(own.locator("textarea"), msg).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(beside, msg).toHaveCount(0);
    // on a narrow window too it lies over the page, and closing it gives the list back
    await page.setViewportSize({ width: 1280, height: 800 });
    await open("view=o01-inbox&state=beside");
    await expect(beside, msg).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(beside, msg).toHaveCount(0);
    await expect(page.locator("[data-ib-list]"), msg).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await step("J33#6", async () => {
    const msg = "J33: expected: my own thread with the person, empty, on the channel I picked";
    await openThread();
    const lines = await theirs();
    await turn("col");
    await lines.first().click();
    await expect(own.locator(".ib-ro"), `${msg} (a colleague's: ask them, no reply box)`).toContainText("ask them");
    await expect(own.locator("textarea"), msg).toHaveCount(0);
    await own.locator("[data-s-nt]").click();
    await page.locator('[data-s-ntch="ol"]').click();
    await page.locator("[data-s-ntok]").click();
    await expect(page.locator("[data-ib-list] [data-s-th][data-selected]"), msg).toHaveCount(1);
    await expect(own.locator("[data-ib-new]"), msg).toHaveCount(1);
    await expect(own.locator("textarea"), msg).toHaveCount(1);
    await expect(own.locator("[data-ib-by-channel]"), msg).toContainText(/e-mail|outlook/i);
    await own.locator("[data-ib-more]").click();
    await expect(page.locator("[data-ib-with]"), `${msg} (all three: this one and the two others)`).toHaveCount(2);
    await page.keyboard.press("Escape");
  });

  await step("J33#7", async () => {
    const msg = "J33: expected: only the threads that colleague holds, and one click brings the rest back";
    /* "Waiting" holds lines of both: mine and the colleague's */
    await turn("cand");
    const every = await threads.count();
    await page.locator('[data-ib-filter="all"]').click();
    await page.locator('[data-ib-filter="own"]').click();
    await page.locator('[role="option"]').filter({ hasText: "Camille Rostavane" }).click();
    await expect(threads, msg).not.toHaveCount(every);
    const held = threads.locator("[data-held]");
    await expect(held, msg).not.toHaveCount(0);
    await expect(held.and(page.locator(':not([data-held="colleague"])')), msg).toHaveCount(0);
    await expect(
      page.locator("[data-ib-list] [data-s-th][data-selected]"),
      `${msg} (the conversation shown is one of them)`
    ).toHaveCount(1);
    await page.locator("[data-s-clear]").click();
    await expect(page.locator("[data-s-clear]"), msg).toHaveCount(0);
    await expect(threads, msg).toHaveCount(every);
    expect(errs, "J33: expected: no page error on the way").toEqual([]);
  });
});
