// A short, searchable slice of a long list: the chosen item first, then up to `max` name matches.
export function pickList<T extends { id: string; name: string }>(items: T[], query: string, selectedId: string | null, max = 6): T[] {
  const q = query.trim().toLowerCase();
  const chosen = items.find((i) => i.id === selectedId);
  const words = q.split(/\s+/).filter(Boolean);
  const hits = items.filter((i) => i.id !== selectedId && words.every((w) => i.name.toLowerCase().includes(w)));
  return [...(chosen ? [chosen] : []), ...hits].slice(0, chosen ? max + 1 : max);
}
