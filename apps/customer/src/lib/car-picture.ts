// The picture a customer sends from "Show it off": 1080 by 1350, drawn in the browser. Nothing is uploaded.
import { cutRoom } from "@autodeck/ui/tokens";

const W = 1080, H = 1350;

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new window.Image(); if (/^https?:/.test(src)) i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error("picture")); i.src = src; });

/** The same light as stageArt.floorLight, for the picture that leaves the phone. */
function floor(c: CanvasRenderingContext2D, ground: number) {
  c.fillStyle = cutRoom.wall; c.fillRect(0, 0, W, H);
  for (const [y, rx, ry, light] of [[ground - H * 0.18, W * 0.72, H * 0.34, cutRoom.light], [ground + H * 0.04, W * 0.62, H * 0.17, cutRoom.pool]] as const) {
    c.save(); c.translate(W / 2, y); c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, light); g.addColorStop(1, cutRoom.clear);
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  }
}

/** `cut`: the car alone on see-through ground, see functions-pictures; it gets the studio floor here. */
export async function carPicture(src: string, name: string, logo: string, cut = false): Promise<File> {
  const [car, mark] = await Promise.all([load(src), load(logo)]);
  await document.fonts?.load("700 64px Montserrat").catch(() => undefined);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("picture");
  const k = Math.max(W / car.naturalWidth, H / car.naturalHeight), w = car.naturalWidth * k, h = car.naturalHeight * k;
  if (cut) { floor(c, H * 0.62); c.drawImage(car, W * 0.02, H * 0.62 - W * 0.96 * 0.75 * (700 / 900), W * 0.96, W * 0.96 * 0.75); }
  else c.drawImage(car, (W - w) / 2, (H - h) / 2, w, h);
  const shade = c.createLinearGradient(0, H * 0.62, 0, H);
  shade.addColorStop(0, "rgba(8,9,11,0)"); shade.addColorStop(1, "rgba(8,9,11,.92)");
  c.fillStyle = shade; c.fillRect(0, 0, W, H);
  c.fillStyle = "white"; c.textAlign = "center";
  let size = 68;
  do { c.font = `700 ${size}px Montserrat, sans-serif`; size -= 4; } while (size > 32 && c.measureText(name).width > W - 120);
  c.fillText(name, W / 2, H - 150);
  const mw = 300, mh = (mw * mark.naturalHeight) / mark.naturalWidth;
  c.drawImage(mark, (W - mw) / 2, H - 105, mw, mh);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.9));
  if (!blob) throw new Error("picture");
  return new File([blob], `${name} at AutoDeck.jpg`, { type: "image/jpeg" });
}

/** The phone's own share sheet where there is one, else the picture is saved. Closing the sheet is not an error. */
export async function sendPicture(file: File, name: string): Promise<"shared" | "saved" | "closed"> {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return "shared"; }
    catch (e) { if ((e as { name?: string }).name === "AbortError") return "closed"; throw e; }
  }
  const url = URL.createObjectURL(file), a = document.createElement("a");
  a.href = url; a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "saved";
}
