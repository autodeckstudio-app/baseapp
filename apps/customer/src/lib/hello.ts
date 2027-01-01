/** "Good morning, Meet": the hour on the customer's own phone, and the first name only. */
export function hello(now: Date, name: string | null | undefined): string {
  const h = now.getHours(), part = h < 12 ? "morning" : h < 17 ? "afternoon" : "evening", first = (name ?? "").trim().split(/\s+/)[0];
  return `Good ${part}${first ? `, ${first}` : ""}`;
}
