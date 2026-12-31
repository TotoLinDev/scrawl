import { readFileSync } from "node:fs";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { picture, refusal, startFakeClothsy, success } from "./fake-clothsy";
import { startFakeUpstash } from "./fake-upstash";

const PHOTO = readFileSync("tests/fixtures/phone-photo.jpg");
const TEE = readFileSync("tests/fixtures/tee.jpg");
const WITHOUT_KEY = "http://localhost:3101";
const WITHOUT_LIMIT = "http://localhost:3102";
const WITHOUT_COUNTER = "http://localhost:3105";
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);

let clothsy: Awaited<ReturnType<typeof startFakeClothsy>>;
let counter: Awaited<ReturnType<typeof startFakeUpstash>>;
test.beforeAll(async () => {
  clothsy = await startFakeClothsy();
  counter = await startFakeUpstash();
});
test.beforeEach(async ({ request }) => {
  clothsy.reset();
  counter.reset();
  const access = await request.post("/api/access", { data: { code: "Test-Code-1" } });
  expect(access.status()).toBe(204);
});
test.afterAll(() => Promise.all([clothsy.stop(), counter.stop()]));

type Fields = Record<string, string | { name: string; mimeType: string; buffer: Buffer }>;

const photo = (buffer: Buffer) => ({ name: "photo.jpg", mimeType: "image/jpeg", buffer });
const FORM: Fields = {
  photo: photo(PHOTO),
  tee: { name: "tee.jpg", mimeType: "image/jpeg", buffer: TEE },
  requestId: "request-0001",
  adult: "true",
  consent: "true",
};

async function start(request: APIRequestContext, changes: Fields = {}, site = "") {
  const response = await request.post(`${site}/api/tryons`, { multipart: { ...FORM, ...changes } });
  return { status: response.status(), headers: response.headers(), body: await response.json() };
}

async function check(request: APIRequestContext, id = "try_1", site = "") {
  const response = await request.get(`${site}/api/tryons/${id}`);
  return { status: response.status(), headers: response.headers(), body: await response.json() };
}

test("a try-on starts with the photo, the drawn tee and the consent", async ({ request }) => {
  const { status, headers, body } = await start(request);
  expect(status).toBe(202);
  expect(body).toEqual({ id: "try_1", status: "pending" });
  expect(headers["cache-control"]).toBe("no-store");

  const [person, garment] = clothsy.calls("POST /images");
  expect(person.body.includes(PHOTO)).toBe(true);
  expect(garment.body.includes(TEE)).toBe(true);
  const [tryOn] = clothsy.calls("POST /tryons");
  expect(JSON.parse(tryOn.body.toString())).toEqual({
    personImageId: "img_1",
    garmentImageId: "img_2",
    title: "White T-shirt with a hand-drawn print",
    consent: true,
  });
  expect(tryOn.headers.authorization).toBe("Bearer test-key");
});

test("sending the same request again does not cost a second credit", async ({ request }) => {
  const first = await start(request);
  const second = await start(request);
  expect(second.body).toEqual(first.body);
  expect(clothsy.credits()).toBe(1);
});

test("a short outage is retried without a second credit", async ({ request }) => {
  clothsy.plan("POST /tryons", refusal(503, "UNAVAILABLE"));
  expect((await start(request)).status).toBe(202);
  const keys = clothsy.calls("POST /tryons").map(({ headers }) => headers["idempotency-key"]);
  expect(keys).toEqual(["request-0001", "request-0001"]);
  expect(clothsy.credits()).toBe(1);
});

const REFUSED_HERE: [string, Fields, number, string][] = [
  ["without consent", { consent: "false" }, 403, "CONSENT_REQUIRED"],
  ["for someone under 18", { adult: "false" }, 403, "CONSENT_REQUIRED"],
  ["without a tee", { tee: "text" }, 400, "BAD_REQUEST"],
  ["without a usable request id", { requestId: "short" }, 400, "BAD_REQUEST"],
  ["without a photo", { photo: "text" }, 400, "BAD_REQUEST"],
  ["with a file that only claims to be a JPEG", { photo: photo(Buffer.from("GIF89a")) }, 415, "UNSUPPORTED_IMAGE"],
  ["with a photo over 4 MB", { photo: photo(Buffer.concat([JPEG, Buffer.alloc(4 * 1024 * 1024)])) }, 413, "IMAGE_TOO_LARGE"],
];
for (const [name, changes, status, code] of REFUSED_HERE) {
  test(`nothing is sent to Clothsy ${name}`, async ({ request }) => {
    const answer = await start(request, changes);
    expect(answer.status).toBe(status);
    expect(answer.body).toEqual({ code, message: expect.stringMatching(/\w.*\.$/) });
    expect(clothsy.allCalls()).toBe(0);
  });
}

test("a body that is not a form is refused", async ({ request }) => {
  const response = await request.post("/api/tryons", { data: { consent: true } });
  expect(response.status()).toBe(400);
  expect((await response.json()).code).toBe("BAD_REQUEST");
});

