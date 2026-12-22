/**
 * Admin Today: the "Needs you" counts come from many small reads. When one fails it used to stay at 0,
 * so the office read "nothing waiting" when the truth was "could not check". This names what failed.
 */
export function todayMissedNote(missed: readonly string[]): string | null {
  if (!missed.length) return null;
  const list = missed.length === 1 ? missed[0] : `${missed.slice(0, -1).join(", ")} and ${missed[missed.length - 1]}`;
  return `${list} could not load, so ${missed.length === 1 ? "its count shows" : "their counts show"} 0. Refresh to check again.`;
}

/** Adds a name once, keeping the order things failed in. */
export function addMissed(missed: readonly string[], name: string): string[] {
  return missed.includes(name) ? [...missed] : [...missed, name];
}
