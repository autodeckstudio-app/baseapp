"use client";

// One save at a time in a side panel, with what happened in plain words.
import { useState } from "react";

export type SaidLine = { ok: boolean; text: string } | null;
/** `done` may read the result, for saves whose outcome changes what to say. */
export function useSaving() {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<SaidLine>(null);
  async function run<T>(work: () => Promise<T>, done: string | ((r: T) => string)): Promise<boolean> {
    setBusy(true); setSaid(null);
    try { const r = await work(); setSaid({ ok: true, text: typeof done === "string" ? done : done(r) }); return true; }
    catch (e) { setSaid({ ok: false, text: e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : "That was not saved. Try again." }); return false; }
    finally { setBusy(false); }
  }
  return { busy, said, run };
}
export function Said({ said }: { said: SaidLine }) {
  return said ? <p role={said.ok ? "status" : "alert"} className={said.ok ? "of-soft" : "of-error"}>{said.text}</p> : null;
}
