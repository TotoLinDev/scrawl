import { PRINT } from "./pen";

/** The tee with the drawing on it. */
export type Tee = {
  /** Cut out, to show on any colour. */
  cutOut: Blob;
  /** On a plain ground like a shop's product photo, to send to the try-on service. */
  product: Blob;
};

const MARGIN = 120;
/** A little darker than the cloth, so its edge is clear. */
const GROUND = "#dcdde0";

export async function finishTee(cloth: HTMLImageElement, ink: HTMLCanvasElement): Promise<Tee> {
  await cloth.decode();
  const inkOnCloth = sheet();
  inkOnCloth.drawImage(ink, 0, 0);
  inkOnCloth.globalCompositeOperation = "destination-in";
  inkOnCloth.drawImage(cloth, 0, 0, PRINT.width, PRINT.height);

  const tee = sheet();
  tee.drawImage(cloth, 0, 0, PRINT.width, PRINT.height);
  // The ink sinks into the folds.
  tee.globalCompositeOperation = "multiply";
  tee.drawImage(inkOnCloth.canvas, 0, 0);

  const product = sheet(MARGIN);
  product.fillStyle = GROUND;
  product.fillRect(0, 0, product.canvas.width, product.canvas.height);
  product.drawImage(tee.canvas, MARGIN, MARGIN);

  const [cutOut, onGround] = await Promise.all([
    toBlob(tee.canvas, "image/png"),
    toBlob(product.canvas, "image/jpeg"),
  ]);
  return { cutOut, product: onGround };
}

function sheet(margin = 0) {
  const canvas = document.createElement("canvas");
  canvas.width = PRINT.width + 2 * margin;
  canvas.height = PRINT.height + 2 * margin;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw");
  return context;
}

function toBlob(canvas: HTMLCanvasElement, type: string) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture"))), type, 0.92);
  });
}
