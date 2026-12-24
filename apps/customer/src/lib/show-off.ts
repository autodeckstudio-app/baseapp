// "Show it off": a picture of the finished car to send to friends. Drawn on the phone; nothing is uploaded and no plate is on it.
import { Platform, Share } from "react-native";
import type { CarPaint } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import { carShot } from "./car-shots";

const picture = (src: string) => new Promise<HTMLImageElement>((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = fail; i.src = src; });

async function poster(paint: CarPaint, car: string): Promise<File | null> {
  const img = await picture(carShot(paint, "hero"));
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1440;
  const x = c.getContext("2d");
  if (!x) return null;
  x.drawImage(img, 0, 0, c.width, c.height);
  const g = x.createLinearGradient(0, 900, 0, 1440); g.addColorStop(0, "transparent"); g.addColorStop(1, stage.deep);
  x.fillStyle = g; x.fillRect(0, 900, 1080, 540);
  x.textAlign = "center"; x.fillStyle = stage.onNight;
  x.font = "800 84px Montserrat, sans-serif"; x.fillText(car, 540, 1240, 960);
  x.font = "600 34px Montserrat, sans-serif"; x.fillText("AUTODECK, AHMEDABAD", 540, 1320);
  const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", 0.9));
  return blob ? new File([blob], "my-car.jpg", { type: "image/jpeg" }) : null;
}

export type ShowOffResult = "shared" | "saved" | "failed";
/** Opens the phone's own share sheet with the picture; a browser without one saves it instead. */
export async function showItOff(paint: CarPaint, car: string): Promise<ShowOffResult> {
  if (Platform.OS !== "web") { try { await Share.share({ message: `${car}, fresh from AutoDeck.` }); return "shared"; } catch { return "failed"; } }
  try {
    const file = await poster(paint, car);
    if (!file) return "failed";
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return "shared"; } catch (e) { if ((e as Error).name === "AbortError") return "shared"; }
    }
    const url = URL.createObjectURL(file), a = document.createElement("a");
    a.href = url; a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return "saved";
  } catch { return "failed"; }
}
