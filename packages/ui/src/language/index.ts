// The app language: English, Hindi or Gujarati, kept on this phone. Shared parts (buttons, headings, rows, fields,
// tabs) look their words up here, so a screen needs no extra code. Anything not in the list stays in English:
// money rules, refunds, terms and names are left in English on purpose.
import { useSyncExternalStore } from "react";
import { WORDS } from "./words.js";

export type Lang = "en" | "hi" | "gu";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "gu", label: "ગુજરાતી" },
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
  void from.getItem(KEY).then((v) => { if (v === "hi" || v === "gu" || v === "en") change(v); }).catch(() => undefined);
}
export function setLang(l: Lang): void {
  change(l);
  void storage?.setItem(KEY, l).catch(() => undefined);
}
export function translate(text: string, lang: Lang = current): string {
  return lang === "en" ? text : WORDS[text]?.[lang === "hi" ? 0 : 1] ?? text;
}
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export function useLang(): { lang: Lang; t: (s: string) => string } {
  const lang = useSyncExternalStore(subscribe, () => current, () => "en" as Lang);
  return { lang, t: (s) => translate(s, lang) };
}
/** Fixed words inside a plain Text: <Text><L>Do next</L></Text>. */
export const L = ({ children }: { children: string }): string => useLang().t(children);
