/** Which free bay a walk-in should start on: the one it was opened from if still free, else the first free one. */
export function pickFreeBay(freeBayIds: string[], preferred: string | null | undefined): string | null {
  if (preferred && freeBayIds.includes(preferred)) return preferred;
  return freeBayIds[0] ?? null;
}
