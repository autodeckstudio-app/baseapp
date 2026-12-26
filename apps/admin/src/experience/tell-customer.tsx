"use client";

// Tell the customer: people without the app get no alerts, so the Office sends the same words on WhatsApp, or calls.
// Opening WhatsApp or copying the words counts as told, so it leaves the list by itself.
import { useEffect, useState } from "react";
import { formatDateTime } from "../lib/format";
import { customerWords, type CustomerWords } from "../lib/customer-words-service";
import { Note, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";

/** The message as it is sent: their first name, then the same words the app would show. */
export const wordsFor = (w: Pick<CustomerWords, "name" | "title" | "body">): string => `Hello ${w.name === "Customer" ? "" : w.name.split(" ")[0]}`.trim() + `, this is AutoDeck. ${/[.!?]$/.test(w.title) ? w.title : `${w.title}.`} ${w.body}`;

export function WordsCard({ words, named = false, onTold }: { words: CustomerWords; named?: boolean; onTold: (id: string) => Promise<unknown> }) {
  const [state, setState] = useState<"new" | "told" | "failed" | "copied">("new");
  const text = wordsFor(words);
  const told = (now: "told" | "copied") => { setState(now); void onTold(words.id).catch(() => setState("failed")); };
  const copy = async () => { try { await navigator.clipboard.writeText(text); told("copied"); } catch { setState("failed"); } };
  return (
    <div className="of-card of-answer">
      {named ? <b>{words.name}</b> : null}
      <p>{text}</p>
      <div className="of-reach" role="group" aria-label={`Tell ${words.name}`}>
        <a href={`https://wa.me/${words.phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" onClick={() => told("told")}>Open WhatsApp</a>
        <button type="button" onClick={() => void copy()}>Copy words</button>
        <a href={`tel:${words.phone}`}>Call</a>
      </div>
      {state === "new" ? <button type="button" className="of-link" onClick={() => told("told")}>I told them</button>
        : state === "failed" ? <p className="of-error" role="alert">That was not saved. Try again.</p>
        : <p className="of-soft" role="status">{state === "copied" ? "Copied. It leaves the list." : "Done. It leaves the list."}</p>}
      <small className="of-soft">{formatDateTime(words.createdAt)}</small>
    </div>
  );
}

function useWords(on: boolean) {
  const [words, setWords] = useState<CustomerWords[] | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    customerWords().then((w) => { if (live) { setWords(w); setFailed(false); } }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [on]);
  return { words, failed };
}

/** Everyone who still has to hear something. Opens from Today. */
export function TellPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { words, failed } = useWords(open);
  return (
    <SidePanel open={open} title="Tell the customer" sub="They do not have the app" onClose={onClose}>
      {failed ? <p className="of-error" role="alert">This list could not load. Close it and try again.</p> : !words ? <p className="of-soft" role="status">Loading</p>
        : words.length ? <div className="of-write">{words.map((w) => <WordsCard key={w.id} words={w} named onTold={customerWords} />)}</div> : <Note title="Everyone knows">Nobody is waiting to hear from you.</Note>}
    </SidePanel>
  );
}

/** The same words on the booking, the job card and the order they are about. Nothing shows when they were told. */
export function TellHere({ about, onApp }: { about: (string | null | undefined)[]; onApp: boolean | undefined }) {
  const { words } = useWords(onApp === false);
  const mine = (words ?? []).filter((w) => w.entityId && about.includes(w.entityId));
  return mine.length ? <Sec title="Tell the customer"><div className="of-write">{mine.map((w) => <WordsCard key={w.id} words={w} onTold={customerWords} />)}</div></Sec> : null;
}
