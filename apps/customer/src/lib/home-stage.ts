// What Home's scene says and offers, in one place: one headline, one short line, one main action and one other.
// A live event wins, then what the car is due for. Nothing here is guessed: every value comes from the screen's reads.
import type { Booking } from "@autodeck/core";
import type { CareRing } from "./home-care";
import type { NavIconName } from "../ui/NavIcon";

/** Booked but not paid: the time is only held for a few minutes, so paying is what every page asks for. */
export const PAY_TO_KEEP = "Pay to keep your time";
export const waitsForPay = (b: Pick<Booking, "status" | "payMode" | "paymentStatus" | "order">): boolean => b.status === "PENDING" && b.payMode === "online" && !b.order && (b.paymentStatus ?? "unpaid") === "unpaid";

export type HomeAct = "event" | "book" | "services" | "message" | "directions" | "addCar";
/** With an icon it is a quiet action beside the headline; without one it is the step to take, in words. */
export type HomeStep = { label: string; act: HomeAct; icon?: NavIconName };
export type HomeStage = { picture: "car" | "covered" | "dark"; title: string; sub: string | null; main: HomeStep | null; other: HomeStep | null; /** Tags on the car lead to the care for that part. */ tags: boolean };
export type HomeStageInput = {
  hasCar: boolean;
  event: { kicker: string; title: string; detail: string; stays?: boolean | undefined; ready?: string | null | undefined; /** Minutes until the time the studio set. */ minutes?: number | null | undefined; done?: boolean | undefined; day?: string | null | undefined } | null;
  headline: string;
  need: boolean;
  book: string | null;
  shine: CareRing | null;
  directions: boolean;
};

export function homeStage(p: HomeStageInput): HomeStage {
  if (!p.hasCar) return { picture: "dark", title: "Your car goes here", sub: null, main: { label: "Add your car", act: "addCar" }, other: { label: "Look around", act: "services", icon: "search" }, tags: false };
  const e = p.event;
  if (e?.kicker === "Live now" && e.done) return { picture: "covered", title: "It is ready", sub: null, main: { label: "Unveil it", act: "event" }, other: p.directions ? { label: "Directions", act: "directions", icon: "pin" } : null, tags: false };
  if (e?.kicker === "Live now") {
    const soon = typeof e.minutes === "number" && e.minutes > 0 && e.minutes <= 120;
    return { picture: "car", title: soon ? `${e.minutes} min to go` : e.title, sub: soon ? e.title : e.ready ? `${e.stays ? "Goes home" : "Ready by"} ${e.ready}` : e.detail || null, main: { label: "Watch it", act: "event", icon: "watch" }, other: { label: "Message us", act: "message", icon: "chat" }, tags: false };
  }
  if (e?.kicker === "Next visit") return { picture: "car", title: e.detail === PAY_TO_KEEP ? PAY_TO_KEEP : e.detail !== "Confirmed" ? "Not confirmed yet" : e.day ? `See you ${e.day}` : "See you soon", sub: e.title, main: e.detail === PAY_TO_KEEP ? { label: "Pay now", act: "event" } : { label: "See the visit", act: "event", icon: "bookings" }, other: p.directions ? { label: "Directions", act: "directions", icon: "pin" } : null, tags: false };
  if (e?.kicker === "Needs your OK") return { picture: "car", title: "We need your yes", sub: e.title, main: { label: "See it", act: "event" }, other: { label: "Message us", act: "message", icon: "chat" }, tags: false };
  if (e) return { picture: "car", title: e.kicker === "Payment due" ? "Your bill is ready" : e.title, sub: e.kicker === "Payment due" ? null : e.detail, main: e.kicker === "Payment due" ? { label: "See the bill", act: "event" } : { label: "See the visit", act: "event", icon: "bookings" }, other: { label: "Message us", act: "message", icon: "chat" }, tags: false };
  const washed = p.shine?.value !== null && p.shine?.value !== undefined;
  return {
    picture: "car",
    title: p.need ? p.headline : washed ? p.headline : p.book ? "Start with a wash" : p.headline,
    sub: washed ? `Last wash ${p.shine!.detail.toLowerCase()}` : null,
    main: p.book ? { label: p.book, act: "book" } : { label: "See services", act: "services" },
    other: null,
    tags: true,
  };
}

/** "today", "tomorrow", "on Friday" within a week, else "on 6 January". Dates are YYYY-MM-DD in studio time. */
export function dayWords(date: string, today: string): string {
  const at = Date.parse(`${date}T00:00:00Z`), from = Date.parse(`${today}T00:00:00Z`), days = Math.round((at - from) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  const d = new Date(at);
  if (days > 1 && days < 7) return `on ${d.toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" })}`;
  return `on ${d.getUTCDate()} ${d.toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" })}`;
}
