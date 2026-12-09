import type { VehicleCategory } from "./types/index.js";

/**
 * Market segments a customer can pick for a car. The stored value is the server's
 * pricing category, so no server change is needed: MUV / XUV is stored as "van".
 * "luxury" is not a segment. Old cars saved as "luxury" read as SUV everywhere.
 */
export const CAR_SEGMENTS: Array<{ key: string; value: VehicleCategory; label: string }> = [
  { key: "hatchback", value: "hatchback", label: "Hatchback" },
  { key: "sedan", value: "sedan", label: "Sedan" },
  { key: "suv", value: "suv", label: "SUV" },
  // Owner decision, 8 Dec 2026: Compact SUV is a label only. It stores "suv"
  // and prices exactly like SUV (same pattern as MUV / XUV storing "van").
  // Chips tick by `key`, so picking one never ticks the other. A stored "suv" car reopens as SUV.
  { key: "compact-suv", value: "suv", label: "Compact SUV" },
  { key: "van", value: "van", label: "MUV / XUV" },
];

/** Staff can also book commercial vehicles. */
export const STAFF_SEGMENTS: Array<{ key: string; value: VehicleCategory; label: string }> = [
  ...CAR_SEGMENTS,
  { key: "commercial", value: "commercial", label: "Commercial" },
];

/** Map any stored category onto a segment. Legacy "luxury" becomes "suv". */
export function normalizeSegment(value: unknown): VehicleCategory | null {
  if (value === "luxury") return "suv";
  return STAFF_SEGMENTS.some((s) => s.value === value) ? (value as VehicleCategory) : null;
}

export function segmentLabel(value: unknown): string | null {
  const seg = normalizeSegment(value);
  return seg ? (STAFF_SEGMENTS.find((s) => s.value === seg)?.label ?? null) : null;
}

/**
 * Which chip is ticked. The picked key wins while its value still matches the
 * stored value; otherwise the first segment with that value, so exactly one ticks.
 */
export function segmentKey(value: unknown, picked?: string | null): string | null {
  const seg = normalizeSegment(value);
  if (!seg) return null;
  const hit = picked ? STAFF_SEGMENTS.find((s) => s.key === picked && s.value === seg) : undefined;
  return (hit ?? STAFF_SEGMENTS.find((s) => s.value === seg))?.key ?? null;
}
