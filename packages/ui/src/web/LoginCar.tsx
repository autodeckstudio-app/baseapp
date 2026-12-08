// The car that drives in above every sign-in screen (Customer, Studio and Admin). Web only: plain DOM elements, so it
// renders the same under react-native-web and Next. One small muted video plays once and holds on the last frame;
// people who ask for reduced motion (or whose browser cannot play it) get that last frame as a still picture.
// 3D car: "Range Rover Sport 2018" by diw3d (https://sketchfab.com/diwdiw), CC BY 4.0. Credit is shown in About.
import { createElement, useEffect, useState } from "react";

type Browser = { matchMedia?: (q: string) => { matches: boolean } };
const browser = (): Browser | null => ((globalThis as { window?: Browser }).window ?? null);

export const LOGIN_CAR_CREDIT = "3D car: Range Rover Sport 2018 by diw3d, CC BY 4.0";

export function LoginCar({ video = "/login-car.mp4", still = "/login-car-rest.jpg", flat = false, play = true }: { video?: string; still?: string; flat?: boolean; play?: boolean }) {
  const [vid, setVid] = useState<{ currentTime: number; play: () => Promise<void> | void } | null>(null);
  useEffect(() => { if (play && vid) { try { vid.currentTime = 0; if (flat) (vid as unknown as { playbackRate: number }).playbackRate = 0.7; void Promise.resolve(vid.play()).catch(() => undefined); } catch { /* still shows the poster */ } } }, [play, vid, flat]);
  const [still_, setStill] = useState(false);
  useEffect(() => { try { if (browser()?.matchMedia?.("(prefers-reduced-motion: reduce)").matches) setStill(true); } catch { /* play */ } }, []);
  const media = flat ? ({ display: "block", width: "100%", height: "auto", mixBlendMode: "multiply" } as const) : ({ display: "block", width: "105%", marginLeft: "4.9%", height: "auto" } as const);
  return createElement(
    "div",
    { "aria-hidden": true, style: { width: "100%", overflow: flat ? "visible" : "hidden", borderRadius: flat ? 0 : 28, background: flat ? "transparent" : "#FFFFFF", lineHeight: 0 } },
    still_
      ? createElement("img", { src: still, alt: "", style: media })
      : createElement("video", { src: video, poster: flat ? "/login-car-start.jpg" : still, ref: setVid, autoPlay: false, muted: true, playsInline: true, preload: "auto", onError: () => setStill(true), style: media }),
  );
}
