// Presentation-only formatting helpers, local to the admin web app.
// Not imported from @autodeck/ui (RN components there would pull
// react-native into the Next.js bundle) - kept intentionally tiny and
// duplicated rather than shared, per apps/customer|studio's format.ts.

export function formatPaise(paise: number): string {
  // Display guard: a missing or non-finite amount prints "-" instead of "₹NaN". Finite values are unchanged.
  if (typeof paise !== "number" || !Number.isFinite(paise)) return "-";
  return `${paise < 0 ? "-" : ""}₹${(Math.abs(paise) / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 === 0 ? 0 : 2, maximumFractionDigits: paise % 100 === 0 ? 0 : 2 })}`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatDate(iso: string | null): string {
  if (!iso) return "-";
  const value = iso.length === 10 ? `${iso}T12:00:00Z` : iso;
  return new Date(value).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "10:30 am" in studio time. */
export function formatTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso)
    .toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true })
    .replace(/\s?(AM|PM)$/i, (m) => ` ${m.trim().toLowerCase()}`);
}

/** "Wednesday, 23 Sep" for a studio-day key "YYYY-MM-DD". */
export function formatDayLong(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

/** Studio-day key shifted by whole days. */
export function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

/** Today's studio-day key (Asia/Kolkata). */
export function studioToday(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/** Registration plate spaced the way it is painted: GJ 01 AB 1234. */
export function formatPlate(reg: string): string {
  const s = reg.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/.exec(s);
  return m ? [m[1], m[2], m[3], m[4]].filter(Boolean).join(" ") : s;
}
