import { PRINT } from "./pen";

/** Where the tee lies on the photo, in parts of the picture's width and height. */
export type Place = { x: number; y: number; size: number; turn: number };

/** The camera shows the tee here too, so whoever stands in it finds it fitting. */
export const START: Place = { x: 0.5, y: 0.67, size: 0.84, turn: 0 };

/** The tee's height, compared with its width. */
const SHAPE = PRINT.height / PRINT.width;

/** The same place on a photo that leaves part of its box empty. The tee never fills a wide one. */
export function startOn({ naturalWidth, naturalHeight, clientWidth, clientHeight }: HTMLImageElement) {
  const scale = Math.min(clientWidth / naturalWidth, clientHeight / naturalHeight);
  const [width, height] = [naturalWidth * scale, naturalHeight * scale];
  return {
    ...START,
    y: (START.y * height) / clientHeight,
    size: Math.min(START.size * width, (0.68 * height) / SHAPE) / clientWidth,
  };
}

export const MARK = "Sticker, not a try-on";

/** The photo with the tee on it, just as on screen: `photo` fits its box and touches the top. */
export async function stickerPicture(photo: HTMLImageElement, tee: HTMLImageElement, place: Place) {
  await Promise.all([photo.decode(), tee.decode()]);
  const { naturalWidth: width, naturalHeight: height, clientWidth, clientHeight } = photo;
  const scale = Math.max(width / clientWidth, height / clientHeight);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw");
  context.drawImage(photo, 0, 0);

  const left = (clientWidth * scale - width) / 2;
  const teeWidth = place.size * clientWidth * scale;
  const teeHeight = (teeWidth * tee.naturalHeight) / tee.naturalWidth;
  context.save();
  context.translate(place.x * clientWidth * scale - left, place.y * clientHeight * scale);
  context.rotate((place.turn * Math.PI) / 180);
  context.shadowColor = "rgb(0 0 0 / 0.3)";
  context.shadowBlur = 10 * scale;
  context.shadowOffsetY = 6 * scale;
  context.drawImage(tee, -teeWidth / 2, -teeHeight / 2, teeWidth, teeHeight);
  context.restore();

  const letters = Math.round(width / 28);
  context.font = `600 ${letters}px ${getComputedStyle(document.body).fontFamily}`;
  const markWidth = context.measureText(MARK).width + letters * 1.4;
  const markHeight = letters * 2;
  context.fillStyle = "#ffffff";
  context.fillRect(width - markWidth, height - markHeight, markWidth, markHeight);
  context.fillStyle = "#111111";
  context.textBaseline = "middle";
  context.fillText(MARK, width - markWidth + letters * 0.7, height - markHeight / 2);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture"))), "image/jpeg", 0.9);
  });
}
