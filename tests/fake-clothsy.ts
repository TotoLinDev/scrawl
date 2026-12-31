import { createServer, type IncomingMessage } from "node:http";

/** Must match CLOTHSY_BASE_URL in playwright.config.ts. */
const PORT = 3199;

/** A buffer is sent as it is, anything else as JSON. */
type Answer = { status: number; body: object | Buffer; headers?: Record<string, string> };
type Call = { path: string; headers: IncomingMessage["headers"]; body: Buffer };

/**
 * A stand-in for the Clothsy service, following its public API pages. It makes no try-on images.
 * Like the real one, it starts and charges only once for the same Idempotency-Key.
 */
export async function startFakeClothsy() {
  const calls: Call[] = [];
  const planned = new Map<string, Answer[]>();
  const started = new Map<string, string>();

  const usual = (path: string, { headers }: Call): Answer => {
    if (path === "POST /images") {
      return { status: 201, body: { id: `img_${calls.length}`, expiresAt: "2027-01-01T00:00:00Z" } };
    }
    if (path === "POST /tryons") {
      const key = String(headers["idempotency-key"]);
      if (!started.has(key)) started.set(key, `try_${started.size + 1}`);
      const id = started.get(key);
      return { status: 202, body: { id, status: "pending", pollUrl: `/api/v1/tryons/${id}` } };
    }
    return { status: 200, body: { id: path.split("/").pop(), status: "pending", resultUrl: null } };
  };

  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const path = `${request.method} ${request.url?.replace("/api/v1", "")}`;
    const call = { path, headers: request.headers, body: Buffer.concat(chunks) };
    calls.push(call);
    const { status, body, headers } = planned.get(path)?.shift() ?? usual(path, call);
    response.writeHead(status, { "content-type": "application/json", ...headers });
    response.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
  });
  await new Promise<void>((done) => server.listen(PORT, "127.0.0.1", done));

  return {
    /** Answers the next calls to `path`, such as "POST /images", with these instead of the usual. */
    plan: (path: string, ...answers: Answer[]) => planned.set(path, answers),
    calls: (path: string) => calls.filter((call) => call.path === path),
    allCalls: () => calls.length,
    credits: () => started.size,
    reset() {
      calls.length = 0;
      planned.clear();
      started.clear();
    },
    stop: () => new Promise((done) => server.close(done)),
  };
}

/** The real one keeps results at a public address for a day. */
export const RESULT_URL = `http://127.0.0.1:${PORT}/results/try_1.jpg`;

export const success: Answer = {
  status: 200,
  body: { id: "try_1", status: "success", resultUrl: RESULT_URL },
};

export const picture = (body: Buffer, type = "image/jpeg"): Answer => ({
  status: 200,
  body,
  headers: { "content-type": type },
});

export const refusal = (status: number, code: string, headers?: Record<string, string>): Answer => ({
  status,
  body: { error: `Clothsy says ${code}`, code },
  headers,
});
