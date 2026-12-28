"use client";

// Papers customers send (RC, insurance, PUC, FASTag): open one, look at the original, accept it or
// say why not. The customer is told either way. A paper handed over at the counter is added here too.
import { useEffect, useState, type ReactNode } from "react";
import type { PaperKind, PaperVerification, Vehicle } from "@autodeck/core";
import { formatDate, formatPlate } from "../lib/format";
import { Chips } from "./floor-view";
import { Fold, Named, Note, Row, Rows, Sec, Tick } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { RecordsSwitch } from "./VehiclesView";

const KIND_NAME: Record<PaperKind, string> = {
  RC: "RC book",
  INSURANCE: "Insurance",
  PUC: "PUC",
  FASTAG: "FASTag",
  OTHER: "Other paper",
};

const FILTERS = [["PENDING", "To check"], ["VERIFIED", "Accepted"], ["REJECTED", "Not accepted"]] as const;
type StatusFilter = "PENDING" | "VERIFIED" | "REJECTED";

export type PaperPatch = { reference?: string; issuedOn?: string | null; expiresOn?: string | null; notes?: string | null };

/** Fields that differ from the saved document; empty means nothing to save. */
export function paperPatch(before: PaperVerification, after: { reference: string; issuedOn: string; expiresOn: string; notes: string }): PaperPatch {
  const patch: PaperPatch = {};
  if (after.reference && after.reference !== before.reference) patch.reference = after.reference;
  if (after.issuedOn !== (before.issuedOn ?? "")) patch.issuedOn = after.issuedOn || null;
  if (after.expiresOn !== (before.expiresOn ?? "")) patch.expiresOn = after.expiresOn || null;
  if (after.notes !== (before.notes ?? "")) patch.notes = after.notes || null;
  return patch;
}

const carName = (v: Vehicle | undefined) => (v ? [`${v.make} ${v.model}`, v.registrationNumber ? formatPlate(v.registrationNumber) : ""].filter(Boolean).join(", ") : "Looking for its car");

