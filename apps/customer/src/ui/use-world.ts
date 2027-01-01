// How a page speaks to the studio world behind it. Kept apart from the world itself so any small piece can use it.
import { createElement, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Platform } from "react-native";
import type { Scene } from "../lib/world";
import { hourOf } from "../lib/world-space";
import { pinTo, wish } from "../lib/world-state";

const web = Platform.OS === "web";

/** While this page is open the world shows this (null: nothing to say). `rank` 0 is the plain frame of a page, 1 what the page itself asks for. */
export function useWorld(scene: Partial<Scene> | null, rank = 1): void {
  const key = scene ? JSON.stringify(scene) : null;
  useEffect(() => (web && key ? wish(JSON.parse(key) as Partial<Scene>, rank) : undefined), [key, rank]);
}
/** The light of the hour the customer picked: cool morning, clear midday, amber evening. */
export function WorldHour({ time }: { time: string | null | undefined }) { useWorld({ hour: time ? hourOf(time) : null }); return null; }
/** Something to touch at a place in the hall. Laid over the page, so it scrolls with it. */
export function AtPlace({ at, scroll, children }: { at: readonly [number, number, number]; scroll: () => number; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null), key = at.join();
  useEffect(() => (el.current ? pinTo(el.current, at, scroll) : undefined), [key]);
  return web ? createElement("div", { ref: el, style: { position: "absolute", left: 0, top: 0, width: 0, height: 0, visibility: "hidden" } as CSSProperties }, children) : null;
}