test("other sites cannot start a try-on", async ({ request }) => {
  const response = await request.post("/api/tryons", {
    multipart: FORM,
    headers: { origin: "https://example.com" },
  });
  expect(response.status()).toBe(403);
  expect(clothsy.allCalls()).toBe(0);
});

const REFUSED_THERE: [string, string, number, string, number, string, RegExp][] = [
  ["a photo it cannot use", "POST /tryons", 422, "PERSON_PHOTO_REJECTED", 422, "PHOTO_REJECTED", /photo of just you/],
  ["a drawing it cannot use", "POST /tryons", 422, "GARMENT_REJECTED", 422, "TEE_REJECTED", /Change it/],
  ["no credits left", "POST /tryons", 402, "INSUFFICIENT_CREDITS", 503, "NO_CREDITS", /used up/],
  ["a wrong key", "POST /images", 401, "INVALID_API_KEY", 503, "UNAVAILABLE", /down right now/],
];
for (const [name, path, from, reason, status, code, message] of REFUSED_THERE) {
  test(`${name} is explained`, async ({ request }) => {
    clothsy.plan(path, refusal(from, reason));
    const answer = await start(request);
    expect(answer.status).toBe(status);
    expect(answer.body.code).toBe(code);
    expect(answer.body.message).toMatch(message);
    expect(JSON.stringify(answer.body)).not.toMatch(/key/i);
    expect(clothsy.credits()).toBe(0);
  });
}

test("an outage that lasts is reported after two retries", async ({ request }) => {
  clothsy.plan("POST /tryons", ...Array(3).fill(refusal(503, "UNAVAILABLE")));
  const answer = await start(request);
  expect(answer.status).toBe(503);
  expect(answer.body.code).toBe("UNAVAILABLE");
  expect(clothsy.calls("POST /tryons")).toHaveLength(3);
});

test("too many requests says when to try again", async ({ request }) => {
  const busy = refusal(429, "RATE_LIMITED", { "retry-after": "1" });
  clothsy.plan("POST /tryons", busy, busy, busy);
  const answer = await start(request);
  expect(answer.status).toBe(429);
  expect(answer.body.code).toBe("RATE_LIMITED");
  expect(answer.headers["retry-after"]).toBe("1");
});

test("a try-on can be followed until it is ready", async ({ request }) => {
  const pending = { id: "try_1", status: "pending", resultUrl: null };
  clothsy.plan("GET /tryons/try_1", { status: 200, body: pending }, success);
  const first = await check(request);
  expect(first.body).toEqual({ ...pending, message: null });
  expect(first.headers["cache-control"]).toBe("no-store");
  // The browser never learns the public address at Clothsy.
  expect((await check(request)).body).toEqual({
    id: "try_1",
    status: "success",
    resultUrl: "/api/tryons/try_1/image",
    message: null,
  });
});

test("the image arrives byte for byte, so its hidden AI label survives", async ({ request }) => {
  clothsy.plan("GET /tryons/try_1", success);
  clothsy.plan("GET /results/try_1.jpg", picture(PHOTO));
  const response = await request.get("/api/tryons/try_1/image");
  expect(response.status()).toBe(200);
  expect(response.headers()).toMatchObject({
    "content-type": "image/jpeg",
    "cache-control": "no-store",
  });
  expect((await response.body()).equals(PHOTO)).toBe(true);
  expect(clothsy.calls("GET /results/try_1.jpg")[0].headers.authorization).toBeUndefined();
});

test("there is no image before the try-on is ready", async ({ request }) => {
  const response = await request.get("/api/tryons/try_1/image");
  expect(response.status()).toBe(404);
});

test("only pictures are passed on", async ({ request }) => {
  clothsy.plan("GET /tryons/try_1", success);
  clothsy.plan("GET /results/try_1.jpg", picture(Buffer.from("<script>"), "text/html"));
  const response = await request.get("/api/tryons/try_1/image");
  expect(response.status()).toBe(503);
  expect(response.headers()["content-type"]).toContain("application/json");
});

test("a failed try-on says why", async ({ request }) => {
  const failed = { id: "try_1", status: "failed" };
  clothsy.plan(
    "GET /tryons/try_1",
    { status: 200, body: { ...failed, message: "The photo is too dark." } },
    { status: 200, body: failed },
  );
  expect((await check(request)).body.message).toBe("The photo is too dark.");
  expect((await check(request)).body.message).toMatch(/Try another photo/);
});

test("an unknown try-on is not found", async ({ request }) => {
  clothsy.plan("GET /tryons/try_9", refusal(404, "NOT_FOUND"));
  const answer = await check(request, "try_9");
  expect(answer.status).toBe(404);
  expect(answer.body.code).toBe("NOT_FOUND");
});

// Every try-on spends real credits, so forgetting a setting must lock everyone out.
for (const [name, site] of [
  ["a key", WITHOUT_KEY],
  ["a limit", WITHOUT_LIMIT],
  ["a counter", WITHOUT_COUNTER],
]) {
  test(`try-on stays off without ${name}`, async ({ request }) => {
    for (const answer of [await start(request, {}, site), await check(request, "try_1", site)]) {
      expect(answer.status).toBe(503);
      expect(answer.body.code).toBe("UNAVAILABLE");
    }
    expect(clothsy.allCalls()).toBe(0);
  });
}

