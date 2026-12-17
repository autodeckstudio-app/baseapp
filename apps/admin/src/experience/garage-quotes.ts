// Plain time words for the Garage quotes page.

/** "12:40 pm" for today, otherwise "14 Dec, 12:40 pm", in Indian time. */
export function sentAt(iso: string, now: Date = new Date()): string {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const t = new Date(iso);
  const time = t.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase();
  if (day(t) === day(now)) return time;
  return `${t.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })}, ${time}`;
}
