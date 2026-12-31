import { requireAccess } from "@/lib/access";
import { answer, checkTryOn } from "@/lib/tryon";

/** Says how far a try-on is. */
export function GET(_request: Request, { params }: RouteContext<"/api/tryons/[id]">) {
  return answer(200, async () => {
    await requireAccess();
    return checkTryOn((await params).id);
  });
}
