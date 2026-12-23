// Mobile number and PIN checks for the Team page. The server re-checks both.

/** The 10-digit Indian mobile, without +91, spaces or dashes; null if it is not one. */
export function mobileKey(v: string | null | undefined): string | null {
  const s = (v ?? "").replace(/[\s-]/g, "").replace(/^(\+91|0091|91(?=\d{10}$)|0(?=\d{10}$))/, "");
  return /^[6-9]\d{9}$/.test(s) ? s : null;
}

/** "98765 43210" for display. */
export function showMobile(v: string | null | undefined): string {
  const k = mobileKey(v);
  return k ? `${k.slice(0, 5)} ${k.slice(5)}` : (v ?? "").trim();
}

export function pinOk(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}
