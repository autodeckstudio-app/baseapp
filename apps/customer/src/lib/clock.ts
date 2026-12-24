/** A studio time the way customers say it: "13:30" is "1:30 pm". Anything else is passed through. */
export function clockTime(hhmm: string): string {
  const parts = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!parts) return hhmm;
  const hour = Number(parts[1]);
  return `${hour % 12 || 12}:${parts[2]} ${hour < 12 ? "am" : "pm"}`;
}
