/* Seam: Home and the person who chooses another line of "Waiting for you". One movement, measured on every frame: no line
   leaves its path, the card keeps its height, the pale ground never blinks, the last press wins and what was begun stays.
   Every name and text here is invented.
   Run: run/jr.sh <copy> journeys/seams/waiting-move.spec.ts */

import { test, expect, step } from "../lib/journey.ts";

// this file is about movement, which the other click tests go without (playwright.config.ts)
test.use({ contextOptions: { reducedMotion: "no-preference" } });

const NAMES = ["Ilse Marvent", "Tobin Ashgrove", "Noor Halvik"];
type Frame = { card: number; ground: number; tops: number[] };

/** every frame of the half second after a press on a line */
function sample(n: number) {
  return new Promise<Frame[]>(done => {
    const card = document.querySelector("[data-hm-tile=tn]"),
      lines = [...document.querySelectorAll("[data-hm-reply] .r6")],
      seen: Frame[] = [],
      read = () => ({
        card: card?.getBoundingClientRect().height ?? 0,
        ground: Number(getComputedStyle(document.querySelector("[data-hm-turn] .gl-mark") ?? document.body).opacity),
        tops: lines.map(l => l.getBoundingClientRect().top)
      }),
      t0 = performance.now(),
      tick = () => {
        seen.push(read());
        if (performance.now() - t0 < 500) requestAnimationFrame(tick);
        else done(seen);
      };
    seen.push(read());
    lines[n]?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse", button: 0 }));
    requestAnimationFrame(tick);
  });
}

test("waiting: another line opens in one movement", async ({ page, app, plant }) => {
  await plant.doc("x.needs", [
    {
      need: "Cable layer",
      client: "Quessmoor Labs",
      state: "open",
      mine: true,
      i: 0,
      people: NAMES.map((_, k) => `id:w-${k}`),
      added: NAMES.map((_, k) => ({ id: `id:w-${k}`, s: 1, at: "2026-12-20T07:00:00Z" }))
    }
  ]);
  await plant.data({
    invented: true,
    people: NAMES.map((name, k) => ({
      id: `w-${k}`,
      name,
      firstName: name.split(" ")[0],
      lastName: name.split(" ")[1],
      headline: "Cable layer for substations",
      location: "Antwerp, Belgium",
      stage: "Selected",
      kept: true
    }))
  });
  await plant.doc("x.inbox", {
    c: Object.fromEntries(
      NAMES.map((_, k) => [
        `t-w-${k}`,
        {
          who: `id:w-${k}`,
          mode: "real",
          ch: "msg",
          need: 0,
          own: 0,
          unread: true,
          status: "waiting",
          added: true,
          person: k,
          replies: [],
          msgs: [{ by: "them", day: `2${k} December`, at: "10:00", t: "Is the role still open, and where is it?" }]
        }
      ])
    )
  });
  await app.signIn(page, "R1");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/app/ui/index.html?view=o01-home");
  const lines = page.locator("[data-hm-reply]"),
    open = page.locator("[data-hm-reply].op");
  await expect(lines).toHaveCount(3);
  await page.waitForTimeout(600);

  await step("waiting#1", "chooses the third line: every frame is on the way", async () => {
    await open.locator("textarea").fill("Words begun here");
    const seen = await page.evaluate(sample, 2);
    const heights = seen.map(f => f.card);
    expect(Math.max(...heights) - Math.min(...heights), "waiting: the card keeps its height").toBeLessThan(1);
    expect(Math.min(...seen.map(f => f.ground)), "waiting: the ground never blinks").toBe(1);
    const last = seen[seen.length - 1];
    last.tops.forEach((end, i) => {
      const path = seen.map(f => f.tops[i]),
        start = path[0],
        way = Math.sign(end - start);
      for (let k = 1; k < path.length; k++) {
        expect((path[k] - path[k - 1]) * way, `waiting: line ${i + 1} never turns back`).toBeGreaterThan(-1);
        expect((path[k] - start) * (path[k] - end), `waiting: line ${i + 1} stays on its path`).toBeLessThan(2);
      }
    });
    const between = seen.some(f =>
      f.tops.some((y, i) => Math.abs(y - seen[0].tops[i]) > 2 && Math.abs(y - last.tops[i]) > 2)
    );
    expect(between, "waiting: the lines travel, they do not jump").toBe(true);
    await expect(open).toHaveText(new RegExp(NAMES[2].split(" ")[0]));
    await expect(page.locator("[data-hm-turn] .ex.gone")).toHaveCount(0);
  });

  await step("waiting#2", "presses three lines quickly and comes back to the first", async () => {
    for (const n of [1, 2, 0]) await lines.nth(n).locator(".r6").click();
    await expect(open).toHaveCount(1);
    await expect(open).toHaveAttribute("data-hm-reply", (await lines.nth(0).getAttribute("data-hm-reply")) ?? "");
    await expect(open.locator("textarea"), "waiting: what was begun is still there").toHaveValue("Words begun here");
    await expect(page.locator("[data-hm-turn] .ex.gone")).toHaveCount(0);
  });

  await step("waiting#3", "has motion turned down: the line is in its place at once", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const seen = await page.evaluate(sample, 2);
    expect(seen[1].tops, "waiting: nothing moves").toEqual(seen[seen.length - 1].tops);
  });
});