test("after the last live try-on, no photo is sent any more", async ({ request }) => {
  expect((await start(request, { requestId: "request-0001" })).status).toBe(202);
  expect((await start(request, { requestId: "request-0002" })).status).toBe(202);
  const calls = clothsy.allCalls();
  const third = await start(request, { requestId: "request-0003" });
  expect(third.status).toBe(503);
  expect(third.body.code).toBe("NO_CREDITS");
  expect(clothsy.allCalls()).toBe(calls);
  expect(counter.used()).toBe(2);
  // Someone whose answer got lost still gets it.
  expect((await start(request, { requestId: "request-0002" })).body.id).toBe("try_2");
});

test("the same request sent five times counts once and sends the photo once", async ({
  request,
}) => {
  for (let i = 0; i < 5; i++) expect((await start(request)).body.id).toBe("try_1");
  expect(counter.used()).toBe(1);
  expect(clothsy.calls("POST /images")).toHaveLength(2);
});

test("many requests at once never go over the limit", async ({ request }) => {
  const answers = await Promise.all(
    Array.from({ length: 6 }, (_, i) => start(request, { requestId: `at-once-${i}` })),
  );
  expect(answers.filter(({ status }) => status === 202).length).toBeLessThanOrEqual(2);
  expect(clothsy.credits()).toBeLessThanOrEqual(2);
  expect(counter.used()).toBe(clothsy.credits());
});

for (const [name, path, status, code] of [
  ["the photo is refused", "POST /tryons", 422, "PERSON_PHOTO_REJECTED"],
  ["the photo cannot be uploaded", "POST /images", 400, "UNSUPPORTED_IMAGE"],
] as const) {
  test(`the count goes back when ${name}`, async ({ request }) => {
    clothsy.plan(path, refusal(status, code));
    await start(request);
    expect(counter.used()).toBe(0);
    expect((await start(request)).status).toBe(202);
    expect(counter.used()).toBe(1);
  });
}

test("the count goes back when Clothsy cannot start", async ({ request }) => {
  clothsy.plan("POST /tryons", ...Array(3).fill(refusal(502, "START_FAILED")));
  expect((await start(request)).status).toBe(503);
  expect(counter.used()).toBe(0);
});

test("the count stays when it is unclear whether the try-on started", async ({ request }) => {
  clothsy.plan("POST /tryons", ...Array(3).fill(refusal(504, "TIMEOUT")));
  expect((await start(request)).status).toBe(503);
  expect(counter.used()).toBe(1);
  expect((await start(request)).status).toBe(202);
  expect(counter.used()).toBe(1);
});

test("the count goes back once when a try-on fails later", async ({ request }) => {
  await start(request);
  await start(request, { requestId: "request-0002" });
  const failed = { status: 200, body: { id: "try_1", status: "failed" } };
  clothsy.plan("GET /tryons/try_1", failed, failed);
  expect((await check(request)).body.status).toBe("failed");
  expect((await check(request)).body.status).toBe("failed");
  expect(counter.used()).toBe(1);
});

test("a finished try-on still counts", async ({ request }) => {
  await start(request);
  clothsy.plan("GET /tryons/try_1", success);
  await check(request);
  expect(counter.used()).toBe(1);
});

test("only the two ids are kept, for a day", async ({ request }) => {
  await start(request);
  expect(counter.entries()).toEqual([
    ["scrawl:request:request-0001", "try_1"],
    ["scrawl:tryon:try_1", "request-0001"],
  ]);
  for (const [key] of counter.entries()) expect(counter.expiry(key)).toBe(24 * 60 * 60);
  expect([...counter.tokens]).toEqual(["Bearer test-token"]);
});

test("no photo is sent while the counter cannot be reached", async ({ request }) => {
  counter.break();
  const answer = await start(request);
  expect(answer.status).toBe(503);
  expect(answer.body.code).toBe("UNAVAILABLE");
  expect(clothsy.allCalls()).toBe(0);
});

const liveTryOn = async (request: APIRequestContext, site = "") => {
  const response = await request.get(`${site}/api/status`);
  expect(response.headers()["cache-control"]).toBe("no-store");
  return (await response.json()).liveTryOn;
};

test("the status says whether live try-ons are on, and who still needs the code", async ({
  request,
  playwright,
  baseURL,
}) => {
  expect(await liveTryOn(request)).toBe("available");
  const stranger = await playwright.request.newContext({ baseURL });
  expect(await liveTryOn(stranger)).toBe("needs_code");
  await stranger.dispose();

  await start(request);
  await start(request, { requestId: "request-0002" });
  expect(await liveTryOn(request)).toBe("unavailable");
});

test("the status is off without a setting or the counter", async ({ request }) => {
  const WITHOUT_CODE = "http://localhost:3103";
  for (const site of [WITHOUT_KEY, WITHOUT_LIMIT, WITHOUT_COUNTER, WITHOUT_CODE]) {
    expect(await liveTryOn(request, site)).toBe("unavailable");
  }
  counter.break();
  expect(await liveTryOn(request)).toBe("unavailable");
});
