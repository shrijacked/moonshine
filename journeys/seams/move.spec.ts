/* Seam: the person panel and the full page are one thing (ui/person/move.ts). Back goes to where one came from, the move never shows
   the two side by side mixed, and with reduced motion there is no move. Invented data only: the sample agency.
   Run: run/jr.sh <copy> journeys/seams/move.spec.ts */

import { expect, step, test } from "../lib/journey.ts";

// this file is about movement, which the other click tests go without (playwright.config.ts)
test.use({ contextOptions: { reducedMotion: "no-preference" } });

test("move: the panel grows into the page and Back returns to it", async ({ page, app }) => {
  expect(typeof app.signIn, "move: needs the runner part L3 (app.signIn)").toBe("function");
  await app.signIn(page, "R1");
  const panel = page.locator("aside.pp-side"),
    full = page.locator("#view .ms-screen.pg"),
    back = page.locator(".pg-h").getByRole("button", { name: "People", exact: true });

  await step("move#1", "Back from the page a panel grew into is that panel again", async () => {
    await page.goto("/app/ui/index.html?view=o01-people");
    await page.locator("#view [data-t-row] .ms-open").first().click();
    const name = await panel.getAttribute("aria-label");
    await panel.getByRole("button", { name: "Full profile" }).click();
    await expect(full).toBeVisible();
    await expect(panel, "move: the panel is gone").toHaveCount(0);
    await back.click();
    await expect(panel).toBeVisible();
    /* it stays: it is not a stop on the way to the line */
    await page.waitForTimeout(1500);
    await expect(panel, "move: Back is the panel of the same person").toHaveAttribute("aria-label", name ?? "");
    await expect(full).toHaveCount(0);
  });

  await step("move#2", "Back from a page opened by its link is the list, with no panel", async () => {
    await page.goto("/app/ui/index.html?view=o01-person&p=sample-1");
    await back.click();
    await expect(page.locator("#view [data-t-row]").first()).toBeVisible();
    await page.waitForTimeout(600);
    await expect(panel, "move: no panel opens by itself").toHaveCount(0);
  });

  await step("move#3", "with reduced motion nothing moves", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/app/ui/index.html?view=o01-people");
    await page.evaluate(() => {
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = change => {
        document.body.dataset.moved = "1";
        return start(change);
      };
    });
    await page.locator("#view [data-t-row] .ms-open").first().click();
    await panel.getByRole("button", { name: "Full profile" }).click();
    await expect(full).toBeVisible();
    await back.click();
    await expect(panel).toBeVisible();
    await expect(page.locator("body"), "move: no transition was started").not.toHaveAttribute("data-moved", "1");
  });
});
