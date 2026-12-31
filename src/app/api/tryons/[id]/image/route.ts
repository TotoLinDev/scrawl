import { requireAccess } from "@/lib/access";
import { answer, getImage } from "@/lib/tryon";

/** The finished image, only for someone who has entered the access code. */
export function GET(_request: Request, { params }: RouteContext<"/api/tryons/[id]/image">) {
  return answer(200, async () => {
    await requireAccess();
    return getImage((await params).id);
  });
}
