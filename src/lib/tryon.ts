import {
  Clothsy,
  ClothsyError,
  InsufficientCreditsError,
  RateLimitError,
  ValidationError,
  friendlyMessage,
} from "clothsy-ai";
import { hasAccess } from "@/lib/access";
import {
  giveBack,
  giveBackFailed,
  hasSomeLeft,
  remember,
  requireAllowance,
  takeOne,
} from "@/lib/allowance";
import { Refusal, unavailable } from "@/lib/refusal";

/** Throws when live try-ons are off. */
function connect() {
  const { CLOTHSY_API_KEY: apiKey, CLOTHSY_BASE_URL: baseUrl } = process.env;
  if (!apiKey) throw unavailable();
  requireAllowance();
  return new Clothsy({ apiKey, baseUrl, timeoutMs: 20_000 });
}

type Order = {
  photo: Blob;
  /** The drawn tee, as a picture on a plain ground. */
  tee: Blob;
  /** Sending the same id again returns the first try-on and costs nothing. */
  requestId: string;
};

export async function startTryOn(order: Order) {
  const clothsy = connect();
  const { requestId } = order;
  const earlier = await takeOne(requestId);
  if (earlier) return { id: earlier, status: "pending" };

  const images = await upload(clothsy, order).catch(async (error) => {
    await giveBack(requestId);
    throw error;
  });
  const { id, status } = await clothsy.tryons
    .create({
      ...images,
      title: "White T-shirt with a hand-drawn print",
      consent: true,
      idempotencyKey: requestId,
    })
    .catch(async (error) => {
      if (!mayHaveStarted(error)) await giveBack(requestId);
      throw error;
    });
  await remember(requestId, id);
  return { id, status };
}

async function upload({ images }: Clothsy, { photo, tee }: Order) {
  // Without a type, Clothsy's library looks at the content instead of trusting the sender.
  const person = await images.upload(await photo.arrayBuffer());
  const garment = await images.upload(await tee.arrayBuffer()).catch((error) => {
    throw error instanceof ValidationError ? teeRefused() : error;
  });
  return { person: { imageId: person.id }, garment: { imageId: garment.id } };
}

/** No answer, or one that does not say. Refusals, START_FAILED and UNAVAILABLE cost nothing. */
function mayHaveStarted(error: unknown) {
  const status = error instanceof ClothsyError ? error.status : undefined;
  return status === undefined || (status >= 500 && status !== 502 && status !== 503);
}

/** Whether this visitor can start a try-on now. Whatever is missing or broken counts as no. */
export async function liveTryOn() {
  try {
    connect();
    const isOpen = await hasAccess();
    if (!(await hasSomeLeft())) return "unavailable";
    return isOpen ? "available" : "needs_code";
  } catch {
    return "unavailable";
  }
}

export async function checkTryOn(id: string) {
  const { status, message } = await connect().tryons.retrieve(id);
  if (status === "failed") {
    await giveBackFailed(id);
    const reason = message ?? "That didn’t work. Try another photo.";
    return { id, status, resultUrl: null, message: reason };
  }
  const resultUrl =
    status === "success" ? `/api/tryons/${encodeURIComponent(id)}/image` : null;
  return { id, status, resultUrl, message: null };
}

/**
 * Passes the finished image on from Clothsy, so the browser never contacts anyone but SCRAWL.
 * The bytes stay as they are, because the label that says it is AI-generated is inside.
 */
export async function getImage(id: string) {
  const { resultUrl } = await connect().tryons.retrieve(id);
  if (!resultUrl) throw new Refusal(404, "NOT_FOUND", "There is no image yet.");
  const { ok, status, headers, body } = await fetch(resultUrl, {
    signal: AbortSignal.timeout(20_000),
  });
  const type = headers.get("content-type") ?? "";
  if (!ok || !/^image\/(jpeg|png)$/.test(type)) throw new Error(`Image: ${status} ${type}`);
  return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "no-store" } });
}

const teeRefused = () =>
  new Refusal(422, "TEE_REJECTED", "This drawing can’t be tried on. Change it and try again.");

const PHOTO_CODES = ["PERSON_PHOTO_REJECTED", "IMAGE_REJECTED"];
const FILE_CODES: Record<string, number> = { IMAGE_TOO_LARGE: 413, UNSUPPORTED_IMAGE: 415 };

function toRefusal(error: unknown) {
  if (error instanceof Refusal) return error;
  if (error instanceof ClothsyError) {
    const { code } = error;
    const message = friendlyMessage(error);
    if (PHOTO_CODES.includes(code)) return new Refusal(422, "PHOTO_REJECTED", message);
    if (code === "GARMENT_REJECTED") return teeRefused();
    if (code === "NOT_FOUND") return new Refusal(404, code, "This try-on can’t be found.");
    if (code in FILE_CODES) return new Refusal(FILE_CODES[code], code, message);
    if (error instanceof RateLimitError) {
      return new Refusal(429, "RATE_LIMITED", message, error.retryAfter);
    }
    if (error instanceof InsufficientCreditsError) {
      return new Refusal(503, "NO_CREDITS", "All the try-ons are used up.");
    }
  }
  // The visitor can do nothing about the rest, but whoever runs the site can.
  console.error("Try-on failed:", error instanceof ClothsyError ? error.code : error);
  return unavailable();
}

/** Runs a request and turns whatever goes wrong into an answer that says what to do. */
export async function answer(status: number, run: () => Promise<object | void>) {
  const headers = new Headers({ "Cache-Control": "no-store" });
  try {
    const result = await run();
    if (result instanceof Response) return result;
    return result ? Response.json(result, { status, headers }) : new Response(null, { status, headers });
  } catch (error) {
    const { status, code, message, retryAfter } = toRefusal(error);
    if (retryAfter !== undefined) headers.set("Retry-After", String(retryAfter));
    return Response.json({ code, message }, { status, headers });
  }
}
