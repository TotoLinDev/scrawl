import { expect, test, type Page } from "@playwright/test";
import { button, draw, openBlank } from "./steps";

/** The colour of the drawing at one point, as red, green, blue, opacity. */
const ink = (page: Page, x: number, y: number) =>
  page.locator("canvas").evaluate(
    (canvas: HTMLCanvasElement, [x, y]) =>
      Array.from(
        canvas
          .getContext("2d")!
          .getImageData(Math.round(x * canvas.width), Math.round(y * canvas.height), 1, 1).data,
      ),
    [x, y],
  );

const inkedPixels = (page: Page) =>
  page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 127) count++;
    return count;
  });

const LINE: [number, number][] = [
  [0.4, 0.5],
  [0.6, 0.5],
];
const BLUE = [28, 47, 224, 255];
const RED = [255, 61, 18, 255];
const NOTHING = [0, 0, 0, 0];

test.beforeEach(async ({ page }) => {
  await openBlank(page);
});

test("draws where the finger goes, to both ends of the line", async ({ page }) => {
  await expect(page.getByText("Draw on me")).toBeVisible();
  await draw(page, LINE);
  for (const x of [0.4, 0.5, 0.6]) expect(await ink(page, x, 0.5)).toEqual(BLUE);
  expect(await ink(page, 0.5, 0.6)).toEqual(NOTHING);
  await expect(page.getByText("Draw on me")).toBeHidden();
});

test("opens with the name and what it does, and buttons once there is something to use them on", async ({
  page,
}) => {
  await expect(page.getByText("SCRAWL", { exact: true })).toBeVisible();
  await expect(page.getByText("Draw it, wear it, pass it on")).toBeVisible();
  await expect(page.getByRole("button", { name: "Put it on me" })).toHaveCount(0);
  await draw(page, LINE);
  await expect(page.getByRole("button", { name: "Put it on me" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Pass it on" })).toBeEnabled();
});

test("a tap leaves a dot", async ({ page }) => {
  await draw(page, [[0.5, 0.5]]);
  expect(await ink(page, 0.5, 0.5)).toEqual(BLUE);
});

test("colour and size change the next line only", async ({ page }) => {
  await draw(page, LINE);
  const medium = await inkedPixels(page);
  await page.getByRole("radio", { name: "Red" }).check({ force: true });
  await page.getByRole("radio", { name: "Thick" }).check({ force: true });
  await draw(page, [
    [0.4, 0.7],
    [0.6, 0.7],
  ]);
  expect(await ink(page, 0.5, 0.5)).toEqual(BLUE);
  expect(await ink(page, 0.5, 0.7)).toEqual(RED);
  expect((await inkedPixels(page)) - medium).toBeGreaterThan(medium * 1.7);
});

test("the eraser takes ink away, and a colour puts the pen back", async ({ page }) => {
  await draw(page, LINE);
  await page.getByRole("button", { name: "Eraser" }).click();
  await draw(page, [
    [0.5, 0.42],
    [0.5, 0.58],
  ]);
  expect(await ink(page, 0.5, 0.5)).toEqual(NOTHING);
  expect(await ink(page, 0.4, 0.5)).toEqual(BLUE);
  await page.getByRole("radio", { name: "Red" }).check({ force: true });
  await draw(page, [[0.5, 0.5]]);
  expect(await ink(page, 0.5, 0.5)).toEqual(RED);
});

test("undo, redo and clear, and clear can be undone", async ({ page }) => {
  const undo = page.getByRole("button", { name: "Undo" });
  const redo = page.getByRole("button", { name: "Redo" });
  await expect(undo).toHaveCount(0);
  await draw(page, LINE);
  await expect(redo).toBeDisabled();
  await draw(page, [[0.5, 0.7]]);
  await undo.click();
  expect(await ink(page, 0.5, 0.7)).toEqual(NOTHING);
  expect(await ink(page, 0.5, 0.5)).toEqual(BLUE);
  await redo.click();
  expect(await ink(page, 0.5, 0.7)).toEqual(BLUE);
  await page.getByRole("button", { name: "Clear the tee" }).click();
  expect(await inkedPixels(page)).toBe(0);
  await undo.click();
  expect(await ink(page, 0.5, 0.5)).toEqual(BLUE);
});

test("the drawing is still there after a reload, and looks the same", async ({ page }) => {
  await draw(page, [
    [0.35, 0.4],
    [0.5, 0.6],
    [0.62, 0.35],
    [0.45, 0.7],
  ]);
  const before = await inkedPixels(page);
  await page.reload();
  await expect(page.getByRole("button", { name: "Put it on me" })).toBeEnabled();
  expect(Math.abs((await inkedPixels(page)) - before)).toBeLessThan(before * 0.005);
});

test("a damaged saved drawing gives a blank tee", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("scrawl:drawing:1", '[{"ink":"url(x)"}]'));
  await page.reload();
  await button(page, "Draw my own").click();
  await expect(page.getByText("Draw on me")).toBeVisible();
  await draw(page, LINE);
  expect(await ink(page, 0.5, 0.5)).toEqual(BLUE);
});

test("a second finger does not draw or break the line", async ({ page }) => {
  await page.getByTestId("stage").evaluate((stage) => {
    stage.setPointerCapture = () => {};
    const box = stage.querySelector("canvas")!.getBoundingClientRect();
    const send = (type: string, pointerId: number, x: number, y: number) =>
      stage.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          button: type === "pointermove" ? -1 : 0,
          pointerId,
          clientX: box.left + x * box.width,
          clientY: box.top + y * box.height,
        }),
      );
    send("pointerdown", 1, 0.4, 0.5);
    send("pointerdown", 2, 0.5, 0.8);
    send("pointermove", 2, 0.6, 0.8);
    send("pointerup", 2, 0.6, 0.8);
    send("pointermove", 1, 0.6, 0.5);
    send("pointerup", 1, 0.6, 0.5);
  });
  expect(await ink(page, 0.5, 0.5)).toEqual(BLUE);
  expect(await ink(page, 0.5, 0.8)).toEqual(NOTHING);
});

test("everything fits on the screen, with room for a finger", async ({ page }) => {
  const promise = (await page.getByText("Draw it, wear it, pass it on").boundingBox())!;
  expect(promise.height).toBeLessThan(60);
  await draw(page, LINE);
  const { width, height } = page.viewportSize()!;
  for (const target of await page.locator("button, label").all()) {
    const box = (await target.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
  // The body of the tee is the middle 57% of the picture. It has to be in view.
  const tee = (await page.locator("canvas").boundingBox())!;
  expect(tee.width * 0.57).toBeLessThanOrEqual(width);
  expect(tee.height).toBeGreaterThan(height * 0.4);
});
