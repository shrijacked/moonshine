/* Seam: in the demo, every number of a sequence has its people. Each sample sequence's tab says as many as its list shows, and
   its records as many as its Results tab says. Invented data only: the sample agency.
   Run: run/jr.sh <copy> journeys/seams/sample-lists.spec.ts */

import { expect, step, test } from "../lib/journey.ts";

test("lists: a number of a sequence is the length of a list one can open", async ({ page, app }) => {
  expect(typeof app.signIn, "lists: needs the runner part L3 (app.signIn)").toBe("function");
  await app.signIn(page, "R1");
  const figure = async (tab: string) =>
    Number((await page.locator(`[data-sq-tab="${tab}"]`).innerText()).replace(/\D/g, ""));

  for (const [n, id] of ["s1", "s2", "s3", "s4", "s5"].entries())
    await step(`lists#${n + 1}`, `${id}: People and Results show what their tabs count`, async () => {
      await page.goto("/app/ui/index.html?view=o01-sequences&nostore=1");
      await page.locator(`[data-sq-row="${id}"]:visible`).first().click();
      const people = await figure("people"),
        records = await figure("results");
      expect(people, `${id}: it holds people`).toBeGreaterThan(0);
      await page.locator('[data-sq-tab="people"]').click();
      await expect(page.locator("[data-sq-pp]")).toHaveCount(people);
      await page.locator('[data-sq-tab="results"]').click();
      await expect(page.locator("[data-sq-rr]")).toHaveCount(records);
    });

  await step("lists#6", "the queue of the demo lists what its tab counts", async () => {
    /* nothing leaves on a weekend or once the hours are over: the coming Wednesday, in the morning */
    const at = new Date();
    at.setUTCDate(at.getUTCDate() + ((10 - at.getUTCDay()) % 7));
    at.setUTCHours(9, 0, 0, 0);
    await app.clock?.set(at.toISOString());
    await page.goto("/app/ui/index.html?view=o01-sequences&nostore=1");
    await page.locator("[data-sq-queue]").click();
    await expect(page.locator("[data-sq-check]").first()).toBeVisible();
    const today = Number((await page.locator("[data-sq-queue]").innerText()).replace(/\D/g, ""));
    expect(today, "lists: something leaves today").toBeGreaterThan(0);
    expect(await page.locator("[data-sq-check]").count()).toBeGreaterThanOrEqual(today);
  });
});
