const asFile = (picture: Blob, name: string) =>
  new File([picture], `${name}.${picture.type === "image/png" ? "png" : "jpg"}`, {
    type: picture.type,
  });

/** Phones hand a picture to other apps or to the photo library. Computers save it. */
export const canSharePictures = () =>
  "canShare" in navigator &&
  navigator.canShare({ files: [asFile(new Blob([], { type: "image/jpeg" }), "tee")] });

/** Passes the picture on byte for byte, so an AI label hidden in it stays. */
export async function keepPicture(picture: Blob, name: string) {
  const file = asFile(picture, name);
  if (canSharePictures()) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      // Closing the list of apps is no failure.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
