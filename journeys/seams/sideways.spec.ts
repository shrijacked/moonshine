/* Seam: every screen and the window it stands in. No page is wider than the window, on a phone, a turned phone and a small
   laptop, with names longer than anyone would choose. A strip that scrolls inside the page (tabs, a table, a row of filters) is
   not the page: what is measured is the window, the screen and every part that scrolls up and down.
   Every name and text here is invented.
   Run: run/jr.sh <copy> journeys/seams/sideways.spec.ts */

import { test, expect, step } from "../lib/journey.ts";

const NEED = "Senior contract, claims and variations manager for the northern high voltage grid programme";
const CLIENT = "Northern Interconnection and Distribution Holding of the Low Countries";
const PERSON = "Maximiliana-Alexandra Vandenbroucke-Peeterssens de la Fontaine";
const JOB = "Lead contract manager for substations, cables and overhead lines at Brivanewexfordshire Engineering";

const VIEWS = [
  "o01-home",
  "o01-needs",
  "o01-need&tab=people",
  "o01-need&tab=brief",
  "o01-need&tab=searches",
  "o01-need&tab=assessment",
  "o01-need&tab=notes",
  "o01-newneed",
  "o01-search",
  "o01-searches",
  "o01-people",
  "o01-person&p=0",
  "o01-profile",
  "o01-criteria",
  "o01-sequences",
  "o01-sequences&state=open",
  "o01-inbox",
  "o01-inbox&state=thread",
  "o01-clients",
  `o01-client&client=${encodeURIComponent(CLIENT)}`,
  "o01-connections",
  "o01-connections&tab=account",
  "o01-team",
  "o01-team&tab=rules"
];
const SIZES = [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1280, height: 720 }
];

/** The parts of the page that are wider than they are shown, each with the widest thing that sticks out of it. */
function wide() {
  const name = (e: Element) =>
    `${e.tagName.toLowerCase()}.${[...e.classList].filter(c => !/^x|astryx/.test(c)).join(".")}`;
  const panes = [...document.querySelectorAll<HTMLElement>("html, body, .main, .scr, .scr *")].filter(e => {
    if (e.matches("html, body, .main, .scr")) return true;
    if (e.matches(".mt-scroll")) return false; /* a table scrolls inside its own box, to read its columns */
    const s = getComputedStyle(e);
    return /auto|scroll/.test(s.overflowY) && e.clientHeight > innerHeight * 0.4 && e.clientWidth > innerWidth * 0.4;
  });
  const out: string[] = [];
  for (const pane of panes) {
    if (pane.scrollWidth <= pane.clientWidth + 1) continue;
    const edge = pane.getBoundingClientRect().left + pane.clientWidth;
    /* what sticks out on its own: not a thing that scrolls or is cut inside a box of the pane */
    const boxed = (e: Element) => {
      for (let a = e.parentElement; a && a !== pane; a = a.parentElement)
        if (getComputedStyle(a).overflowX !== "visible") return true;
      return false;
    };
    const over = [...pane.querySelectorAll("*")].filter(e => e.getBoundingClientRect().right > edge + 1 && !boxed(e));
    /* the deepest box that, taken away, gives the pane its width back */
    const path: string[] = [];
    let node: Element = pane;
    for (;;) {
      const next = [...node.children].find(child => {
        if (!(child instanceof HTMLElement || child instanceof SVGElement)) return false;
        const before = child.style.display;
        child.style.display = "none";
        const fits = pane.scrollWidth <= pane.clientWidth + 1;
        child.style.display = before;
        return fits;
      });
      if (!next) break;
      node = next;
      path.push(`${name(next)}=${Math.round(next.getBoundingClientRect().width)}`);
    }
    out.push(
      `${name(pane)} ${pane.scrollWidth} in ${pane.clientWidth}: ${path.slice(-5).join(" > ") || over.slice(-4).map(name).join(", ")}`
    );
  }
  return out;
}

/** Waits for what moves to stand still: a part that comes in from the side stands out of the page until then. */
const still = () =>
  Promise.all(
    document
      .getAnimations()
      .filter(a => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity)
      .map(a => a.finished.catch(() => null))
  ).then(() => undefined);

test("sideways: no screen is wider than its window", async ({ page, app, plant }) => {
  test.setTimeout(420_000);
  expect(typeof app.signIn, "sideways: needs the runner part L3 (app.signIn)").toBe("function");
  await plant.doc("x.needs", [
    {
      need: NEED,
      client: CLIENT,
      clientTeam: "Procurement and contract management for the northern region",
      state: "open",
      mine: true,
      i: 0,
      people: ["id:long-1"],
      added: [{ id: "id:long-1", s: 1, at: "2026-12-20T07:00:00Z" }]
    }
  ]);
  await plant.data({
    invented: true,
    people: [
      {
        id: "long-1",
        name: PERSON,
        firstName: "Maximiliana-Alexandra",
        lastName: "Vandenbroucke-Peeterssens",
        headline: JOB,
        location: "Sint-Katelijne-Waver, Antwerp Province, Belgium",
        stage: "Selected",
        kept: true,
        email: "maximiliana.alexandra.vandenbroucke-peeterssens@example.test",
        positions: [{ title: JOB, company: CLIENT, from: 2021, to: "now", description: JOB }]
      }
    ]
  });
  await plant.doc("x.inbox", {
    c: {
      "t-long-1": {
        who: "id:long-1",
        mode: "real",
        ch: "msg",
        need: 0,
        own: 0,
        unread: true,
        status: "waiting",
        added: true,
        person: 0,
        replies: [],
        msgs: [{ by: "them", day: "21 December", at: "17:40", t: `${JOB}. ${JOB}.` }]
      }
    }
  });
  await plant.doc("x.sequences", {
    list: [
      {
        id: "long",
        name: `${NEED}, first touch and two follow ups`,
        need: 0,
        own: [0],
        state: "paused",
        people: 1,
        sent: 0,
        replied: 0,
        real: true,
        steps: [{ ch: "msg", d: 0, b: "Hello {first}, these are invented words." }]
      }
    ],
    enrolled: { long: ["long-1"] },
    runs: { long: {} },
    tests: []
  });
  await app.signIn(page, "R1");

  await step("sideways#1", "opens every screen at each size and measures it", async () => {
    const found: string[] = [];
    /* a window for each size, all at the same time */
    await Promise.all(
      SIZES.map(async size => {
        const sized = await page.context().newPage();
        await sized.setViewportSize(size);
        for (const view of VIEWS) {
          await sized.goto(`/app/ui/index.html?view=${view}`);
          await expect(sized.locator("#view .scr"), `sideways: ${view} draws`).toBeVisible();
          await sized.waitForTimeout(350);
          await sized.evaluate(still);
          for (const line of await sized.evaluate(wide)) found.push(`${size.width}x${size.height} ${view}: ${line}`);
        }
        await sized.close();
      })
    );
    expect(found.length, `sideways: screens wider than their window\n${found.join("\n")}`).toBe(0);
  });
});
