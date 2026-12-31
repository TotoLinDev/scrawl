import { createServer } from "node:http";

/** Must match KV_REST_API_URL in playwright.config.ts. */
const PORT = 3198;

/** A stand-in for the few Upstash Redis commands SCRAWL uses, over the same kind of requests. */
export async function startFakeUpstash() {
  const store = new Map<string, string>();
  const expiry = new Map<string, number>();
  const tokens = new Set<string | undefined>();
  let isBroken = false;

  const add = (key: string, by: number) => {
    const value = Number(store.get(key) ?? 0) + by;
    store.set(key, String(value));
    return value;
  };
  const run = ([command, key, value, ...options]: string[]) => {
    if (command === "GET") return store.get(key) ?? null;
    if (command === "INCR") return add(key, 1);
    if (command === "DECR") return add(key, -1);
    if (command === "DEL") return Number(store.delete(key));
    if (command !== "SET") throw new Error(`Not in the stand-in: ${command}`);
    if (options.includes("NX") && store.has(key)) return null;
    store.set(key, value);
    expiry.set(key, Number(options[options.indexOf("EX") + 1]));
    return "OK";
  };

  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    tokens.add(request.headers.authorization);
    response.writeHead(isBroken ? 500 : 200, { "content-type": "application/json" });
    const answer = isBroken
      ? { error: "ERR broken" }
      : { result: run(JSON.parse(Buffer.concat(chunks).toString()).map(String)) };
    response.end(JSON.stringify(answer));
  });
  await new Promise<void>((done) => server.listen(PORT, "127.0.0.1", done));

  return {
    used: () => Number(store.get("scrawl:used") ?? 0),
    entries: () => [...store].filter(([key]) => key !== "scrawl:used"),
    expiry: (key: string) => expiry.get(key),
    tokens,
    break: () => void (isBroken = true),
    reset() {
      store.clear();
      expiry.clear();
      tokens.clear();
      isBroken = false;
    },
    stop: () => new Promise((done) => server.close(done)),
  };
}
