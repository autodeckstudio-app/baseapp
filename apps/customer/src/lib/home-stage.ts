// What Home's scene says and offers, in one place: one headline, one short line, one main action and one other.
// A live event wins, then what the car is due for. Nothing here is guessed: every value comes from the screen's reads.
import type { CareRing } from "./home-care";

export type HomeAct = "event" | "book" | "services" | "message" | "directions" | "addCar";
export type HomeStage = { picture: "car" | "covered" | "dark"; title: string; sub: string | null; main: { label: string; act: HomeAct } | null; other: { label: string; act: HomeAct } | null; /** Tags on the car lead to the care for that part. */ tags: boolean };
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
  if (!p.hasCar) return { picture: "dark", title: "Your car goes here", sub: null, main: { label: "Add your car", act: "addCar" }, other: { label: "Look around", act: "services" }, tags: false };
  const e = p.event;
  if (e?.kicker === "Live now" && e.done) return { picture: "covered", title: "It is ready", sub: null, main: { label: "Unveil it", act: "event" }, other: p.directions ? { label: "Directions", act: "directions" } : null, tags: false };
  if (e?.kicker === "Live now") {
    const soon = typeof e.minutes === "number" && e.minutes > 0 && e.minutes <= 120;
    return { picture: "car", title: soon ? `${e.minutes} min to go` : e.title, sub: soon ? e.title : e.ready ? `${e.stays ? "Goes home" : "Ready by"} ${e.ready}` : e.detail || null, main: { label: "Watch it", act: "event" }, other: { label: "Message us", act: "message" }, tags: false };
  }
  if (e?.kicker === "Next visit") return { picture: "car", title: e.detail !== "Confirmed" ? "Not confirmed yet" : e.day ? `See you ${e.day}` : "See you soon", sub: e.title, main: { label: "See the visit", act: "event" }, other: p.directions ? { label: "Directions", act: "directions" } : null, tags: false };
  if (e?.kicker === "Needs your OK") return { picture: "car", title: "We need your yes", sub: e.title, main: { label: "See it", act: "event" }, other: { label: "Message us", act: "message" }, tags: false };
  if (e) return { picture: "car", title: e.kicker === "Payment due" ? "Your bill is ready" : e.title, sub: e.kicker === "Payment due" ? null : e.detail, main: { label: e.kicker === "Payment due" ? "See the bill" : "See the visit", act: "event" }, other: { label: "Message us", act: "message" }, tags: false };
  const washed = p.shine?.value !== null && p.shine?.value !== undefined;
  return {
    picture: "car",
    title: p.need ? p.headline : washed ? p.headline : p.book ? "Start with a wash" : p.headline,
    sub: washed ? `Last wash ${p.shine!.detail.toLowerCase()}` : null,
    main: p.book ? { label: p.book, act: "book" } : { label: "See services", act: "services" },
    other: p.book ? { label: "Something else", act: "services" } : null,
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
