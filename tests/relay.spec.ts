import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { packTee, packTurn, unpackTee, unpackTurn } from "../src/lib/pack";
import type { Stroke } from "../src/lib/pen";
import { button, draw, heading, LINE, openBlank, upload } from "./steps";

const BLUE = [28, 47, 224, 255];
const RED = [255, 61, 18, 255];

const ink = (page: Page, x: number, y: number) =>
  page
    .locator("canvas")
    .first()
    .evaluate(
      (canvas: HTMLCanvasElement, [x, y]) =>
        Array.from(
          canvas
            .getContext("2d")!
            .getImageData(Math.round(x * canvas.width), Math.round(y * canvas.height), 1, 1).data,
        ),
      [x, y],
    );

const wave = (y: number, inkColour: Stroke["ink"] = "#1c2fe0"): Stroke => ({
  ink: inkColour,
  width: 34,
  points: Array.from({ length: 60 }, (_, i) => [400 + i * 7, y + Math.round(40 * Math.sin(i / 6))]).flat(),
});
/** A link with one line from each friend, at different heights. */
const linkOf = (friends: number) =>
  `/#${packTee("men", Array.from({ length: friends }, (_, i) => packTurn([wave(300 + i * 80)])))}`;

/** Opens the screen for sending and copies the link, as a computer without a share sheet does. */
async function copyLink(page: Page) {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await button(page, "Pass it on").click();
  await expect(heading(page)).toHaveText("Pass it on");
  await button(page, "Copy link").click();
  await expect(button(page, "Copied")).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

const pickRed = (page: Page) => page.getByRole("radio", { name: "Red" }).check({ force: true });

test("a tee goes from friend to friend, and each draws on top", async ({ page, browser }) => {
  await openBlank(page);
  await draw(page, LINE);
  const first = await copyLink(page);

  const friend = await (await browser.newContext()).newPage();
  const requests: string[] = [];
  friend.on("request", (request) => requests.push(request.url()));
  await friend.goto(first);
  await expect(heading(friend)).toHaveText("Your friend drew this");
  await expect.poll(() => ink(friend, 0.6, 0.5)).toEqual(BLUE);
  await button(friend, "Draw on it").click();
  await expect(heading(friend)).toHaveText("Draw on your friend's tee");
  expect(await ink(friend, 0.5, 0.5)).toEqual(BLUE);
  await pickRed(friend);
  await draw(friend, [
    [0.5, 0.4],
    [0.5, 0.6],
  ]);
  expect(await ink(friend, 0.5, 0.5)).toEqual(RED);
  const second = await copyLink(friend);
  // The browser keeps the drawing to itself.
  const packed = first.split("#")[1];
  expect(requests.filter((url) => url.includes(packed))).toEqual([]);
  await friend.context().close();

  // Back to the one who started it.
  await page.goto(second);
  await expect(heading(page)).toHaveText("Two friends, one tee");
  await expect.poll(() => ink(page, 0.5, 0.6)).toEqual(RED);
  expect(await ink(page, 0.6, 0.5)).toEqual(BLUE);
  await expect(page.getByRole("listitem")).toHaveCount(1);
});

test("on a friend's tee only your own lines can be undone or cleared", async ({ page }) => {
  await page.goto(linkOf(1));
  await button(page, "Draw on it").click();
  await expect(page.getByText("Your turn")).toBeVisible();
  await expect(button(page, "Clear what you drew")).toHaveCount(0);
  await expect(button(page, "Undo")).toHaveCount(0);
  const before = await ink(page, 400 / 1200, 300 / 1133);
  expect(before).toEqual(BLUE);
  await pickRed(page);
  await draw(page, [[0.5, 0.7]]);
  expect(await ink(page, 0.5, 0.7)).toEqual(RED);
  await button(page, "Clear what you drew").click();
  expect((await ink(page, 0.5, 0.7))[3]).toBe(0);
  expect(await ink(page, 400 / 1200, 300 / 1133)).toEqual(BLUE);
});

test("a friend's tee never costs you your own, and both outlive a reload", async ({ page }) => {
  await openBlank(page);
  await draw(page, [[0.5, 0.75]]);
  await page.goto(linkOf(1));
  await button(page, "Draw on it").click();
  expect((await ink(page, 0.5, 0.75))[3]).toBe(0);
  await pickRed(page);
  await draw(page, [[0.5, 0.65]]);

  await page.reload();
  await button(page, "Draw on it").click();
  expect(await ink(page, 0.5, 0.65)).toEqual(RED);

  await page.reload();
  await button(page, "Start with a blank tee").click();
  await expect(heading(page)).toHaveText("Draw on your tee");
  expect(await ink(page, 0.5, 0.75)).toEqual(BLUE);
  expect((await ink(page, 0.5, 0.65))[3]).toBe(0);
  expect(new URL(page.url()).hash).toBe("");
});

test("a friend's tee can be worn at once, even while it draws itself", async ({ page }) => {
  await page.goto(linkOf(3));
  await expect(heading(page)).toHaveText("Three friends, one tee");
  await button(page, "Wear it").click();
  await upload(page);
  await expect(page.getByText("Sticker, not a try-on")).toBeVisible();
  await button(page, "Pass it on").click();
  await expect(page.getByText("Only the tee goes, not your photo.")).toBeVisible();
  await button(page, "Back").click();
  await expect(page.getByText("Sticker, not a try-on")).toBeVisible();
  await button(page, "Draw more").click();
  await expect(heading(page)).toHaveText("Draw on your friend's tee");
});

test("on a phone the link goes to the list of apps", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.share = async (data) => {
      (window as unknown as { shared: unknown }).shared = data;
      throw new DOMException("Closed", "AbortError");
    };
  });
  await openBlank(page);
  await draw(page, LINE);
  await button(page, "Pass it on").click();
  await button(page, "Send").click();
  const shared = await page.evaluate(
    () => (window as unknown as { shared: { url: string } }).shared,
  );
  expect(unpackTee(new URL(shared.url).hash.slice(1))?.turns).toHaveLength(1);
  // Closing the list changes nothing.
  await expect(button(page, "Copy link")).toBeVisible();
});

