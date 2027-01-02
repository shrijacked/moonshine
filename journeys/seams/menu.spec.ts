/* Seam: the menu and the move between its pages (_kit/react/glide.ts and travel.ts). Every pair of entries is pressed and every
   frame of the 400 ms after it is read: never two pages lie on each other, the marker stays between where it was and where it
   goes, nothing moves afterwards, and the new page starts in under 100 ms (200 ms on a processor 4 times slower). Invented data.
   Run: run/jr.sh <copy> journeys/seams/menu.spec.ts */

import type { Page } from "@playwright/test";
import { test, expect, step } from "../lib/journey.ts";

// this file is about movement, which the other click tests go without (playwright.config.ts)
test.use({ contextOptions: { reducedMotion: "no-preference" } });

const ENTRIES = ["o01-home", "o01-needs", "o01-people", "o01-sequences", "o01-inbox", "o01-clients"];
type Frame = { t: number; y: number; x: number; two: boolean; shade: number; here: string; drawn: boolean };

const entry = (page: Page, go: string) => page.locator(`#side nav [data-go="${go}"]`);

/** reads every frame for 400 ms from the next press of the pointer */
const record = (page: Page) =>
  page.evaluate(() => {
    const frames: Frame[] = [];
    Reflect.set(window, "frames_", frames);
    addEventListener(
      "pointerdown",
      () => {
        const start = performance.now();
        const read = () => {
          const mark = document.querySelector("#side nav .gl-mark"),
            r = mark?.getBoundingClientRect(),
            view = document.getElementById("view");
          /* one page at a time: no picture of the page left, so nothing can lie over the new one */
          const two = document
            .getAnimations()
            .some(x => String(Reflect.get(x.effect ?? {}, "pseudoElement") ?? "").includes("view-transition"));
          frames.push({
            t: performance.now() - start,
            x: r?.x ?? 0,
            y: r?.y ?? 0,
            two,
            shade: view ? Number(getComputedStyle(view).opacity) : 0,
            here: document.body.dataset.cur ?? "",
            drawn: (document.querySelector<HTMLElement>("#view .scr")?.innerText.trim().length ?? 0) > 20
          });
          if (performance.now() - start < 400) requestAnimationFrame(read);
        };
        requestAnimationFrame(read);
      },
      { once: true, capture: true }
    );
  });

const entries = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("#side nav a")].map(e => Math.round(e.getBoundingClientRect().y)).join()
  );

/** where the things of the page stand */
const places = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("#view .ms-head, #view .ms-head *, #view [data-t-row], #view [data-s-need]")]
      .slice(0, 60)
      .map(e => {
        const r = e.getBoundingClientRect();
        return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}`;
      })
      .join(" ")
  );

async function pairs(page: Page, limit: number, all: boolean) {
  const bad: string[] = [],
    times: number[] = [];
  const list = ENTRIES.flatMap(a => ENTRIES.filter(b => b !== a).map(b => [a, b]));
  for (const [from, to] of all ? list : list.filter((_, i) => i % 5 === 0)) {
    const say = (what: string) => bad.push(`${from} > ${to}: ${what}`);
    await entry(page, from).click();
    const stood = await entries(page);
    await entry(page, to).hover();
    if (stood !== (await entries(page))) say("the pointer moved the entries of the menu");
    await expect(page.locator("body")).toHaveAttribute("data-cur", from);
    await page.waitForTimeout(450);
    await record(page);
    await entry(page, to).click();
    await page.waitForTimeout(500);
    const frames: Frame[] = await page.evaluate(() => Reflect.get(window, "frames_")),
      first = frames.find(f => f.here === to),
      end = frames.at(-1),
      start = frames[0];
    if (!first || !end || !start) {
      say("the new page never came");
      continue;
    }
    times.push(first.t);
    if (first.t > limit) say(`the new page started after ${Math.round(first.t)} ms`);
    for (const f of frames) {
      if (!f.drawn) say(`a frame with no page at ${Math.round(f.t)} ms`);
      if (f.two) say(`two pages at once at ${Math.round(f.t)} ms`);
      if (f.t > first.t + 200 && f.shade < 1) say(`the new page not whole at ${Math.round(f.t)} ms`);
      const lo = Math.min(start.y, end.y) - 3,
        hi = Math.max(start.y, end.y) + 3;
      if (f.y < lo || f.y > hi)
        say(
          `the marker left its way at ${Math.round(f.t)} ms (${Math.round(f.y)} of ${Math.round(lo)} to ${Math.round(hi)})`
        );
    }
    const then = await places(page);
    await page.waitForTimeout(400);
    if (then !== (await places(page))) say("something moved after the last frame");
  }
  return { bad, times };
}

test("menu: the marker glides and the the next page comes, at once", async ({ page, app, plant }) => {
  test.setTimeout(600_000);
  expect(typeof app.signIn, "menu: needs the runner part L3 (app.signIn)").toBe("function");
  await page.setViewportSize({ width: 1280, height: 800 });
  await app.signIn(page, "R1");
  await page.goto("/app/ui/index.html?view=o01-home");
  await page.waitForTimeout(2500);

  await step("menu#1", "all 30 pairs of entries, frame by frame", async () => {
    const { bad } = await pairs(page, 100, true);
    expect(bad.length, `menu: the move\n${bad.join("\n")}`).toBe(0);
  });

  await step("menu#2", "three entries pressed quickly: the last one wins", async () => {
    for (const go of ["o01-needs", "o01-inbox", "o01-clients"]) await entry(page, go).click();
    await expect(page.locator("body")).toHaveAttribute("data-cur", "o01-clients");
    await page.waitForTimeout(400);
    await expect(page.locator("body")).toHaveAttribute("data-cur", "o01-clients");
    await expect(entry(page, "o01-clients")).toHaveAttribute("aria-current", "page");
  });

  await step("menu#3", "with 1,000 people, and on a processor 4 times slower", async () => {
    await plant.data({
      invented: true,
      people: Array.from({ length: 1000 }, (_, i) => ({
        id: `many-${i}`,
        name: `Invented Person ${i}`,
        headline: "Invented planner",
        location: "Ghent",
        stage: "Sourced",
        kept: true
      }))
    });
    await page.goto("/app/ui/index.html?view=o01-home");
    await page.waitForTimeout(3000);
    const many = await pairs(page, 100, false);
    expect(many.bad.length, `menu: with 1,000 people\n${many.bad.join("\n")}`).toBe(0);
    const cpu = await page.context().newCDPSession(page);
    await cpu.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const slow = await pairs(page, 200, false);
    await cpu.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    expect(slow.bad.length, `menu: 4 times slower\n${slow.bad.join("\n")}`).toBe(0);
  });

  await step("menu#4", "with reduced motion nothing moves", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await entry(page, "o01-needs").click();
    expect(await page.evaluate(() => document.getAnimations().filter(a => a.playState === "running").length)).toBe(0);
  });
});
