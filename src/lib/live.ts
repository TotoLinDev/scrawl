/** Browser side of the live try-on. The server side is in tryon.ts. */

export type Service = "available" | "needs_code" | "unavailable";

export async function askService(): Promise<Service> {
  try {
    const response = await fetch("/api/status");
    return ((await response.json()) as { liveTryOn: Service }).liveTryOn;
  } catch {
    return "unavailable";
  }
}

/** Returns what went wrong, or null when the code is right. */
export async function enterCode(code: string): Promise<string | null> {
  try {
    const response = await fetch("/api/access", { method: "POST", body: JSON.stringify({ code }) });
    return response.ok ? null : ((await response.json()) as { message: string }).message;
  } catch {
    return "SCRAWL did not answer. Check your connection and try again.";
  }
}

export type Order = {
  photo: Blob;
  tee: Blob;
  /** Asking again with the same id never makes, or counts, a second try-on. */
  requestId: string;
};

export type Outcome =
  | { kind: "ready"; image: string }
  | { kind: "bad-photo"; message: string }
  | { kind: "needs-code" }
  | { kind: "no-try-on"; message: string };

type Reply = {
  id: string;
  status: "pending" | "success" | "failed";
  resultUrl: string;
  code: string;
  message: string;
};

const ASK_EVERY = 3_000;
const GIVE_UP_AFTER = 180_000;
const TOO_LONG = "The try-on took too long.";
const PHOTO_CODES = ["PHOTO_REJECTED", "IMAGE_TOO_LARGE", "UNSUPPORTED_IMAGE"];

/** Sends the photo and waits for the try-on. Returns null when `signal` stopped it. */
export async function makeTryOn(order: Order, signal: AbortSignal): Promise<Outcome | null> {
  const timeUp = new AbortController();
  const timer = setTimeout(() => timeUp.abort(), GIVE_UP_AFTER);
  const outcome = await follow(order, AbortSignal.any([signal, timeUp.signal]));
  clearTimeout(timer);
  if (signal.aborted) return null;
  return outcome ?? { kind: "no-try-on", message: TOO_LONG };
}

/** Returns null when stopped. */
async function follow(order: Order, signal: AbortSignal): Promise<Outcome | null> {
  const form = makeForm(order);
  let id: string | null = null;
  while (!signal.aborted) {
    try {
      const response: Response = id
        ? await fetch(`/api/tryons/${encodeURIComponent(id)}`, { signal })
        : await fetch("/api/tryons", { method: "POST", body: form, signal });
      const reply = (await response.json()) as Reply;
      if (response.ok) {
        id = reply.id;
        if (reply.status === "success") return { kind: "ready", image: reply.resultUrl };
        if (reply.status === "failed") return { kind: "bad-photo", message: reply.message };
      } else if (reply.code === "ACCESS_REQUIRED") {
        return { kind: "needs-code" };
      } else if (!id) {
        const kind = PHOTO_CODES.includes(reply.code) ? "bad-photo" : "no-try-on";
        return { kind, message: reply.message };
      }
      // Once a try-on has started, it goes on even if asking about it fails for a while.
    } catch {
      // The connection was lost, or the wait was stopped.
    }
    await pause(signal);
  }
  return null;
}

function makeForm({ photo, tee, requestId }: Order) {
  const form = new FormData();
  form.set("photo", photo, "photo.jpg");
  form.set("tee", tee, "tee.jpg");
  form.set("requestId", requestId);
  // Only people who checked both boxes get this far.
  form.set("adult", "true");
  form.set("consent", "true");
  return form;
}

function pause(signal: AbortSignal) {
  return new Promise<void>((done) => {
    if (signal.aborted) return done();
    const timer = setTimeout(done, ASK_EVERY);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      done();
    });
  });
}
