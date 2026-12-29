/**
 * Saves still on their way. On slow internet a tick can arrive after the next tap: the server then says the job
 * changed, or takes no more ticks. Whatever moves the car on waits for these first.
 */
export interface OnItsWay {
  add: (save: Promise<string | null>) => Promise<string | null>;
  /** The job's newest version, null when a save failed, undefined when nothing was waiting. */
  settled: () => Promise<string | null | undefined>;
}
export function onItsWay(): OnItsWay {
  const saves = new Set<Promise<string | null>>();
  return {
    add: (save) => { saves.add(save); return save.finally(() => saves.delete(save)); },
    settled: async () => {
      const all = await Promise.all(saves);
      return !all.length ? undefined : all.includes(null) ? null : (all as string[]).sort().at(-1);
    },
  };
}
/** The newer of two versions of the same job. */
export const newest = (a: string | undefined, b: string | undefined): string | undefined => (a && b ? (a > b ? a : b) : a ?? b);
