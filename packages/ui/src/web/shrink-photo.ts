// Phone cameras make 3 to 8 MB photos. A 1600px JPEG shows every mark and sends in seconds on 4G.
const MAX_SIDE = 1600;
// The web build has these; the app's types leave them out.
type Bitmap = { width: number; height: number; close: () => void };
type Canvas = { width: number; height: number; getContext: (kind: "2d") => { drawImage: (image: Bitmap, x: number, y: number, w: number, h: number) => void }; toBlob: (done: (b: Blob | null) => void, type: string, quality: number) => void };
const web = globalThis as unknown as { createImageBitmap: (b: Blob, o: object) => Promise<Bitmap>; document: { createElement: (tag: "canvas") => Canvas } };

/** The size a photo is drawn at: the long side at most 1600px, never made bigger. */
export function fitPhoto(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Falls back to the photo as it is when the browser cannot redraw it: a big photo beats no photo. */
export async function shrinkPhoto(photo: Blob): Promise<Blob> {
  try {
    const image = await web.createImageBitmap(photo, { imageOrientation: "from-image" });
    const size = fitPhoto(image.width, image.height);
    const canvas = Object.assign(web.document.createElement("canvas"), size);
    canvas.getContext("2d").drawImage(image, 0, 0, size.width, size.height);
    image.close();
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82));
    return small && small.size < photo.size ? small : photo;
  } catch {
    return photo;
  }
}