export function PapersView(p: {
  filter: StatusFilter;
  papers: PaperVerification[];
  vehiclesById: Map<string, Vehicle>;
  /** Papers whose car was removed. Nobody can check them, so they only wait to be taken out. */
  orphans?: ReadonlySet<string>;
  loading: boolean;
  busy: boolean;
  error: string | null;
  message: string | null;
  onOpenEvidence: (paperId: string) => Promise<string | null>;
  onFilter: (f: StatusFilter) => void;
  onResolvePlate: (plate: string) => Promise<Vehicle | null>;
  onSubmit: (input: { vehicleId: string; kind: PaperKind; reference: string; expiresOn: string; notes: string }) => void;
  onReview: (paper: PaperVerification, decision: "VERIFIED" | "REJECTED", reason: string, inspectedPlate?: string) => Promise<boolean>;
  /** A copy is kept: Customers, All records brings it back. */
  onRemove: (paperIds: string[]) => Promise<boolean>;
  /** Correct details. Only changed fields are sent; null clears a date or the note. */
  onUpdate?: (paper: PaperVerification, patch: PaperPatch) => Promise<boolean>;
}) {
  const [at, setAt] = useState<PaperVerification | null>(null);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const papers = p.papers.filter((x) => !p.orphans?.has(x.id)), left = p.papers.filter((x) => p.orphans?.has(x.id));
  // One answer opens the next paper, so a pile goes without coming back to the list.
  const next = () => { const more = papers.filter((x) => x.id !== at?.id && x.status === "PENDING"); if (at?.status === "PENDING" && more[0]) setAt(more[0]); else setOpen(false); };
  const said = <>{p.error ? <p className="of-error" role="alert">{p.error}</p> : null}{p.message ? <p className="of-ok" role="status">{p.message}</p> : null}</>;
  return (
    <div className="of-page">
      <h1 className="of-only-read">Papers to check</h1>
      <div className="of-tools-row of-tools-row--ends"><RecordsSwitch at="papers" /></div>
      <Sec title="Papers" end={<button type="button" className="of-link" onClick={() => setAdding(true)}>Add a paper</button>}>
        <Chips label="Show" value={p.filter} options={FILTERS} onPick={p.onFilter} />
      </Sec>
      {open || adding ? null : said}
      {p.loading ? <p className="of-soft" role="status">Loading</p> : papers.length === 0 ? <Note title={p.filter === "PENDING" ? "Nothing to check" : "None yet"} /> : (
        <Rows>
          {papers.map((x) => {
            const ended = !!x.expiresOn && x.expiresOn < today;
            return <Row key={x.id} onPress={() => { setAt(x); setOpen(true); }} title={KIND_NAME[x.kind]} sub={carName(p.vehiclesById.get(x.vehicleId))} {...(x.status === "PENDING" ? { end: "Check it", tone: "go" as const } : ended ? { end: "Expired", tone: "late" as const } : { end: "Open" })} />;
          })}
        </Rows>
      )}
      {left.length ? <Rows><Row onPress={() => { if (!p.busy) void p.onRemove(left.map((x) => x.id)); }} title={left.length === 1 ? "1 paper of a removed car" : `${left.length} papers of removed cars`} sub="Nothing to check here" end={p.busy ? "Removing" : "Remove"} /></Rows> : null}
      <PaperPanel key={at?.id ?? "none"} p={p} paper={p.papers.find((x) => x.id === at?.id) ?? at} open={open} car={at ? p.vehiclesById.get(at.vehicleId) : undefined} today={today} said={said} onClose={() => setOpen(false)} onNext={next} />
      <CounterPaper p={p} open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

type Props = Parameters<typeof PapersView>[0];

/** The usual reasons, one tap each. The customer reads these words. */
const NOT_RIGHT = ["The photo is not clear. Please send it again.", "This paper is for another car.", "This paper has ended. Please send the new one."];
function PaperPanel({ p, paper, open, car, today, said, onClose, onNext }: { p: Props; paper: PaperVerification | null; open: boolean; car: Vehicle | undefined; today: string; said: ReactNode; onClose: () => void; onNext: () => void }) {
  const [original, setOriginal] = useState<{ url: string | null; failed: string } | null>(null);
  const [reason, setReason] = useState("");
  const [gone, setGone] = useState(false);
  const [edit, setEdit] = useState({ reference: paper?.reference ?? "", issuedOn: paper?.issuedOn ?? "", expiresOn: paper?.expiresOn ?? "", notes: paper?.notes ?? "" });
  const id = paper?.id, look = p.onOpenEvidence;
  // The photo opens by itself: it is what the answer depends on.
  useEffect(() => {
    if (!open || !id) return undefined;
    let here = true;
    setOriginal(null);
    look(id).then((url) => { if (here) setOriginal({ url, failed: "" }); }, (err: { code?: string; message?: string }) => { if (here) setOriginal({ url: null, failed: err?.code === "functions/failed-precondition" && err.message ? err.message : "The photo could not open. Close this and try again." }); });
    return () => { here = false; };
  }, [open, id, look]);
  if (!paper) return null;
  const waiting = paper.status === "PENDING", ended = !!paper.expiresOn && paper.expiresOn < today, plate = car?.registrationNumber ? formatPlate(car.registrationNumber) : "";
  const answer = (decision: "VERIFIED" | "REJECTED", why: string) => void p.onReview(paper, decision, why, decision === "VERIFIED" ? car?.registrationNumber ?? "" : undefined).then((ok) => { if (ok) onNext(); });
  const waitsFor = paper.verificationReason?.replace(/^Needs review:\s*/i, "").trim();
  const state = waiting ? waitsFor : paper.status === "REJECTED" ? paper.rejectionReason ?? "" : paper.verificationMode === "automatic" ? "Checked automatically" : "Checked by the team";
  const patch = paperPatch(paper, { reference: edit.reference.trim(), issuedOn: edit.issuedOn, expiresOn: edit.expiresOn, notes: edit.notes.trim() });
  return (
    <SidePanel open={open} title={KIND_NAME[paper.kind]} sub={p.orphans?.has(paper.id) ? "Its car was removed" : carName(car)} onClose={onClose}
      foot={waiting && plate ? <button type="button" className="of-go" disabled={p.busy || !original || !!original.failed} onClick={() => answer("VERIFIED", "")}>{p.busy ? "Saving" : "It matches, accept"}</button> : null}>
      {said}
      {original?.url ? <a href={original.url} target="_blank" rel="noopener noreferrer" aria-label="Open the photo full size"><img className="of-photo" src={original.url} alt={`${KIND_NAME[paper.kind]} sent by the customer`} /></a> : original?.failed ? <p className="of-error" role="alert">{original.failed}</p> : original ? <Note title="No photo to show">Ask to see the paper itself.</Note> : <p className="of-soft" role="status">Opening the photo</p>}
      {waiting ? (plate ? <Note title={`Does it say ${plate}?`}>{state}</Note> : car ? <Note title="This car has no number plate saved">Add the plate to the car first, then accept.</Note> : null) : state ? <Note title={paper.status === "REJECTED" ? "Not accepted" : "Accepted"}>{state}</Note> : null}
      <Rows>
        <Row title="Number" end={paper.reference} tone="plain" />
        {paper.expiresOn ? <Row title="Valid till" end={formatDate(paper.expiresOn)} tone={ended ? "late" : "plain"} /> : null}
        {paper.notes ? <Row title="Note" sub={paper.notes} /> : null}
      </Rows>
      {waiting ? (
        <Fold title="Not right?">
          <div className="of-write">
            <Rows>{NOT_RIGHT.map((why) => <Row key={why} onPress={() => { if (!p.busy) answer("REJECTED", why); }} title={why} end="Send" />)}</Rows>
            <Named name="Something else"><input className="of-field" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="The customer sees this" aria-label="Rejection reason" /></Named>
            {reason.trim() ? <button type="button" className="of-btn" disabled={p.busy} onClick={() => answer("REJECTED", reason.trim())}>Send to customer</button> : null}
          </div>
        </Fold>
      ) : null}
      {p.onUpdate ? (
        <Fold title="Correct details">
          <div className="of-write">
            <Named name="Paper or policy number"><input className="of-field" value={edit.reference} onChange={(e) => setEdit({ ...edit, reference: e.target.value })} maxLength={120} aria-label="Reference number" disabled={p.busy} /></Named>
            <div className="of-pair of-pair--dates">
              <Named name="Issued on"><input className="of-field" type="date" value={edit.issuedOn} onChange={(e) => setEdit({ ...edit, issuedOn: e.target.value })} aria-label="Issued on" disabled={p.busy} /></Named>
              <Named name="Valid till"><input className="of-field" type="date" value={edit.expiresOn} onChange={(e) => setEdit({ ...edit, expiresOn: e.target.value })} aria-label="Expires on" disabled={p.busy} /></Named>
            </div>
            <Named name="Note"><input className="of-field" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} maxLength={300} aria-label="Note" disabled={p.busy} /></Named>
            {waiting ? null : <p className="of-soft">Saving moves it back to To check, so someone looks at the original again.</p>}
            <button type="button" className="of-btn" disabled={p.busy || !edit.reference.trim() || !Object.keys(patch).length} onClick={() => void p.onUpdate?.(paper, patch).then((ok) => { if (ok) onClose(); })}>Save changes</button>
          </div>
        </Fold>
      ) : null}
      <Rows>{gone
        ? <Row onPress={() => { if (!p.busy) void p.onRemove([paper.id]).then((ok) => { if (ok) onNext(); }); }} title="Remove this paper?" sub="Customers, All records brings it back" end="Yes, remove" tone="late" />
        : <Row onPress={() => setGone(true)} title="A test or a mistake" sub="The customer is not told" end="Remove" />}</Rows>
    </SidePanel>
  );
}

const BLANK = { plate: "", kind: "INSURANCE" as PaperKind, reference: "", expiresOn: "", notes: "" };
/** A paper the customer hands over in person. */
function CounterPaper({ p, open, onClose }: { p: Props; open: boolean; onClose: () => void }) {
  const [f, setF] = useState(BLANK);
  const [found, setFound] = useState<Vehicle | "searching" | "missing" | null>(null);
  const car = found && typeof found === "object" ? found : null;
  const find = () => { if (p.busy || f.plate.trim().length < 6) return; setFound("searching"); void p.onResolvePlate(f.plate.trim()).then((v) => setFound(v ?? "missing"), () => setFound("missing")); };
  const save = () => { if (!car) return; p.onSubmit({ vehicleId: car.id, kind: f.kind, reference: f.reference.trim(), expiresOn: f.expiresOn, notes: f.notes.trim() }); setF(BLANK); setFound(null); onClose(); };
  return (
    <SidePanel open={open} title="Add a paper" sub="Handed over at the counter" onClose={onClose} foot={<button type="button" className="of-go" disabled={p.busy || !car || !f.reference.trim()} onClick={save}>Add for checking</button>}>
      <div className="of-write">
        <Named name="Number plate"><span className="of-size"><input className="of-field" value={f.plate} onChange={(e) => { setF({ ...f, plate: e.target.value.toUpperCase() }); setFound(null); }} aria-label="Vehicle plate" disabled={p.busy} /><button type="button" className="of-btn" disabled={p.busy || f.plate.trim().length < 6} onClick={find}>{found === "searching" ? "Looking" : "Find car"}</button></span></Named>
        {found === "missing" ? <p className="of-error" role="alert">No car with that plate.</p> : car ? <p className="of-ok">{carName(car)}</p> : null}
        <Named name="Paper"><select className="of-field" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as PaperKind })} aria-label="Document kind" disabled={p.busy}>{(Object.keys(KIND_NAME) as PaperKind[]).map((k) => <option key={k} value={k}>{KIND_NAME[k]}</option>)}</select></Named>
        <Named name="Paper or policy number"><input className="of-field" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} aria-label="Paper number" disabled={p.busy} /></Named>
        <Named name="Valid till"><input className="of-field" type="date" value={f.expiresOn} onChange={(e) => setF({ ...f, expiresOn: e.target.value })} aria-label="Expiry date" disabled={p.busy} /></Named>
        <Named name="Note"><input className="of-field" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} disabled={p.busy} /></Named>
      </div>
    </SidePanel>
  );
}
