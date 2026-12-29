/**
 * Saves still on their way. On slow internet a tick can arrive after the next tap: the server then says the job
 * changed, or takes no more ticks. Whatever moves the car on waits for these first. One of these per car.
 */
export interface OnItsWay {
  add: (save: Promise<string | null>) => Promise<string | null>;
  /** The newest version any save gave, null when one waiting now did not save, undefined when nothing was ever saved. */
  settled: () => Promise<string | null | undefined>;
}
export function onItsWay(): OnItsWay {
  const saves = new Set<Promise<string | null>>();
  // Kept after a save ends: the live record can show the new version a moment later than the next tap.
  let last: string | undefined;
  return {
    add: (save) => {
      const known = save.then((version) => { last = newest(last, version ?? undefined); return version; });
      saves.add(known);
      return known.finally(() => saves.delete(known));
    },
    settled: async () => ((await Promise.all(saves)).includes(null) ? null : last),
  };
}
/** The newer of two versions of the same job. */
export const newest = (a: string | undefined, b: string | undefined): string | undefined => (a && b ? (a > b ? a : b) : a ?? b);
