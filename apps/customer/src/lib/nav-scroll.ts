// Whether a page shows its own bar at the bottom.
/** A page with its own bar at the bottom (price and one button) takes the navigation's place while it is open. */
const coverSubs = new Set<() => void>();
let covers = 0;
export const navCovered = (): boolean => covers > 0;
export function onNavCovered(f: () => void): () => void {
  coverSubs.add(f);
  return () => { coverSubs.delete(f); };
}
export function coverNav(): () => void {
  covers += 1;
  coverSubs.forEach((f) => f());
  return () => { covers -= 1; coverSubs.forEach((f) => f()); };
}
