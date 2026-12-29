// When the navigation makes way, and how much of the bottom edge it takes.
/** The navigation and the space round it. */
export const NAV_ROOM = 60;
/** A step (booking, paying, adding a car) takes the navigation's place while its page is the open one. */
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
