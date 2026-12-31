export type CameraProblem = "blocked" | "missing" | "stopped" | "failed";

/** Opens the camera that faces the user. Lying-down pictures are cropped later. */
export async function openCamera() {
  if (!navigator.mediaDevices) throw new DOMException("No camera access", "NotFoundError");
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1440 } },
  });
}

export function closeCamera(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

export function cameraProblem(error: unknown): CameraProblem {
  const name = error instanceof Error || error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "blocked";
  if (name === "NotFoundError") return "missing";
  return "failed";
}
