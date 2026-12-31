import { requireAccess } from "@/lib/access";
import { Refusal, refuseOtherSites } from "@/lib/refusal";
import { answer, startTryOn } from "@/lib/tryon";

const REQUEST_ID = /^[A-Za-z0-9_-]{8,128}$/;

/** Starts a try-on. The form has `photo`, `tee`, `requestId`, `adult` and `consent`. */
export function POST(request: Request) {
  return answer(202, async () => {
    refuseOtherSites(request);
    await requireAccess();
    const form = await request.formData().catch(() => {
      throw badRequest();
    });
    if (form.get("adult") !== "true" || form.get("consent") !== "true") {
      const message = "Please confirm that you are 18 or older and agree to this use of your photo.";
      throw new Refusal(403, "CONSENT_REQUIRED", message);
    }
    const photo = form.get("photo");
    const tee = form.get("tee");
    const requestId = form.get("requestId");
    if (!(photo instanceof Blob) || !(tee instanceof Blob)) throw badRequest();
    if (typeof requestId !== "string" || !REQUEST_ID.test(requestId)) throw badRequest();
    return startTryOn({ photo, tee, requestId });
  });
}

const badRequest = () =>
  new Refusal(400, "BAD_REQUEST", "Something is missing. Please take the photo again.");
