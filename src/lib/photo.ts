/** Clothsy takes JPEG or PNG up to 4 MB. A JPEG of this size stays far below that. */
const MAX_SIDE = 1600;

type Area = { left: number; top: number; width: number; height: number };

/**
 * Makes a smaller, upright JPEG.
 * Drawing it again leaves out everything stored with the original, such as the location.
 * Throws when the browser cannot open the file.
 */
export async function preparePhoto(file: Blob) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = bitmap;
  const photo = await makeJpeg(bitmap, { left: 0, top: 0, width, height });
  bitmap.close();
  return photo;
}

/** Photographs the part of the camera picture that is on screen, which fills its box. */
export function capturePhoto(video: HTMLVideoElement) {
  const { videoWidth, videoHeight, clientWidth, clientHeight } = video;
  const scale = Math.min(videoWidth / clientWidth, videoHeight / clientHeight);
  const width = clientWidth * scale;
  const height = clientHeight * scale;
  const left = (videoWidth - width) / 2;
  const top = (videoHeight - height) / 2;
  return makeJpeg(video, { left, top, width, height });
}

async function makeJpeg(source: CanvasImageSource, { left, top, width, height }: Area) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.imageSmoothingQuality = "high";
  // JPEG has no transparency, and clear areas would turn black.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, left, top, width, height, 0, 0, canvas.width, canvas.height);
  const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
  if (!jpeg) throw new Error("No JPEG");
  return jpeg;
}
