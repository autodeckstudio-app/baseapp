// The picture a customer sends from "Show it off": 1080 by 1350, drawn in the browser. Nothing is uploaded.
const W = 1080, H = 1350;

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new window.Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("picture")); i.src = src; });

export async function carPicture(src: string, name: string, logo: string): Promise<File> {
  const [car, mark] = await Promise.all([load(src), load(logo)]);
  await document.fonts?.load("700 64px Montserrat").catch(() => undefined);
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("picture");
  const k = Math.max(W / car.naturalWidth, H / car.naturalHeight), w = car.naturalWidth * k, h = car.naturalHeight * k;
  c.drawImage(car, (W - w) / 2, (H - h) / 2, w, h);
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
