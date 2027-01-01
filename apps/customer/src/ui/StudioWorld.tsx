// The studio world behind every page (owner, 1 Jan 2027): one live hall with the customer's own car in it. It is opened
// once, stays while pages come and go over it, and each page only says where in it we are. See lib/world.ts.
import { createElement, useEffect, useRef } from "react";
import { Platform } from "react-native";
import { useSegments } from "expo-router";
import { reducedMotion } from "@autodeck/ui/web";
import { useAuth } from "../hooks/useAuth";
import { WORLD_CSS } from "../lib/world-style";
import { forgetCar, hasCar, joinWorld, lastCar, showCar } from "../lib/world-state";
import { needsStill } from "../lib/world-pace";
import { watchTouches } from "../lib/page-move";

const web = Platform.OS === "web";
const SEEN = "autodeck.world.seen";
type Phone = Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
const weak = () => { const n = navigator as Phone; return needsStill() || reducedMotion() || n.connection?.saveData === true || (n.deviceMemory ?? 4) < 2; };
const wait = (ms: number) => new Promise<void>((ok) => { setTimeout(ok, ms); });

function addStyle(): void {
  if (!web || typeof document === "undefined" || document.getElementById("wd-style")) return;
  const s = document.createElement("style"); s.id = "wd-style"; s.textContent = WORLD_CSS; document.head.append(s);
}

export function StudioWorld() {
  const box = useRef<HTMLDivElement>(null), segs = useSegments() as string[], auth = useAuth();
  const inside = !!segs[0] && segs[0] !== "(auth)" && segs[0] !== "report", out = auth.status === "unauthenticated";
  useEffect(() => { if (out) forgetCar(); }, [out]);
  useEffect(() => {
    const here = box.current;
    if (!web || !inside || !here) return undefined;
    addStyle(); watchTouches();
    const stop = new AbortController(), root = document.documentElement, still = weak();
    let first = false; try { first = !localStorage.getItem(SEEN); } catch { /* no storage: the short entry */ }
    const full = first && location.pathname === "/";
    if (!still) root.dataset["entering"] = "1";
    const open = () => { delete root.dataset["entering"]; };
    // Words and buttons never wait for the picture longer than this.
    const late = setTimeout(open, full ? 4200 : 1400);
    void import("../lib/world").then(async ({ openWorld }) => {
      if (stop.signal.aborted) return;
      const w = openWorld(here, still, stop.signal), known = lastCar();
      if (known && !hasCar()) showCar(known);
      joinWorld(w);
      for (let i = 0; i < (full ? 14 : 3) && !hasCar(); i++) await wait(100);
      if (stop.signal.aborted) return;
      const skip = new Promise<void>((ok) => { addEventListener("pointerdown", () => ok(), { once: true, signal: stop.signal }); });
      await Promise.race([w.enter(full && hasCar()), skip]);
      try { if (hasCar()) localStorage.setItem(SEEN, "1"); } catch { /* next time again */ }
      open();
      void import("../lib/warm").then(({ warmPages }) => warmPages());
    }, open);
    return () => { clearTimeout(late); open(); joinWorld(null); stop.abort(); };
  }, [inside]);
  return web ? createElement("div", { ref: box, "aria-hidden": true, className: "wd", "data-testid": "studio-world" }) : null;
}
