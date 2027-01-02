/* Seam: Home's funnel and the clients of the needs it counts. Four clients are named over it, on a phone and on a desk: each stands
   apart from the others, inside the funnel, with its colour. Invented data only.
   Run: node journeys/run.ts journeys/seams/funnel-names.spec.ts */

import { expect, step, test } from "../lib/journey.ts";
import { partsOf } from "../lib/typed.ts";

const CLIENTS = ["Brivane Group", "Helix Biologics", "Northvale Grid", "Fresco Market Group"];

test("funnel-names: four clients over Home's funnel stand apart", async ({ page, app }) => {
  const { signIn, plant } = partsOf(app);
  const people: { id: string; name: string; headline: string }[] = plant.roster().people.slice(0, 4);
  await plant.data({ people: people.map(p => ({ id: p.id, name: p.name, headline: p.headline, kept: true })) });
  await plant.doc(
    "x.needs",
    CLIENTS.map((client, i) => ({
      need: `Data engineer ${i + 1}`,
      client,
      state: "running",
      mine: true,
      i,
      steps: { [people[i].id]: 1 }
    }))
  );
  await signIn(page, "R1");

  for (const [n, width] of [390, 1440].entries())
    await step(`funnel-names#${n + 1}`, `at ${width} px no name runs into another`, async () => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/app/ui/index.html?view=o01-home");
      const names = page.locator(".funnel [data-hm-client]");
      await expect(names, "funnel-names: the four clients are named").toHaveCount(CLIENTS.length);
      const wrong = await page.locator(".funnel .lk").evaluate(lk => {
        const tile = lk.closest(".funnel")?.getBoundingClientRect() ?? new DOMRect();
        const all = [...lk.querySelectorAll("[data-hm-client]")].map(el => {
          const words = document.createRange();
          words.selectNodeContents(el);
          return {
            name: el.textContent ?? "",
            dot: el.querySelector("i")?.getBoundingClientRect().width ?? 0,
            r: words.getBoundingClientRect()
          };
        });
        return all.flatMap((a, i) => [
          ...(a.dot < 6 ? [`${a.name}: no colour`] : []),
          ...(a.r.left < tile.left || a.r.right > tile.right ? [`${a.name}: outside the funnel`] : []),
          ...all
            .slice(i + 1)
            .filter(b => a.r.right > b.r.left && b.r.right > a.r.left && a.r.bottom > b.r.top && b.r.bottom > a.r.top)
            .map(b => `${a.name} runs into ${b.name}`)
        ]);
      });
      expect(wrong, `funnel-names: at ${width} px`).toEqual([]);
      const below = await page
        .locator(".funnel")
        .evaluate(
          card =>
            Math.max(...[...card.querySelectorAll(".fz *")].map(el => el.getBoundingClientRect().bottom)) -
            card.getBoundingClientRect().bottom
        );
      expect(below, `funnel-names: at ${width} px the words under the funnel stay in its card`).toBeLessThanOrEqual(0);
    });
});
