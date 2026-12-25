"use client";

// Papers customers send (RC, insurance, PUC, FASTag): open one, look at the original, accept it or
// say why not. The customer is told either way. A paper handed over at the counter is added here too.
import { useState, type ReactNode } from "react";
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

export function PapersView(p: {
  filter: StatusFilter;
  papers: PaperVerification[];
  vehiclesById: Map<string, Vehicle>;
  loading: boolean;
  busy: boolean;
  error: string | null;
  message: string | null;
  onOpenEvidence: (paperId: string) => Promise<string | null>;
  onFilter: (f: StatusFilter) => void;
  onResolvePlate: (plate: string) => Promise<Vehicle | null>;
  onSubmit: (input: { vehicleId: string; kind: PaperKind; reference: string; expiresOn: string; notes: string }) => void;
  onReview: (paper: PaperVerification, decision: "VERIFIED" | "REJECTED", reason: string, inspectedPlate?: string) => Promise<boolean>;
  /** Correct details. Only changed fields are sent; null clears a date or the note. */
  onUpdate?: (paper: PaperVerification, patch: PaperPatch) => Promise<boolean>;
}) {
  const [at, setAt] = useState<PaperVerification | null>(null);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const carName = (v: Vehicle | undefined) => (v ? `${v.make} ${v.model}, ${formatPlate(v.registrationNumber)}` : "Car not found");
  const said = <>{p.error ? <p className="of-error" role="alert">{p.error}</p> : null}{p.message ? <p className="of-ok" role="status">{p.message}</p> : null}</>;
  return (
    <div className="of-page">
      <h1 className="of-only-read">Papers to check</h1>
      <div className="of-tools-row of-tools-row--ends"><RecordsSwitch at="papers" /></div>
      <Sec title="Papers" end={<button type="button" className="of-link" onClick={() => setAdding(true)}>Add a paper</button>}>
        <Chips label="Show" value={p.filter} options={FILTERS} onPick={p.onFilter} />
      </Sec>
      {open || adding ? null : said}
      {p.loading ? <p className="of-soft" role="status">Loading</p> : p.papers.length === 0 ? <Note title={p.filter === "PENDING" ? "Nothing to check" : "None yet"} /> : (
        <Rows>
          {p.papers.map((x) => {
            const ended = !!x.expiresOn && x.expiresOn < today;
            return <Row key={x.id} onPress={() => { setAt(x); setOpen(true); }} title={KIND_NAME[x.kind]} sub={carName(p.vehiclesById.get(x.vehicleId))} {...(x.status === "PENDING" ? { end: "Check it", tone: "go" as const } : ended ? { end: "Expired", tone: "late" as const } : { end: "Open" })} />;
          })}
        </Rows>
      )}
      <PaperPanel key={at?.id ?? "none"} p={p} paper={p.papers.find((x) => x.id === at?.id) ?? at} open={open} car={carName(at ? p.vehiclesById.get(at.vehicleId) : undefined)} today={today} said={said} onClose={() => setOpen(false)} />
      <CounterPaper p={p} open={adding} onClose={() => setAdding(false)} carName={carName} />
    </div>
  );
}

type Props = Parameters<typeof PapersView>[0];

function PaperPanel({ p, paper, open, car, today, said, onClose }: { p: Props; paper: PaperVerification | null; open: boolean; car: string; today: string; said: ReactNode; onClose: () => void }) {
  const [original, setOriginal] = useState<{ url: string | null; error: string | null; busy: boolean } | null>(null);
  const [plate, setPlate] = useState("");
  const [seen, setSeen] = useState(false);
  const [reason, setReason] = useState("");
  const [edit, setEdit] = useState({ reference: paper?.reference ?? "", issuedOn: paper?.issuedOn ?? "", expiresOn: paper?.expiresOn ?? "", notes: paper?.notes ?? "" });
  if (!paper) return null;
  const waiting = paper.status === "PENDING", ended = !!paper.expiresOn && paper.expiresOn < today;
  const show = () => {
    setOriginal({ url: null, error: null, busy: true });
    void p.onOpenEvidence(paper.id)
      .then((url) => setOriginal({ url, error: url ? null : "No photo was added. Look at the paper itself before you accept it.", busy: false }))
      .catch((err) => setOriginal({ url: null, error: err instanceof Error ? err.message : "Could not open the photo. Try again.", busy: false }));
  };
  const answer = (decision: "VERIFIED" | "REJECTED", why: string, read?: string) => void p.onReview(paper, decision, why, read).then((ok) => { if (ok) onClose(); });
  const waitsFor = paper.verificationReason?.replace(/^Needs review:\s*/i, "").trim();
  const state = waiting ? waitsFor : paper.status === "REJECTED" ? paper.rejectionReason ?? "" : paper.verificationMode === "automatic" ? "Checked automatically" : "Checked by the team";
  const patch = paperPatch(paper, { reference: edit.reference.trim(), issuedOn: edit.issuedOn, expiresOn: edit.expiresOn, notes: edit.notes.trim() });
  return (
    <SidePanel open={open} title={KIND_NAME[paper.kind]} sub={car} onClose={onClose}
      foot={waiting ? <button type="button" className="of-go" disabled={p.busy || !seen || !plate.trim()} onClick={() => answer("VERIFIED", "", plate.trim())}>{p.busy ? "Saving" : "Accept"}</button> : null}>
      {said}
      {state ? <Note title={waiting ? "Why it waits" : paper.status === "REJECTED" ? "Not accepted" : "Accepted"}>{state}</Note> : null}
      <Rows>
        <Row title="Number" end={paper.reference} tone="plain" />
        {paper.expiresOn ? <Row title="Valid till" end={formatDate(paper.expiresOn)} tone={ended ? "late" : "plain"} /> : null}
        {paper.notes ? <Row title="Note" sub={paper.notes} /> : null}
      </Rows>
      {original?.url ? <a className="of-btn" href={original.url} target="_blank" rel="noopener noreferrer">Open the photo</a> : <button type="button" className="of-btn" disabled={original?.busy} onClick={show}>{original?.busy ? "Opening" : "See the original"}</button>}
      {original?.error ? <p className="of-error" role="alert">{original.error}</p> : null}
      {waiting ? (
        <div className="of-write">
          <Named name="Plate printed on the paper"><input className="of-field" aria-label="Plate printed on original document" maxLength={30} value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} /></Named>
          <Tick on={seen} label="I saw the original and the plate matches" onChange={setSeen} />
        </div>
      ) : null}
      {waiting ? (
        <Fold title="Not right?">
          <div className="of-write">
            <Named name="Why not?" hint="The customer sees this."><input className="of-field" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} aria-label="Rejection reason" /></Named>
            <button type="button" className="of-btn" disabled={p.busy || !reason.trim()} onClick={() => answer("REJECTED", reason.trim())}>Send to customer</button>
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
    </SidePanel>
  );
}

const BLANK = { plate: "", kind: "INSURANCE" as PaperKind, reference: "", expiresOn: "", notes: "" };
/** A paper the customer hands over in person. */
function CounterPaper({ p, open, onClose, carName }: { p: Props; open: boolean; onClose: () => void; carName: (v: Vehicle | undefined) => string }) {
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
