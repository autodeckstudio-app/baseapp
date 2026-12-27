"use client";
// The warranty cards of this car, filled from the job. Office only says how long a product is covered, once (owner, 26 Dec 2026).
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { AREA_LABEL, TERM_CHOICES, type FittedArea, type ServiceJob, type WarrantyCardView } from "@autodeck/core";
import { Chips, Seg } from "../experience/floor-view";
import { Named, Sec } from "../experience/office-kit";
import { OfficeIcon } from "../experience/OfficeIcon";
import { Said, useSaving } from "../experience/use-saving";
import { functions } from "../lib/firebase";
import type { JobWarranty } from "../lib/use-warranty-cards";
import { WarrantyCertificateControl } from "./WarrantyCertificateControl";

const YEARS = [...TERM_CHOICES.map((n) => [String(n), `${n} yr`] as const), ["life", "Lifetime"], ["none", "None"]] as const;
const AREAS = (["full_body", "full_front", "high_impact"] as const).map((a) => [a, AREA_LABEL[a]] as const);

export function WarrantyCards({ job, car, cards }: { job: ServiceJob; car: string; cards: JobWarranty }) {
  if (!cards.views.length) return null;
  return <Sec title={cards.views.length === 1 ? "Warranty card" : "Warranty cards"}><div className="of-stack of-stack--close">{cards.views.map((v) => <One key={v.key} job={job} car={car} view={v} cards={cards} />)}</div></Sec>;
}

function One({ job, car, view, cards }: { job: ServiceJob; car: string; view: WarrantyCardView; cards: JobWarranty }) {
  const [open, setOpen] = useState(false);
  const { busy, said, run } = useSaving();
  const { warranty: given, lineId } = view, home = job.status === "DELIVERED", face = cards.faces.find((f) => f.lineId === lineId);
  const canYears = lineId !== null && !given?.revokedAt, canFit = face !== undefined && ["IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY"].includes(job.status);
  const setYears = (pick: string) => { if (busy) return; const n = Number(pick);
    void run(() => httpsCallable(functions, "setWarrantyTerm")({ jobId: job.id, lineId, ...(pick === "none" ? { value: null, unit: null } : pick === "life" ? { value: null, unit: "lifetime" } : { value: n, unit: "years" }) }), "Saved. The next car with this product fills itself.").then((ok) => { if (ok) { cards.refresh(); setOpen(false); } }); };
  const years = canYears ? <div className="of-years"><p className="of-soft">How long is it covered?</p><Chips label={`How long ${view.product} is covered`} value="" options={YEARS} onPick={setYears} /></div> : null;
  return (
    <div className="of-warranty">
      <div className="of-ecard" role="group" aria-label={`${view.type}, ${view.product}`}>
        <span className="of-ecard-top"><OfficeIcon name="monogram" /><span>{view.type}</span></span>
        <b>{view.product}</b>
        <small>{view.detail}</small>
        <span className="of-ecard-foot"><span>{car.split(", ").map((t) => <span key={t}>{t}</span>)}</span><span>{[view.covered, view.dates].filter(Boolean).map((t) => <i key={t}>{t}</i>)}</span></span>
      </div>
      {view.asks ? years : null}
      {open && canFit ? <Fitted key={job.updatedAt} job={job} lineId={face.lineId} name={face.product} area={face.area} roll={face.roll ?? ""} onDone={() => setOpen(false)} /> : null}
      {open && !view.asks ? years : null}
      {open && given && home ? <WarrantyCertificateControl warranty={given} onAttached={() => undefined} /> : null}
      {said ? <Said said={said} /> : null}
      {canFit || given ? <button type="button" className="of-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close" : given ? "Years and brand card" : "Change"}</button> : null}
    </div>
  );
}

/** Something else was used, or there is a number on the bottle or roll. */
function Fitted({ job, lineId, onDone, ...was }: { job: ServiceJob; lineId: string; name: string; area: FittedArea; roll: string; onDone: () => void }) {
  const [name, setName] = useState(was.name), [area, setArea] = useState(was.area), [roll, setRoll] = useState(was.roll);
  const { busy, said, run } = useSaving();
  const save = () => run(() => httpsCallable(functions, "saveJobWork")({ jobId: job.id, fitted: { lineId, name: name.trim(), area, ...(roll.trim() ? { roll: roll.trim() } : {}) } }), "Saved.").then((ok) => { if (ok) onDone(); });
  return (
    <div className="of-in">
      <Named name="Product"><input className="of-field" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Named>
      <Seg label="Which part of the car" value={area} options={AREAS} onPick={setArea} />
      <Named name="Number on the bottle or roll"><input className="of-field" value={roll} maxLength={60} onChange={(e) => setRoll(e.target.value)} /></Named>
      <button type="button" className="of-btn" disabled={busy || name.trim().length < 2} onClick={() => void save()}>Save</button>
      {said?.ok === false ? <Said said={said} /> : null}
    </div>
  );
}
