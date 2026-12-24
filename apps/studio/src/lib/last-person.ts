// Who signed in last on this phone, so the next sign-in is only the 4-digit PIN. Kept on the phone itself:
// the mobile number and first name, never the PIN. "Not me" on the sign-in screen clears it.
const KEY = "autodeck-last-person";
type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const store = (): Store | null => { try { return (globalThis as { localStorage?: Store }).localStorage ?? null; } catch { return null; } };

export type LastPerson = { phone: string; name: string };
export function lastPerson(): LastPerson | null {
  try {
    const v = JSON.parse(store()?.getItem(KEY) ?? "null") as Partial<LastPerson> | null;
    return v && /^[6-9]\d{9}$/.test(v.phone ?? "") ? { phone: v.phone as string, name: typeof v.name === "string" ? v.name : "" } : null;
  } catch { return null; }
}
export function rememberPhone(phone: string): void {
  try { const was = lastPerson(); store()?.setItem(KEY, JSON.stringify({ phone, name: was?.phone === phone ? was.name : "" })); } catch { /* private mode: they type it next time */ }
}
/** The first name arrives with the staff record after sign-in. */
export function rememberName(full: string): void {
  try { const was = lastPerson(), name = full.trim().split(/\s+/)[0] ?? ""; if (was && was.name !== name) store()?.setItem(KEY, JSON.stringify({ phone: was.phone, name })); } catch { /* fine */ }
}
export function forgetPerson(): void { try { store()?.removeItem(KEY); } catch { /* fine */ } }