test("when nothing can be copied, the link is there to copy by hand", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: () => Promise.reject(new DOMException("No", "NotAllowedError")),
    });
    navigator.clipboard.writeText = () => Promise.reject(new Error("No"));
  });
  await page.goto(linkOf(2));
  await button(page, "Draw on it").click();
  await button(page, "Pass it on").click();
  await button(page, "Send").click();
  const field = page.getByRole("textbox", { name: "Copy this link" });
  await expect(field).toHaveValue(new RegExp(`${linkOf(2).slice(2).replaceAll(".", "\\.")}$`));
  await expect(field).toBeFocused();
});

test("a link that was cut short says so", async ({ page }) => {
  await page.goto(linkOf(2).slice(0, -9));
  await expect(heading(page)).toHaveText("This link got cut short");
  await button(page, "Start with a blank tee").click();
  await expect(page.getByText("Draw on me")).toBeVisible();
});

test("another link in the same tab opens the other tee", async ({ page }) => {
  await page.goto(linkOf(1));
  await expect(heading(page)).toHaveText("Your friend drew this");
  await page.evaluate((hash) => void (location.hash = hash), linkOf(12).slice(2));
  await expect(heading(page)).toHaveText("12 friends, one tee");
  await expect(page.getByRole("listitem")).toHaveCount(4);
});

for (const friends of [1, 2, 5]) {
  test(`${friends} on a tee: everything fits, and axe finds nothing`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(linkOf(friends));
    await expect(button(page, "Draw on it")).toBeVisible();
    await fits(page);
    await button(page, "Draw on it").click();
    await button(page, "Pass it on").click();
    await expect(heading(page)).toHaveText("Pass it on");
    await fits(page);
  });
}

async function fits(page: Page) {
  const { width, height } = page.viewportSize()!;
  for (const target of await page.locator("button").all()) {
    const box = (await target.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
  const tee = (await page.locator("canvas").first().boundingBox())!;
  expect(tee.height).toBeGreaterThan(height * 0.3);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}

test.describe("packing", () => {
  test("keeps the line, the ink and the size", () => {
    const strokes: Stroke[] = [
      wave(500),
      { ink: "eraser", width: 72, points: [10, 20] },
      { ink: "#111111", width: 16, points: [600, 200, 600, 800, 300, 800, 300, 804] },
    ];
    const back = unpackTurn(packTurn(strokes))!;
    expect(back.map(({ ink, width }) => [ink, width])).toEqual(
      strokes.map(({ ink, width }) => [ink, width]),
    );
    expect(back[1].points).toEqual([10, 20]);
    // Both ends stay where they were, and there are far fewer points in between.
    expect(back[0].points.slice(0, 2)).toEqual([400, 500]);
    expect(back[0].points.length).toBeLessThan(strokes[0].points.length / 2);
  });

  test("a finger far off the tee does not break the link", () => {
    const wild: Stroke = { ink: "#1c2fe0", width: 34, points: [600, 500, 9000, -9000, 600, 600] };
    expect(unpackTurn(packTurn([wild]))).toHaveLength(1);
  });

  test("damaged text is refused", () => {
    const good = packTee("men", [packTurn([wave(500)])]);
    expect(unpackTee(good)?.turns).toHaveLength(1);
    for (const bad of [
      "",
      ".",
      "a.b",
      good.slice(0, -1),
      good.slice(1),
      `x${good}`,
      packTee("men", ["____"]),
      packTee("men", ["A9"]),
      packTee("men", [""]),
      packTee("women", []),
      packTee("men", [packTurn([wave(500)]), "é"]),
    ]) {
      expect(unpackTee(bad)).toBeNull();
    }
  });
});
