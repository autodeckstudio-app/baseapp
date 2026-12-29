/** How far a finger moves sideways, and how much more than up or down, before it counts as a side swipe. */
const FAR = 48, RATIO = 1.6;
/** Finger to the left opens the next (1), to the right the one before (-1). Null for a short or mostly upright movement. */
export function swipeStep(dx: number, dy: number): 1 | -1 | null {
  if (Math.abs(dx) < FAR || Math.abs(dx) < Math.abs(dy) * RATIO) return null;
  return dx < 0 ? 1 : -1;
}
