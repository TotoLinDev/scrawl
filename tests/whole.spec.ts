import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { picture, startFakeClothsy, success } from "./fake-clothsy";
import { startFakeUpstash } from "./fake-upstash";
import { button, drawAndGoOn, giveConsent, heading, upload } from "./steps";

// Every part together: the screens, our server, and stand-ins for Clothsy and Upstash.
test("from the drawing to the try-on, through our server only", async ({ page, baseURL }) => {
  const clothsy = await startFakeClothsy();
  const counter = await startFakeUpstash();
  const PICTURE = readFileSync("tests/fixtures/result.jpg");
  clothsy.plan("GET /tryons/try_1", success, success);
  clothsy.plan("GET /results/try_1.jpg", picture(PICTURE));
  const hosts = new Set<string>();
  page.on("request", (request) => {
    if (request.url().startsWith("http")) hosts.add(new URL(request.url()).origin);
  });

  await drawAndGoOn(page);
  const code = page.getByRole("textbox", { name: "Access code" });
  await code.fill("wrong code");
  await page.keyboard.press("Enter");
  await expect(code).toHaveAccessibleDescription("That code didn’t work. Check it and try again.");
  await code.fill("Test-Code-1");
  await page.keyboard.press("Enter");
  await giveConsent(page);
  await upload(page);
  await expect(button(page, "Wear it")).toBeVisible();
  // Nothing leaves the phone before this.
  expect(clothsy.allCalls()).toBe(0);

  const shown = page.waitForResponse("/api/tryons/try_1/image");
  await button(page, "Wear it").click();
  await expect(heading(page)).toHaveText("You, wearing it", { timeout: 10_000 });
  expect((await (await shown).body()).equals(PICTURE)).toBe(true);

  // Both pictures are JPEGs far below Clothsy's 4 MB, and the tee is on a plain ground.
  const sent = clothsy.calls("POST /images").map(({ body }) => body);
  expect(sent).toHaveLength(2);
  for (const body of sent) {
    expect(body.includes(Buffer.from([0xff, 0xd8, 0xff]))).toBe(true);
    expect(body.length).toBeLessThan(1_500_000);
  }
  expect(clothsy.credits()).toBe(1);
  expect([...hosts]).toEqual([baseURL]);
  await Promise.all([clothsy.stop(), counter.stop()]);
});
