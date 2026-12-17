// Plain words and small helpers for the staff store screens.
export { storeStepAction } from "@autodeck/core";

/** A short, stable id for a size or colour, from its label ("Vent clip" becomes "vent-clip"). */
export function variantIdFrom(label: string, taken: string[]): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "option";
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`;
  return id;
}

/** Rupees typed by staff into whole paise. "0" is allowed (free delivery). */
export function rupeesInput(text: string, allowZero = false): number | null {
  const clean = text.replace(/[,\s₹]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole = "0", frac = ""] = clean.split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(paise)) return null;
  return paise > 0 || (allowZero && paise === 0) ? paise : null;
}
