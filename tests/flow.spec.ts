import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { button, drawAndGoOn, giveConsent, heading, upload } from "./steps";

// The server is played by the test. tests/tryons.spec.ts checks the real one.
const PICTURE = readFileSync("tests/fixtures/result.jpg");

type Reply = { status: number; json?: object } | "offline";
const started: Reply = { status: 202, json: { id: "try_1", status: "pending" } };
const pending: Reply = { status: 200, json: { id: "try_1", status: "pending" } };
const ready: Reply = {
  status: 200,
  json: { id: "try_1", status: "success", resultUrl: "/api/tryons/try_1/image", message: null },
};
const refused = (status: number, code: string, message: string): Reply => ({
  status,
  json: { code, message },
});

type Plan = { service?: string; access?: Reply[]; start?: Reply[]; check?: Reply[] };

/** Each list is used up from the front. The last reply stays. */
async function serve(page: Page, { service = "available", access, start, check }: Plan) {
  const sent: string[] = [];
  const play = (path: string, replies: Reply[], onCall?: (body: string) => void) =>
    page.route(path, async (route) => {
      onCall?.(route.request().postDataBuffer()?.toString("latin1") ?? "");
      const reply = replies.length > 1 ? replies.shift()! : replies[0];
      if (reply === "offline") await route.abort();
      else await route.fulfill(reply);
    });
  await play("/api/status", [{ status: 200, json: { liveTryOn: service } }]);
  await play("/api/access", access ?? [{ status: 204 }]);
  await play("/api/tryons", start ?? [started], (body) => sent.push(body));
  await play("/api/tryons/try_1", check ?? [ready]);
  await page.route("/api/tryons/try_1/image", (route) =>
    route.fulfill({ body: PICTURE, contentType: "image/jpeg" }),
  );
  return sent;
}

/** A camera that shows red on the left half and blue on the right half, or an error. */
async function setCamera(page: Page, error?: string) {
  await page.addInitScript((error) => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () => {
          if (error) throw new DOMException("", error);
          const canvas = document.createElement("canvas");
          canvas.width = 1280;
          canvas.height = 960;
          const context = canvas.getContext("2d")!;
          const paint = () => {
            context.fillStyle = "#ff0000";
            context.fillRect(0, 0, 640, 960);
            context.fillStyle = "#0000ff";
            context.fillRect(640, 0, 640, 960);
          };
          paint();
          setInterval(paint, 50);
          const stream = canvas.captureStream(20);
          Object.assign(window, { stream });
          return stream;
        },
      },
    });
  }, error);
}

const isCameraOff = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { stream: MediaStream }).stream
      .getTracks()
      .every(({ readyState }) => readyState === "ended"),
  );
