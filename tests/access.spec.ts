import { createHmac } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";

const CODE = "Test-Code-1";
const SECRET: string | Buffer = createHmac("sha256", "test-key").update("scrawl access pass").digest();
const DAY = 24 * 60 * 60;

/** Nobody has clothsy running here, so whoever gets past the lock hears that the form is wrong. */
const tryOn = async (request: APIRequestContext, cookie?: string) => {
  const response = await request.post("/api/tryons", {
    data: {},
    headers: cookie ? { cookie: `scrawl-access=${cookie}` } : {},
  });
  return { status: response.status(), code: (await response.json()).code };
};
const LOCKED = { status: 401, code: "ACCESS_REQUIRED" };
const LET_IN = { status: 400, code: "BAD_REQUEST" };

/** What the server gives out, made here to try other times and signatures. */
function pass(expires: number, { code = CODE.toLowerCase(), secret = SECRET } = {}) {
  const signature = createHmac("sha256", secret).update(`${expires}.${code}`).digest("base64url");
  return `${expires}.${signature}`;
}
const inSeconds = (seconds: number) => Math.floor(Date.now() / 1000) + seconds;

test("without the access code no try-on can be started or looked at", async ({ request }) => {
  expect(await tryOn(request)).toEqual(LOCKED);
  for (const path of ["/api/tryons/try_1", "/api/tryons/try_1/image"]) {
    const look = await request.get(path);
    expect(look.status()).toBe(401);
    expect(await look.json()).toEqual({
      code: "ACCESS_REQUIRED",
      message: "Please enter the access code first.",
    });
  }
});

test("the access code opens try-ons for a day", async ({ request }) => {
  const response = await request.post("/api/access", { data: { code: CODE } });
  expect(response.status()).toBe(204);
  expect(response.headers()["cache-control"]).toBe("no-store");
  const cookie = response.headers()["set-cookie"];
  for (const part of ["HttpOnly", "Secure", "SameSite=strict", "Path=/api", `Max-Age=${DAY}`]) {
    expect(cookie).toContain(part);
  }
  expect(cookie).not.toContain(CODE);
  expect(await tryOn(request)).toEqual(LET_IN);
});

test("capitals and spaces around the code do not matter", async ({ request }) => {
  const response = await request.post("/api/access", { data: { code: "  TEST-code-1 " } });
  expect(response.status()).toBe(204);
});

for (const data of [{ code: "Test-Code-2" }, { code: "" }, { code: 5 }, {}, "null", "not json"]) {
  test(`is refused: ${JSON.stringify(data)}`, async ({ request }) => {
    const response = await request.post("/api/access", { data });
    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({
      code: "WRONG_CODE",
      message: "That code didn’t work. Check it and try again.",
    });
    expect(response.headers()["set-cookie"]).toBeUndefined();
    expect(await tryOn(request)).toEqual(LOCKED);
  });
}

test("only an unexpired pass signed for the current code counts", async ({ request }) => {
  const later = inSeconds(60);
  expect(await tryOn(request, pass(later))).toEqual(LET_IN);
  expect(await tryOn(request, pass(inSeconds(-1)))).toEqual(LOCKED);
  expect(await tryOn(request, pass(later, { secret: "guess" }))).toEqual(LOCKED);
  expect(await tryOn(request, pass(later, { code: "old-code-1" }))).toEqual(LOCKED);
  expect(await tryOn(request, pass(later).replace(/^\d+/, String(later + 999)))).toEqual(LOCKED);
  expect(await tryOn(request, "nonsense")).toEqual(LOCKED);
});

test("other sites cannot enter a code", async ({ request }) => {
  const headers = { origin: "https://example.com" };
  const response = await request.post("/api/access", { data: { code: CODE }, headers });
  expect(response.status()).toBe(403);
});

for (const [name, site] of [
  ["no code is set", "http://localhost:3103"],
  ["the code is easy to guess", "http://localhost:3104"],
]) {
  test(`nobody gets in while ${name}`, async ({ request }) => {
    for (const code of ["", "short", CODE]) {
      const response = await request.post(`${site}/api/access`, { data: { code } });
      expect(response.status()).toBe(503);
    }
    expect((await request.get(`${site}/api/tryons/try_1`)).status()).toBe(503);
  });
}
