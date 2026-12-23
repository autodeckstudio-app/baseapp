/** Small spelling mistakes in a search still find the right word: "ceramik" finds "ceramic". */

/** Letters to change, add, drop or swap to turn one word into the other. Stops early once it passes `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const at = (row: readonly number[], i: number): number => row[i] ?? max + 1;
  let older: number[] = [];
  let before = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let best = Math.min(at(before, j) + 1, at(row, j - 1) + 1, at(before, j - 1) + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, at(older, j - 2) + 1);
      row.push(best);
    }
    if (Math.min(...row) > max) return max + 1;
    older = before;
    before = row;
  }
  return at(before, b.length);
}

const wordsOf = (text: string): string[] => text.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);

/**
 * The query with each unknown word swapped for the closest word in the texts
 * being searched, or null when nothing is close enough or nothing needs fixing.
 * Words under four letters are never guessed, and one letter may differ up to
 * five letters, two after that.
 */
export function correctedQuery(query: string, texts: readonly string[]): string | null {
  const asked = wordsOf(query);
  if (!asked.length) return null;
  const uses = new Map<string, number>();
  for (const text of texts) for (const w of wordsOf(text)) if (w.length >= 4) uses.set(w, (uses.get(w) ?? 0) + 1);
  const known = [...uses.keys()];
  const usesOf = (w: string): number => uses.get(w) ?? 0;
  let changed = false;
  const fixed: string[] = [];
  for (const word of asked) {
    if (word.length < 4 || known.some((k) => k.includes(word))) { fixed.push(word); continue; }
    const max = word.length <= 5 ? 1 : 2;
    let best: { word: string; distance: number } | null = null;
    for (const k of known) {
      const distance = editDistance(word, k, max);
      if (distance > max) continue;
      if (!best || distance < best.distance || (distance === best.distance && usesOf(k) > usesOf(best.word))) best = { word: k, distance };
    }
    if (!best) return null;
    fixed.push(best.word);
    changed = true;
  }
  return changed ? fixed.join(" ") : null;
}