const requestId = (sent: string) => sent.match(/name="requestId"\r\n\r\n([^\r]*)/)?.[1];
const field = (sent: string, name: string) =>
  sent.match(new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`))?.[1];

/** Colour of the shown picture at a point, given as parts of its size. */
const colourAt = (page: Page, name: string, x: number, y: number) =>
  page.getByRole("img", { name }).evaluate(
    async (image: HTMLImageElement, [x, y]) => {
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const at = [Math.round(x * canvas.width), Math.round(y * canvas.height), 1, 1] as const;
      return Array.from(context.getImageData(...at).data);
    },
    [x, y],
  );

test("photo and tee are sent after consent, and the try-on is shown and marked", async ({
  page,
}) => {
  await setCamera(page, "NotFoundError");
  const sent = await serve(page, { check: [pending, ready] });
  await drawAndGoOn(page);
  await expect(heading(page)).toHaveText("Before your photo");
  await expect(heading(page)).toBeFocused();
  await giveConsent(page);
  await upload(page);
  expect(sent).toHaveLength(0);
  await button(page, "Wear it").click();
  await expect(heading(page)).toHaveText("Putting it on you");
  await expect(heading(page)).toHaveText("You, wearing it", { timeout: 10_000 });
  await expect(heading(page)).toBeFocused();
  await expect(page.getByText("AI-generated", { exact: true })).toBeVisible();
  const image = page.getByRole("img", { name: /AI-generated/ });
  expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  // Saved byte for byte, so the AI label hidden in the file stays.
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button(page, "Save photo").click(),
  ]);
  expect(download.suggestedFilename()).toBe("scrawl-ai-generated.jpg");
  expect(readFileSync(await download.path()).equals(PICTURE)).toBe(true);

  expect(sent).toHaveLength(1);
  expect(field(sent[0], "adult")).toBe("true");
  expect(field(sent[0], "consent")).toBe("true");
  expect(requestId(sent[0])).toMatch(/^[\w-]{36}$/);
  expect(sent[0].match(/Content-Type: image\/jpeg/g)).toHaveLength(2);
  // Where and when the photo was taken stays on the phone.
  expect(sent[0]).not.toContain("Exif");
});

test("both boxes have to be ticked", async ({ page }) => {
  await serve(page, {});
  await drawAndGoOn(page);
  await expect(heading(page)).toHaveText("Before your photo");
  const [adult, agreed] = await page.getByRole("checkbox").all();
  await button(page, "Take my photo").click();
  await expect(adult).toBeFocused();
  await expect(adult).toHaveAccessibleDescription("Tick both to go on.");
  await adult.check();
  await button(page, "Take my photo").click();
  await expect(agreed).toBeFocused();
  await expect(heading(page)).toHaveText("Before your photo");
});

test("the camera counts down, takes what it shows, and turns off", async ({ page }) => {
  await setCamera(page);
  await serve(page, {});
  await drawAndGoOn(page);
  await giveConsent(page);
  await expect(heading(page)).toHaveText("Line up with your tee");
  const video = (await page.locator("video").boundingBox())!;
  await button(page, "Take photo").click();
  await expect(page.getByText("3", { exact: true })).toBeVisible();
  await expect(page.getByText("1", { exact: true })).toBeVisible();
  const photo = page.getByRole("img", { name: "Your photo" });
  await expect(photo).toBeVisible();
  // Not mirrored: what is left of the camera's middle stays left.
  const [left, right] = [
    await colourAt(page, "Your photo", 0.25, 0.5),
    await colourAt(page, "Your photo", 0.75, 0.5),
  ];
  expect(left[0]).toBeGreaterThan(200);
  expect(right[2]).toBeGreaterThan(200);
  const shape = await photo.evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight);
  expect(shape).toBeCloseTo(video.width / video.height, 1);
  expect(await isCameraOff(page)).toBe(true);
});

test("the timer can be longer, and going back turns the camera off", async ({ page }) => {
  await setCamera(page);
  await serve(page, {});
  await drawAndGoOn(page);
  await giveConsent(page);
  await expect(heading(page)).toHaveText("Line up with your tee");
  await button(page, "3s timer").click();
  await button(page, "Take photo").click();
  await expect(page.getByText("10", { exact: true })).toBeVisible();
  await button(page, "Back").click();
  await expect(heading(page)).toHaveText("Draw on your tee");
  expect(await isCameraOff(page)).toBe(true);
});

for (const [error, message] of [
  ["NotAllowedError", "The camera is blocked"],
  ["NotFoundError", "No camera here"],
  ["AbortError", "The camera did not start"],
]) {
  test(`without a camera a photo still works: ${error}`, async ({ page }) => {
    await setCamera(page, error);
    await serve(page, {});
    await drawAndGoOn(page);
    await giveConsent(page);
    await expect(heading(page)).toHaveText(message);
    await page.locator("input[type=file]").setInputFiles({
      name: "broken.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from("no picture"),
    });
    await expect(heading(page)).toHaveText("That file did not open. Try a JPEG or PNG.");
    await upload(page);
    await expect(button(page, "Wear it")).toBeVisible();
  });
}

async function openWait(page: Page) {
  await setCamera(page, "NotFoundError");
  await drawAndGoOn(page);
  await giveConsent(page);
  await upload(page);
  await button(page, "Wear it").click();
}

for (const [name, plan, reason] of [
  ["right away", { start: [refused(422, "PHOTO_REJECTED", "Show just you."), started] }, "Show just you."],
  ["later", { check: [{ status: 200, json: { status: "failed", message: "Too dark." } }, ready] }, "Too dark."],
] as [string, Plan, string][]) {
  test(`a photo that is refused ${name} can be replaced`, async ({ page }) => {
    const sent = await serve(page, plan);
    await openWait(page);
    await expect(heading(page)).toHaveText(reason, { timeout: 10_000 });
    await expect(button(page, "Wear it")).toHaveCount(0);
    await button(page, "New photo").click();
    await upload(page);
    await button(page, "Wear it").click();
    await expect(heading(page)).toHaveText("You, wearing it", { timeout: 10_000 });
    expect(requestId(sent[0])).not.toBe(requestId(sent[1]));
  });
}

test("a lost connection is picked up again with the same request", async ({ page }) => {
  const sent = await serve(page, { start: ["offline", started] });
  await openWait(page);
  await expect(heading(page)).toHaveText("You, wearing it", { timeout: 12_000 });
  expect(sent).toHaveLength(2);
  expect(requestId(sent[0])).toBe(requestId(sent[1]));
});

test("after a minute there is a way out, and a late result pulls nobody back", async ({ page }) => {
  await page.clock.install();
  await serve(page, { check: [...Array(25).fill(pending), ready] });
  await openWait(page);
  await expect(heading(page)).toHaveText("Putting it on you");
  await page.clock.runFor(55_000);
  await expect(button(page, "Stop waiting")).toHaveCount(0);
  await page.clock.runFor(6_000);
  await button(page, "Stop waiting").click();
  await page.clock.runFor(60_000);
  await expect(page.getByText("Sticker, not a try-on")).toBeVisible();
});

test("a code that ran out is asked for again, and the photo is kept", async ({ page }) => {
  const sent = await serve(page, { start: [refused(401, "ACCESS_REQUIRED", "Code first."), started] });
  await openWait(page);
  await page.getByRole("textbox", { name: "Access code" }).fill("Test-Code-1");
  await button(page, "Let me in").click();
  await button(page, "Wear it").click();
  await expect(heading(page)).toHaveText("You, wearing it", { timeout: 10_000 });
  expect(sent).toHaveLength(2);
});

test("without a code the tee is still worn, as a sticker, and nothing is sent", async ({ page }) => {
  await setCamera(page, "NotFoundError");
  const sent = await serve(page, { service: "needs_code" });
  await drawAndGoOn(page);
  await expect(heading(page)).toHaveText("Got the code?");
  await button(page, "No code? Use a sticker").click();
  await upload(page);
  await expect(page.getByText("Sticker, not a try-on")).toBeVisible();
  // Not asked again for the next drawing.
  await button(page, "Draw more").click();
  await button(page, "Put it on me").click();
  await expect(page.getByText("Sticker, not a try-on")).toBeVisible();
  expect(sent).toHaveLength(0);
});

test("a new drawing asks before it sends the same photo", async ({ page }) => {
  const sent = await serve(page, {});
  await openWait(page);
  await button(page, "Draw more").click({ timeout: 10_000 });
  await button(page, "Put it on me").click();
  await expect(button(page, "Wear it")).toBeVisible();
  expect(sent).toHaveLength(1);
});

test("when the service fails, the tee goes on the photo as a sticker", async ({ page }) => {
  const reason = "Try-on is down right now.";
  await serve(page, { start: [refused(503, "UNAVAILABLE", reason)] });
  await openWait(page);
  await expect(page.getByText(reason)).toBeVisible();
  await expect(page.getByText("Sticker, not a try-on")).toBeVisible();
});

test.describe("while try-ons are off", () => {
  async function openSticker(page: Page) {
    await setCamera(page, "NotFoundError");
    const sent = await serve(page, { service: "unavailable" });
    await drawAndGoOn(page);
    await upload(page);
    const sticker = page.getByRole("button", { name: /Your tee/ });
    await expect(sticker).toBeVisible();
    return { sent, sticker };
  }

  test("nothing is sent, and the tee has the drawing on the cloth only", async ({ page }) => {
    const { sent, sticker } = await openSticker(page);
    await expect(page.getByText("Sticker, not a try-on")).toBeVisible();
    expect(sent).toEqual([]);
    const at = (x: number, y: number) =>
      sticker.locator("img").evaluate(
        async (image: HTMLImageElement, [x, y]) => {
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext("2d")!;
          context.drawImage(image, 0, 0);
          const px = [Math.round(x * canvas.width), Math.round(y * canvas.height), 1, 1] as const;
          return Array.from(context.getImageData(...px).data);
        },
        [x, y],
      );
    const [red, , blue, opacity] = await at(0.5, 0.5);
    expect([red < 40, blue > 180, opacity]).toEqual([true, true, 255]);
    expect((await at(0.5, 0.8))[0]).toBeGreaterThan(200);
    expect((await at(0.1, 0.8))[3]).toBe(0);
  });

  test("the tee follows a finger, the arrow keys and the buttons", async ({ page }) => {
    const { sticker } = await openSticker(page);
    const middle = async () => {
      const box = (await sticker.boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width };
    };
    const start = await middle();
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x - 40, start.y - 60, { steps: 5 });
    await page.mouse.up();
    const moved = await middle();
    expect(moved.x).toBeCloseTo(start.x - 40, -0.5);
    expect(moved.y).toBeCloseTo(start.y - 60, -0.5);
    await page.mouse.move(start.x + 50, start.y);
    expect((await middle()).x).toBeCloseTo(moved.x, 0);

    await sticker.focus();
    await page.keyboard.press("ArrowRight");
    expect((await middle()).x).toBeGreaterThan(moved.x);
    await button(page, "Bigger").click();
    expect((await middle()).width).toBeCloseTo(start.width * 1.1, 0);
    await button(page, "Smaller").click();
    expect((await middle()).width).toBeCloseTo(start.width, 0);
  });

  test("the photo is saved with the tee where it lies, and marked", async ({ page }) => {
    const { sticker } = await openSticker(page);
    const photo = (await page.getByRole("img", { name: "Your photo" }).boundingBox())!;
    const tee = (await sticker.boundingBox())!;
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button(page, "Save photo").click(),
    ]);
    expect(download.suggestedFilename()).toBe("scrawl-sticker.jpg");
    const saved = readFileSync(await download.path()).toString("base64");
    const result = await page.evaluate(async (saved) => {
      const image = new Image();
      image.src = `data:image/jpeg;base64,${saved}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      // The blue line of the drawing, and the white corner of the mark.
      let [left, right, top, bottom] = [Infinity, 0, Infinity, 0];
      for (let y = 0; y < canvas.height; y++)
        for (let x = 0; x < canvas.width; x++) {
          const i = 4 * (y * canvas.width + x);
          if (data[i] < 60 && data[i + 1] < 70 && data[i + 2] > 180) {
            [left, right] = [Math.min(left, x), Math.max(right, x)];
            [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
          }
        }
      const corner = 4 * (canvas.width * canvas.height - 1);
      return {
        width: canvas.width,
        height: canvas.height,
        x: (left + right) / 2,
        y: (top + bottom) / 2,
        corner: Math.min(...data.slice(corner, corner + 3)),
      };
    }, saved);
    // The line runs through the middle of the tee. The photo touches the top of its box.
    const scale = Math.min(photo.width / result.width, photo.height / result.height);
    const left = photo.x + (photo.width - result.width * scale) / 2;
    expect(Math.abs(left + result.x * scale - (tee.x + tee.width / 2))).toBeLessThan(4);
    expect(Math.abs(photo.y + result.y * scale - (tee.y + tee.height / 2))).toBeLessThan(4);
    expect(result.corner).toBeGreaterThan(240);
  });

  test("on a phone the photo goes to the list of apps", async ({ page }) => {
    await page.addInitScript(() => {
      navigator.canShare = () => true;
      navigator.share = async (data) => {
        const file = data!.files![0];
        Object.assign(window, { shared: [file.name, file.type, file.size > 10_000] });
      };
    });
    await openSticker(page);
    await button(page, "Share photo").click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { shared: unknown }).shared))
      .toEqual(["scrawl-sticker.jpg", "image/jpeg", true]);
  });

  test("two fingers make it bigger and turn it", async ({ page }) => {
    const { sticker } = await openSticker(page);
    const start = await sticker.evaluate(({ style }) => parseFloat(style.width));
    await sticker.evaluate((tee) => {
      tee.setPointerCapture = () => {};
      const box = tee.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const send = (type: string, pointerId: number, dx: number, dy: number) =>
        tee.dispatchEvent(
          new PointerEvent(type, { bubbles: true, pointerId, clientX: x + dx, clientY: y + dy }),
        );
      send("pointerdown", 1, 0, 0);
      send("pointerdown", 2, 50, 0);
      send("pointermove", 2, 0, 100);
      send("pointerup", 1, 0, 0);
      send("pointerup", 2, 0, 100);
    });
    const { width, rotate } = await sticker.evaluate(({ style }) => ({
      width: parseFloat((style as CSSStyleDeclaration).width),
      rotate: parseFloat((style as CSSStyleDeclaration).rotate),
    }));
    expect(width).toBeCloseTo(start * 2, 0);
    expect(rotate).toBeCloseTo(90, 0);
  });
});

