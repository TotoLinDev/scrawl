import { Refusal, unavailable } from "@/lib/refusal";

const DAY = 24 * 60 * 60;
// The counter can share a database with another project, so every key says whose it is.
const USED = "scrawl:used";
const requestKey = (requestId: string) => `scrawl:request:${requestId}`;
const tryOnKey = (id: string) => `scrawl:tryon:${id}`;

/** Throws while the limit or the counter is missing, so forgetting them locks everyone out. */
export function requireAllowance() {
  const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
  const limit = Number(process.env.LIVE_TRYON_LIMIT);
  if (!url || !token || !(limit > 0)) throw unavailable();
  return { url, token, limit };
}

/** Runs one Redis command at Upstash. */
async function redis<T>(...command: (string | number)[]) {
  const { url, token } = requireAllowance();
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(5_000),
  });
  const { result, error } = (await response.json()) as { result: T; error?: string };
  if (!response.ok || error) throw new Error(`Counter: ${error ?? response.status}`);
  return result;
}

export async function hasSomeLeft() {
  const { limit } = requireAllowance();
  return Number(await redis<string | null>("GET", USED)) < limit;
}

/**
 * Takes one live try-on for this request, or throws when none are left.
 * Returns the id of the try-on if the request already started one.
 * It counts up before it checks: if anything stops halfway, too many are counted, never too few.
 */
export async function takeOne(requestId: string) {
  const { limit } = requireAllowance();
  const earlier = await redis<string | null>("GET", requestKey(requestId));
  if (earlier !== null) return earlier || undefined;
  if ((await redis<number>("INCR", USED)) > limit) {
    await redis("DECR", USED);
    throw new Refusal(503, "NO_CREDITS", "All the try-ons are used up.");
  }
  const isFirst = await redis("SET", requestKey(requestId), "", "NX", "EX", DAY);
  if (!isFirst) await redis("DECR", USED);
}

/** Remembers which try-on belongs to the request, and the other way round. */
export async function remember(requestId: string, id: string) {
  await redis("SET", requestKey(requestId), id, "EX", DAY);
  await redis("SET", tryOnKey(id), requestId, "EX", DAY);
}

/** Only the first call for a request counts. */
export async function giveBack(requestId: string) {
  if (await redis<number>("DEL", requestKey(requestId))) await redis("DECR", USED);
}

export async function giveBackFailed(id: string) {
  const requestId = await redis<string | null>("GET", tryOnKey(id));
  if (requestId) await giveBack(requestId);
}
