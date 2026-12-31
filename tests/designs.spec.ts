import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CUTS } from "../src/lib/cut";
import { DESIGNS } from "../src/lib/designs";
import { packTee, unpackTee, unpackTurn } from "../src/lib/pack";
import { SIZES } from "../src/lib/pen";
import { button, draw, heading, LINE, openBlank, upload } from "./steps";

const pickCut = (page: Page, name: string) =>
  page.getByRole("radio", { name, exact: true }).check({ force: true });

/** How much of the first canvas has ink on it, from 0 to 1. */
const inked = (page: Page) =>
  page
    .locator("canvas")
    .first()
    .evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 127) count++;
      return count / (data.length / 4);
    });
/** The picture of the tee under the drawing. */
const cloth = (page: Page) => page.locator("canvas").first().locator("xpath=../img[2]");

test("opens with four designs for women and four for men", async ({ page }) => {
  await page.goto("/");
  await expect(heading(page)).toHaveText("SCRAWL");
  const designs = page.getByRole("listitem").getByRole("button");
  await expect(designs).toHaveCount(4);
  await expect(button(page, "Cherries")).toBeVisible();
  await expect(cloth(page)).toHaveAttribute("src", /tee-fitted/);
  await pickCut(page, "Men");
  await expect(designs).toHaveCount(4);
  await expect(button(page, "Flame")).toBeVisible();
  await expect(cloth(page)).not.toHaveAttribute("src", /tee-fitted/);
  // All of them fit on the screen, and are easy to hit.
  const screen = page.viewportSize()!;
  for (const design of await designs.all()) {
    const box = (await design.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThan(100);
    expect(box.y + box.height).toBeLessThan(screen.height);
  }
});

test("a design can be put on at once", async ({ page }) => {
  await page.goto("/");
  await pickCut(page, "Men");
  await button(page, "Eight ball").click();
  await expect(heading(page)).toHaveText("Draw on your tee");
  expect(await inked(page)).toBeGreaterThan(0.05);
  await button(page, "Put it on me").click();
  await upload(page);
  await expect(page.getByText("Sticker, not a try-on")).toBeVisible();
});

test("a design can be drawn on, cleared and swapped", async ({ page }) => {
  await page.goto("/");
  await button(page, "Bow").click();
  const bow = await inked(page);
  await draw(page, [
    [0.4, 0.88],
    [0.6, 0.88],
  ]);
  expect(await inked(page)).toBeGreaterThan(bow);
  await button(page, "Clear the tee").click();
  expect(await inked(page)).toBe(0);
  await button(page, "Designs").click();
  await button(page, "Flowers").click();
  expect(await inked(page)).toBeGreaterThan(0.1);
});

test("looking at the designs never costs you your own drawing", async ({ page }) => {
  await openBlank(page);
  await draw(page, LINE);
  const own = await inked(page);
  await button(page, "Designs").click();
  await button(page, "Keep drawing").click();
  expect(await inked(page)).toBe(own);

  await button(page, "Designs").click();
  await pickCut(page, "Men");
  await button(page, "Flame").click();
  await expect(cloth(page)).not.toHaveAttribute("src", /tee-fitted/);
  await button(page, "Undo").click();
  expect(await inked(page)).toBe(own);
  await expect(cloth(page)).toHaveAttribute("src", /tee-fitted/);
});

test("a blank tee has the chosen cut, also after a reload", async ({ page }) => {
  await page.goto("/");
  await pickCut(page, "Men");
  await button(page, "Draw my own").click();
  await expect(page.getByText("Draw on me")).toBeVisible();
  await expect(cloth(page)).not.toHaveAttribute("src", /tee-fitted/);
  await draw(page, LINE);
  await page.reload();
  await expect(button(page, "Put it on me")).toBeEnabled();
  await expect(cloth(page)).not.toHaveAttribute("src", /tee-fitted/);
});

test("drawings kept from before the two cuts still open", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem(
      "scrawl:drawing:1",
      '[{"ink":"#1c2fe0","width":34,"points":[480,560,720,560]}]',
    ),
  );
  await page.reload();
  await expect(button(page, "Put it on me")).toBeEnabled();
  expect(await inked(page)).toBeGreaterThan(0);
  await expect(cloth(page)).not.toHaveAttribute("src", /tee-fitted/);
});

test("the cut goes with the link", async ({ page }) => {
  const [cherries] = DESIGNS;
  await page.goto(`/#${packTee("women", [cherries.packed])}`);
  await expect(heading(page)).toHaveText("Your friend drew this");
  await expect(cloth(page)).toHaveAttribute("src", /tee-fitted/);
  await button(page, "Draw on it").click();
  await expect(cloth(page)).toHaveAttribute("src", /tee-fitted/);
});

for (const cut of ["Women", "Men"]) {
  test(`no accessibility problems on the designs: ${cut}`, async ({ page }) => {
    await page.goto("/");
    await pickCut(page, cut);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  });
}

test.describe("the packed designs", () => {
  test("are whole, short enough for a link, and have no thin lines", () => {
    for (const cut of CUTS) expect(DESIGNS.filter((design) => design.cut === cut)).toHaveLength(4);
    for (const { cut, packed } of DESIGNS) {
      expect(packed.length).toBeLessThan(1500);
      const strokes = unpackTurn(packed)!;
      for (const { width } of strokes) expect(width).toBeGreaterThan(SIZES[0].width);
      expect(unpackTee(packTee(cut, [packed]))).toEqual({ cut, turns: [packed] });
    }
  });
});