for (const [name, plan, open] of [
  ["consent", {}, async () => {}],
  ["code", { service: "needs_code" }, async () => {}],
  ["no camera", {}, giveConsent],
  ["photo", {}, async (page: Page) => (await giveConsent(page), upload(page))],
] as [string, Plan, (page: Page) => Promise<void>][]) {
  test(`${name}: everything fits, and axe finds nothing`, async ({ page }) => {
    await setCamera(page, "NotFoundError");
    await serve(page, plan);
    await drawAndGoOn(page);
    await open(page);
    await checkScreen(page);
  });
}

test("camera, result and sticker: everything fits, and axe finds nothing", async ({ page }) => {
  await setCamera(page);
  await serve(page, { start: [started, refused(503, "UNAVAILABLE", "Down.")] });
  await drawAndGoOn(page);
  await giveConsent(page);
  await expect(heading(page)).toHaveText("Line up with your tee");
  await checkScreen(page);
  await upload(page);
  await button(page, "Wear it").click();
  await expect(heading(page)).toHaveText("You, wearing it", { timeout: 10_000 });
  await checkScreen(page);
  await button(page, "New photo").click();
  await upload(page);
  await button(page, "Wear it").click();
  await expect(page.getByText("Down.")).toBeVisible();
  await checkScreen(page);
});

async function checkScreen(page: Page) {
  await expect(heading(page)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const { width } = page.viewportSize()!;
  // Only the consent screen may be longer than a small phone, and it scrolls.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const targets = await page.locator("button:not([aria-label^='Your tee']), label").all();
  expect(targets.length).toBeGreaterThan(0);
  await page.evaluate(() => scrollTo(0, 0));
  for (const target of targets) {
    const box = (await target.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
}
