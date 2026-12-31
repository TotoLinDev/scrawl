/** What a browser gets instead of a result. The message can be shown as it is. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
  }
}

export const unavailable = () =>
  new Refusal(
    503,
    "UNAVAILABLE",
    "Try-on is down right now. Your drawing is safe, so try again later.",
  );

/** Browsers name the site that sends a request. */
export function refuseOtherSites({ headers }: Request) {
  const origin = headers.get("origin");
  if (origin !== null && URL.parse(origin)?.host !== headers.get("host")) {
    throw new Refusal(403, "FORBIDDEN", "This only works from SCRAWL itself.");
  }
}
