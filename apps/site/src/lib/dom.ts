export const one = <T extends HTMLElement = HTMLElement>(q: string, from: ParentNode = document): T | null => from.querySelector<T>(q);
export const all = <T extends HTMLElement = HTMLElement>(q: string, from: ParentNode = document): T[] => [...from.querySelectorAll<T>(q)];
/** A new element with plain text. Text from the studio is never read as HTML. */
export function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}
export const calm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
