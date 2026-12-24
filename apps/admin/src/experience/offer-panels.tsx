"use client";

// Offers in the side panel: a new banner for the customer Home, or one that is up or waiting.
import { useState } from "react";
import type { OfferView } from "@autodeck/core";
import { offerFormError } from "../lib/offer-form";
import { Named, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Chosen } from "./story-panels";
import { Said, useSaving } from "./use-saving";

const MAX_MB = 5;
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
/** A cleared date field is no date, never a crash. */
const iso = (typed: string) => { const at = Date.parse(typed); return Number.isNaN(at) ? "" : new Date(at).toISOString(); };
const day = (at: string) => new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export type OfferState = "On" | "Waiting" | "Over" | "Hidden";
export function offerState(o: Pick<OfferView, "hidden" | "startsAt" | "endsAt">, now = Date.now()): OfferState {
  if (o.hidden) return "Hidden";
  if (Date.parse(o.endsAt) <= now) return "Over";
  return Date.parse(o.startsAt) > now ? "Waiting" : "On";
}
export const offerWhen = (o: OfferView) => { const s = offerState(o); return s === "Waiting" ? `Starts ${day(o.startsAt)}` : s === "Over" ? `Ended ${day(o.endsAt)}` : `Until ${day(o.endsAt)}`; };

const OPENS = [["catalogue", "All services"], ["service", "One service"], ["membership", "Club"], ["none", "Nothing"]] as const;
export type OfferOpens = (typeof OPENS)[number][0];
export type NewOffer = { file: File; headline: string; body: string; cta: string; linkKind: OfferOpens; serviceId: string; startsAt: string; endsAt: string };

export function AddOfferPanel({ open, onClose, services, publish }: { open: boolean; onClose: () => void; services: { id: string; name: string }[]; publish: (o: NewOffer) => Promise<unknown> }) {
  const fresh = () => ({ headline: "", body: "", cta: "", linkKind: "catalogue" as OfferOpens, serviceId: "", startsAt: local(new Date()), endsAt: local(new Date(Date.now() + 14 * 86400e3)) });
  const [file, setFile] = useState<File | null>(null);
  const [d, setD] = useState(fresh);
  const { busy, said, run } = useSaving();
  const set = (patch: Partial<typeof d>) => setD((x) => ({ ...x, ...patch }));
  const bad = !!file && (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > MAX_MB * 1024 * 1024);
  const ready = { ...d, headline: d.headline.trim(), body: d.body.trim(), cta: d.cta.trim(), startsAt: iso(d.startsAt), endsAt: iso(d.endsAt) };
  const problem = offerFormError({ ...ready, hasImage: !!file && !bad });
  const send = () => { if (file && !problem && !busy) void run(() => publish({ ...ready, file }), "Saved.").then((ok) => { if (ok) { setFile(null); setD(fresh()); onClose(); } }); };
  return (
    <SidePanel open={open} title="New offer" sub="A banner on the customer Home" onClose={onClose} foot={<button type="button" className="of-go" disabled={busy || !!problem} onClick={send}>{busy ? "Saving" : "Put it up"}</button>}>
      <div className="of-write of-write--wide">
        <div className="of-photo-pick">
          {file && !bad ? <Chosen file={file} /> : null}
          <label className="of-btn of-file">{file ? "Choose another" : "Choose a wide picture"}<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Offer picture" disabled={busy} onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
          {bad ? <p className="of-error" role="alert">Use a JPG, PNG or WebP under {MAX_MB} MB.</p> : null}
        </div>
        <Named name="The line customers read"><input className="of-field" value={d.headline} maxLength={60} disabled={busy} onChange={(e) => set({ headline: e.target.value })} /></Named>
        <Named name="A little more, if needed"><input className="of-field" value={d.body} maxLength={120} disabled={busy} onChange={(e) => set({ body: e.target.value })} /></Named>
        <Sec title="A tap opens"><div className="of-picks of-picks--wrap" role="group" aria-label="A tap opens">{OPENS.map(([v, l]) => <button key={v} type="button" className="of-chip" disabled={busy} aria-pressed={d.linkKind === v} onClick={() => set({ linkKind: v })}>{l}</button>)}</div></Sec>
        {d.linkKind === "service" ? <select className="of-field" value={d.serviceId} disabled={busy} aria-label="Which service" onChange={(e) => set({ serviceId: e.target.value })}><option value="">Which service?</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select> : null}
        {d.linkKind === "none" ? null : <Named name="Words on its button, if any"><input className="of-field" value={d.cta} maxLength={24} disabled={busy} onChange={(e) => set({ cta: e.target.value })} /></Named>}
        <Named name="Starts"><input className="of-field" type="datetime-local" value={d.startsAt} disabled={busy} onChange={(e) => set({ startsAt: e.target.value })} /></Named>
        <Named name="Ends"><input className="of-field" type="datetime-local" value={d.endsAt} disabled={busy} onChange={(e) => set({ endsAt: e.target.value })} /></Named>
        {problem && file ? <p className="of-soft" role="status">{problem}</p> : null}
        <Said said={said} />
      </div>
    </SidePanel>
  );
}

