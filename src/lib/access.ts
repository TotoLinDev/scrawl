import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { Refusal, unavailable } from "@/lib/refusal";

const COOKIE = "scrawl-access";
const DAY = 24 * 60 * 60;
/** Nothing slows down guessing, so short codes are not accepted. */
const MIN_CODE = 8;

/** Throws while no good code or no key is set, so forgetting them locks everyone out. */
function settings() {
  const { ACCESS_CODE = "", CLOTHSY_API_KEY } = process.env;
  const code = simplify(ACCESS_CODE);
  if (code.length < MIN_CODE || !CLOTHSY_API_KEY) throw unavailable();
  // Passes need a secret to sign with. Made from the key, it is one setting less to fill in.
  const secret = createHmac("sha256", CLOTHSY_API_KEY).update("scrawl access pass").digest();
  return { code, secret };
}

/** Typing on a phone often adds capitals and spaces. */
const simplify = (code: string) => code.trim().toLowerCase();

/** Signs the code too, so a new code ends every earlier pass. */
function makePass(expires: number) {
  const { code, secret } = settings();
  const signature = createHmac("sha256", secret).update(`${expires}.${code}`).digest("base64url");
  return `${expires}.${signature}`;
}

/** Takes the same time whatever is wrong. */
function isSame(a: string, b: string) {
  const [first, second] = [a, b].map((text) => createHmac("sha256", "").update(text).digest());
  return timingSafeEqual(first, second);
}

const now = () => Math.floor(Date.now() / 1000);

export async function enterCode(entered: unknown) {
  const { code } = settings();
  if (typeof entered !== "string" || !isSame(simplify(entered), code)) {
    throw new Refusal(401, "WRONG_CODE", "That code didn’t work. Check it and try again.");
  }
  (await cookies()).set(COOKIE, makePass(now() + DAY), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api",
    maxAge: DAY,
  });
}

export async function hasAccess() {
  const pass = (await cookies()).get(COOKIE)?.value ?? "";
  const expires = Number(pass.split(".")[0]);
  return isSame(pass, makePass(expires)) && expires > now();
}

export async function requireAccess() {
  if (!(await hasAccess())) {
    throw new Refusal(401, "ACCESS_REQUIRED", "Please enter the access code first.");
  }
}
