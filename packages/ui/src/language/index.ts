// The app language, kept on this phone. English only for now (owner, 23 Dec 2026): only about one text in ten has a
// Hindi version, so the choice is hidden until all of it is done. Add { code: "hi", label: "हिन्दी" } to LANGS to
// bring it back. Shared parts (buttons, headings, rows, fields, tabs) look their words up here.
import { useSyncExternalStore } from "react";
import { WORDS } from "./words.js";

export type Lang = "en" | "hi";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
];
type Storage = { getItem: (key: string) => Promise<string | null>; setItem: (key: string, value: string) => Promise<void> };

const KEY = "autodeck.lang";
let current: Lang = "en";
let storage: Storage | null = null;
const listeners = new Set<() => void>();
const change = (l: Lang) => { current = l; listeners.forEach((fn) => fn()); };

/** Called once by each app with its own storage. */
export function loadLang(from: Storage): void {
  storage = from;
  void from.getItem(KEY).then((v) => { const saved = LANGS.find((l) => l.code === v); if (saved) change(saved.code); }).catch(() => undefined);
}
export function setLang(l: Lang): void {
  change(l);
  void storage?.setItem(KEY, l).catch(() => undefined);
}
export function translate(text: string, lang: Lang = current): string {
  return lang === "en" ? text : WORDS[text] ?? text;
}
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export function useLang(): { lang: Lang; t: (s: string) => string } {
  const lang = useSyncExternalStore(subscribe, () => current, () => "en" as Lang);
  return { lang, t: (s) => translate(s, lang) };
}
/** Fixed words inside a plain Text: <Text><L>Do next</L></Text>. */
export const L = ({ children }: { children: string }): string => useLang().t(children);