export function OfferPanel(p: { offer: OfferView | null; open: boolean; onClose: () => void; change: (o: OfferView, c: { headline?: string; endsAt?: string; hidden?: boolean }) => Promise<unknown> }) {
  const o = p.offer;
  const [headline, setHeadline] = useState(o?.headline ?? "");
  const [ends, setEnds] = useState(o ? local(new Date(o.endsAt)) : "");
  const [sure, setSure] = useState(false);
  const { busy, said, run } = useSaving();
  if (!o) return null;
  const state = offerState(o), endsAt = iso(ends);
  const changed = { ...(headline.trim() !== o.headline ? { headline: headline.trim() } : {}), ...(ends !== local(new Date(o.endsAt)) ? { endsAt } : {}) };
  const problem = headline.trim() === o.headline && !("endsAt" in changed) ? "same" : offerFormError({ headline, startsAt: o.startsAt, endsAt, linkKind: "none", serviceId: "", hasImage: true });
  return (
    <SidePanel open={p.open} title={o.headline} sub={`${state}. ${offerWhen(o)}`} onClose={p.onClose} foot={<button type="submit" form="offer" className="of-go" disabled={busy || !!problem}>{busy ? "Saving" : "Save changes"}</button>}>
      <img className="of-photo" src={o.url} alt="" />
      <form id="offer" className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); if (!problem && !busy) void run(() => p.change(o, changed), "Saved."); }}>
        <Named name="The line customers read"><input className="of-field" value={headline} maxLength={60} disabled={busy} onChange={(e) => setHeadline(e.target.value)} /></Named>
        <Named name="Ends"><input className="of-field" type="datetime-local" value={ends} disabled={busy} onChange={(e) => setEnds(e.target.value)} /></Named>
        {problem && problem !== "same" ? <p className="of-soft" role="status">{problem}</p> : null}
        <Said said={said} />
      </form>
      <Rows>
        <Row onPress={() => { if (!busy) void run(() => p.change(o, { hidden: !o.hidden }), o.hidden ? "Customers see it again." : "Hidden from customers."); }} title={o.hidden ? "Hidden from customers" : "Shown to customers"} end={o.hidden ? "Show" : "Hide"} />
        {state !== "On" ? null : sure
          ? <Row onPress={() => { if (!busy) void run(() => p.change(o, { endsAt: new Date().toISOString() }), "Stopped.").then((ok) => { if (ok) p.onClose(); }); }} title="Stop it now?" sub="It stays in your list" end="Yes, stop" tone="late" />
          : <Row onPress={() => setSure(true)} title="Stop this offer" end="Stop" />}
      </Rows>
    </SidePanel>
  );
}
