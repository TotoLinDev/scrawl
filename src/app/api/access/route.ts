import { enterCode } from "@/lib/access";
import { refuseOtherSites } from "@/lib/refusal";
import { answer } from "@/lib/tryon";

/** Takes `{ code }`. The right one opens try-ons for a day. */
export function POST(request: Request) {
  return answer(204, async () => {
    refuseOtherSites(request);
    const body = await request.json().catch(() => null);
    await enterCode(body?.code);
  });
}
