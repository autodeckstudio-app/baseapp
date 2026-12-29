import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "@autodeck/ui/web";
import { openHall } from "../lib/studio-hall";

const WIDE = "(min-width: 760px) and (min-aspect-ratio: 1/1)";
type Phone = Navigator & { connection?: { saveData?: boolean } };
/** The live studio behind the sign-in. Reduce Motion, data saver or no 3D: one still picture of the same room. */
export function StudioHall() {
  const box = useRef<HTMLDivElement>(null);
  const [still, setStill] = useState(false);
  useEffect(() => {
    if (reducedMotion() || (navigator as Phone).connection?.saveData === true) { setStill(true); return; }
    const shape = matchMedia(WIDE);
    let stop = new AbortController();
    const start = () => {
      stop.abort(); const mine = stop = new AbortController();
      if (box.current) openHall(box.current, shape.matches ? "wide" : "tall", mine.signal, () => setStill(true)).catch(() => { if (!mine.signal.aborted) setStill(true); });
    };
    start(); shape.addEventListener("change", start);
    return () => { shape.removeEventListener("change", start); stop.abort(); };
  }, []);
  return (
    <div ref={box} aria-hidden="true" className="si-pic">
      {still ? <picture><source media={WIDE} srcSet="/sign-in/wide-still.webp" /><img className="si-pic si-still" src="/sign-in/tall-still.webp" alt="" /></picture> : null}
    </div>
  );
}
