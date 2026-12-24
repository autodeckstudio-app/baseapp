"use client";

// The office opening: after a sign-in, the closed shutter stays over the app while the first page loads,
// then rolls up. It never plays on an ordinary visit, and people who ask for reduced motion skip it.
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ShutterOpening, reducedMotion } from "@autodeck/ui/web";

const FLAG = "autodeck-opening";
const EVENT = "autodeck:opening";
const PAGE_MS = 250;
const LONGEST_MS = 10000;

/** Called on the tap, so the opening also plays when Google sends the person back on a fresh page load. */
export function markOpening(): void { try { sessionStorage.setItem(FLAG, "1"); } catch { /* no opening, sign-in still works */ } }

/** Called once signed in. Does nothing unless this visit began with a tap on the button. */
export function startOpening(): void {
  try {
    if (sessionStorage.getItem(FLAG) !== "1") return;
    sessionStorage.removeItem(FLAG);
    const box = document.querySelector("[data-shutter]")?.getBoundingClientRect();
    if (box && !reducedMotion()) window.dispatchEvent(new CustomEvent(EVENT, { detail: box.bottom }));
  } catch { /* the page opens without it */ }
}

export function ShutterLayer() {
  const path = usePathname();
  const [height, setHeight] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const gone = useCallback(() => { setHeight(null); setOpen(false); }, []);
  useEffect(() => {
    const start = (e: Event) => { setOpen(false); setHeight((e as CustomEvent<number>).detail); };
    window.addEventListener(EVENT, start);
    return () => window.removeEventListener(EVENT, start);
  }, []);
  useEffect(() => {
    if (height === null) return;
    // It rolls up only once the first page is there. If that page never comes, the layer goes away without
    // moving: the sign-in page behind it shows the same closed shutter, with its button free again.
    const t = path === "/login" ? window.setTimeout(gone, LONGEST_MS) : window.setTimeout(() => setOpen(true), PAGE_MS);
    return () => window.clearTimeout(t);
  }, [height, path, gone]);
  return height === null ? null : <ShutterOpening height={height} open={open} onGone={gone} />;
}
