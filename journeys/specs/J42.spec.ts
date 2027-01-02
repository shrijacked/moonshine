/* J42: a link opens what it names, and Back closes what lies over the page. Steps 1 to 4 on the page's own sample, at the width of a phone;
   step 5 signed in, two invented needs of a client the CRM does not know. No service is asked. */
import { expect, step, test } from "../lib/journey.ts";
import { partsOf } from "../lib/typed.ts";

const HOME = "/app/ui/index.html";
const CLIENT = "Brivane Group"; // sample/invented-names.json

type Page = import("@playwright/test").Page;

test("J42: Links and Back", async ({ page, app }: { page: Page; app?: unknown }) => {
  const { signIn, plant } = partsOf(app);
  page.setDefaultTimeout(10_000);
  const errs: string[] = [];
  page.on("pageerror", e => errs.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });

  const view = page.locator("#view"),
    side = page.locator(".ms-side, .ms-panel"),
    at = (name: string) => page.evaluate(n => new URLSearchParams(location.search).get(n), name),
    open = async (query: string) => {
      await page.goto(`${HOME}?${query}&nostore=1`);
      await expect(view.locator(".scr"), `J42: expected: the page of ${query} draws`).toBeVisible();
    },
    press = async (place: string) => page.locator(`.o01bb [data-go=${place}]`).click();

  await step("J42#1", async () => {
    await open("view=o01-home");
    const shown = await view.locator(".scr").boundingBox(),
      bar = await page.locator(".o01bb").boundingBox();
    expect(
      shown && bar && shown.y + shown.height <= bar.y + 1,
      "J42: expected: the page ends above the bottom bar, so its last line can be read"
    ).toBe(true);
    await press("o01-people");
    /* the list draws again while the people are read: a click in that moment is lost, so it is made again */
    await expect(async () => {
      await view.locator(".ms-open").first().click();
      await expect(side, "J42: expected: a person opens over the list").toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 10_000 });
    await page.goBack();
    await expect(side, "J42: expected: Back closes the person").toHaveCount(0);
    expect(await at("view"), "J42: expected: and stays on People").toBe("o01-people");
    /* closed by its own button, it leaves no step behind */
    await view.locator(".ms-open").first().click();
    await side.locator("[data-ms-close]").click();
    await expect(side).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => history.state?.over ?? false)).toBe(false);
    await page.goBack();
    await expect.poll(() => at("view"), "J42: expected: the next Back leaves People").toBe("o01-home");
    await open("view=o01-need&tab=people");
    const card = view.locator(".ms-tcard", { has: page.locator("[data-s-gate=likely]") }).first(),
      name = await card.locator(".ms-open").boundingBox();
    expect(name?.width, "J42: expected: the words of a must-have leave the name its room").toBeGreaterThan(60);
    /* on a small laptop: the people start high, and somebody who is out still reads, the reason first */
    const out = "J42: expected: the must-have a person fails is named, in words that read";
    await page.setViewportSize({ width: 1366, height: 768 });
    /* in the table the criterion's own mark says it, with the must-have and the answer in words in its name and its tip */
    const lines = view.locator("tbody tr"),
      failed = lines.filter({ has: page.getByRole("img", { name: "5 years contract or claim: No" }) }).first(),
      mark = failed.getByRole("img", { name: "5 years contract or claim: No" });
    await expect(mark, out).toBeVisible();
    await expect(mark.locator("xpath=ancestor-or-self::*[@data-say-line]").last(), out).toHaveAttribute(
      "data-say-line",
      /5 years contract or claim/
    );
    expect(
      await failed.evaluate(
        tr => [...tr.querySelectorAll(".ms-open, .nd-mk")].filter(e => +getComputedStyle(e).opacity < 1).length
      ),
      `${out} (the name and the mark are not faded)`
    ).toBe(0);
    const fifth = await lines.nth(4).boundingBox();
    expect((fifth?.y ?? 999) + (fifth?.height ?? 0), "J42: expected: five people on the first screen").toBeLessThan(
      768
    );
    await page.setViewportSize({ width: 390, height: 844 });
  });

  await step("J42#2", async () => {
    const more = page.locator(".ms-more");
    await open("view=o01-home");
    await page.locator("[data-bb-more]").click();
    await expect(more).toBeVisible();
    await page.goBack();
    await expect(more, "J42: expected: Back closes the menu").toBeHidden();
    expect(await at("view"), "J42: expected: and stays on Home").toBe("o01-home");
    await page.locator("[data-bb-more]").click();
    await more.locator("[data-go=o01-sequences]").first().click();
    await expect.poll(() => at("view")).toBe("o01-sequences");
    await page.goBack();
    await expect.poll(() => at("view"), "J42: expected: a page opened from the menu is one step").toBe("o01-home");
  });

  await step("J42#3", async () => {
    const said = view.locator("[data-ib-conversation]");
    /* on a phone the list opens alone: a press on a line opens its conversation */
    await open("view=o01-inbox");
    await expect(said).toHaveCount(0);
    await view.locator("[data-s-th]").first().click();
    await expect(said).toBeVisible();
    await page.goBack();
    await expect(said, "J42: expected: Back shows the list").toHaveCount(0);
    await view.locator("[data-s-th]").nth(1).click();
    await expect(said).toBeVisible();
    const name = await said.getAttribute("aria-label"),
      link = page.url();
    expect(await at("c"), "J42: expected: the address names the conversation").toBeTruthy();
    await page.goBack();
    await expect(said, "J42: expected: Back shows the list again").toHaveCount(0);
    expect(await at("view")).toBe("o01-inbox");
    await page.goto(link);
    await expect(said, "J42: expected: its link opens it").toHaveAttribute("aria-label", name ?? "");
  });

  await step("J42#4", async () => {
    const title = view.locator("[data-sq-name]"); // the name is changed where it stands
    await open("view=o01-sequences");
    await view.locator("[data-sq-row]").nth(1).click();
    await expect.poll(() => at("seq"), "J42: expected: the address names the sequence").toBeTruthy();
    const name = (await title.textContent()) ?? "";
    await page.reload();
    await expect(title, "J42: expected: a reload shows the same sequence").toHaveText(name);
    await page.goBack();
    await expect.poll(() => at("seq"), "J42: expected: Back shows the list").toBeNull();
    expect(await at("view")).toBe("o01-sequences");
    /* the searches of a need open as a list alone; a press on the first, the one a laptop shows beside the list, opens it too */
    const search = view.locator("[data-sx-card]");
    await open("view=o01-need&tab=searches");
    await expect(search).toBeHidden();
    await view.locator("[data-sx-item]").first().click();
    await expect(search, "J42: expected: a press on the first search opens it").toBeVisible();
    await page.goBack();
    await expect(search, "J42: expected: Back shows the searches again").toBeHidden();
    expect(errs, "J42: expected: no page error on the way").toEqual([]);
  });

  await step("J42#5", async () => {
    const title = view.locator("h1");
    await plant.resetPageDocs();
    await plant.clearClients([CLIENT]);
    await plant.doc(
      "x.needs",
      ["Invented role one", "Invented role two"].map(need => ({ need, client: CLIENT, people: [] }))
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await signIn(page, "R1");
    const links: string[] = [];
    for (const need of ["Invented role one", "Invented role two"]) {
      await page.goto(`${HOME}?view=o01-client&client=${encodeURIComponent(CLIENT)}`);
      await view.getByRole("button", { name: need }).click();
      await expect(title, "J42: expected: a need of a client opens that need").toContainText(need);
      await expect.poll(() => at("need")).toBeTruthy();
      links.push(page.url());
    }
    await page.goto(links[0]);
    await expect(title, "J42: expected: the link of a need opens it").toContainText("Invented role one");
    await page.goto(links[0].replace("need=", "need=gone"));
    await expect.poll(() => at("view"), "J42: expected: a need that is gone shows the list").toBe("o01-needs");
    await expect(page.locator("#toast")).toContainText("That need is gone");
    expect(errs, "J42: expected: no page error on the way").toEqual([]);
  });
  await step("J42#6", async () => {
    await open("view=o01-nosuchpage&need=gone&tab=people");
    await expect
      .poll(() => at("view"), "J42: expected: an address that names no page is Home, in the address too")
      .toBe("o01-home");
    expect(await at("need"), "J42: expected: and keeps nothing of what it named").toBeNull();
    expect(await at("nostore"), "J42: expected: and keeps what the test opened the page with").toBe("1");
  });
  await plant.close();
});
