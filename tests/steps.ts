import { expect, type Page } from "@playwright/test";

/** Draws through points given as parts of the tee's width and height. */
export async function draw(page: Page, points: [number, number][]) {
  const box = await page.locator("canvas").boundingBox();
  if (!box) throw new Error("No canvas");
  const at = ([x, y]: [number, number]) => [box.x + x * box.width, box.y + y * box.height] as const;
  await page.mouse.move(...at(points[0]));
  await page.mouse.down();
  for (const point of points.slice(1)) await page.mouse.move(...at(point), { steps: 8 });
  await page.mouse.up();
}

export const LINE: [number, number][] = [
  [0.4, 0.5],
  [0.6, 0.5],
];

export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
export const heading = (page: Page) => page.getByRole("heading", { level: 1 });

/** Passes over the ready-made designs. */
export async function openBlank(page: Page) {
  await page.goto("/");
  await button(page, "Draw my own").click();
}

/** Opens the page once it knows whether try-ons are on, draws a line and goes on. */
export async function drawAndGoOn(page: Page) {
  const status = page.waitForResponse("/api/status");
  await openBlank(page);
  await (await status).finished();
  await draw(page, LINE);
  await button(page, "Put it on me").click();
}

export async function giveConsent(page: Page) {
  await page.getByRole("checkbox", { name: /18 or older/ }).check();
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  await button(page, "Take my photo").click();
}

export async function upload(page: Page) {
  await expect(button(page, "Use a photo")).toBeVisible();
  await page.locator("input[type=file]").setInputFiles("tests/fixtures/phone-photo.jpg");
}
