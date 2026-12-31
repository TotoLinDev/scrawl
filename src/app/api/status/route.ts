import { connection } from "next/server";
import { answer, liveTryOn } from "@/lib/tryon";

/** Says whether live try-ons are "available", "needs_code" or "unavailable" for this visitor. */
export async function GET() {
  // Otherwise the answer would be worked out once, during the build.
  await connection();
  return answer(200, async () => ({ liveTryOn: await liveTryOn() }));
}
