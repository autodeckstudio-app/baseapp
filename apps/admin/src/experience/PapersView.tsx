"use client";

// Papers: customer vehicle documents (RC, insurance, PUC, FASTag) awaiting
// office verification. Staff register the document from the physical copy;
// verify or reject with a reason the customer can be told.
import { useState } from "react";
import type { PaperKind, PaperVerification, Vehicle } from "@autodeck/core";
import { PageHead, Segmented } from "./Office";
import { formatDate } from "../lib/format";

const KIND_NAME: Record<PaperKind, string> = {
  RC: "RC book",
  INSURANCE: "Insurance",
  PUC: "PUC",
  FASTAG: "FASTag",
  OTHER: "Other paper",
};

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
  const [evidence, setEvidence] = useState<{paperId:string;url:string|null;error:string|null;busy:boolean}|null>(null);
  const [plate, setPlate] = useState("");
  const [found, setFound] = useState<Vehicle | null | "searching" | "missing">(null);
  const [kind, setKind] = useState<PaperKind>("INSURANCE");
  const [reference, setReference] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [notes, setNotes] = useState("");
  const [verifyId, setVerifyId] = useState<string | null>(null);
  const [inspectedPlate, setInspectedPlate] = useState("");
  const [originalInspected, setOriginalInspected] = useState(false);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [edit, setEdit] = useState<{ paperId: string; reference: string; issuedOn: string; expiresOn: string; notes: string } | null>(null);

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const vehicleName = (v: Vehicle | undefined) => (v ? `${v.make} ${v.model} · ${v.registrationNumber}` : "Car not found");
  const why = (paper: PaperVerification) => {
    const reason = paper.verificationReason?.replace(/^Needs review:\s*/i, "").trim();
    if (paper.status === "REJECTED") return paper.rejectionReason ? `Not accepted: ${paper.rejectionReason}` : "Not accepted.";
    if (paper.status === "VERIFIED") return paper.verificationMode === "automatic" ? "Checked automatically." : "Checked by staff.";
    return reason ? `Why it waits: ${reason}` : "Check the original before you accept it.";
  };
  const openOriginal = (paper: PaperVerification) => {
    setEvidence({ paperId: paper.id, url: null, error: null, busy: true });
    void p.onOpenEvidence(paper.id)
      .then((url) => setEvidence({ paperId: paper.id, url, error: url ? null : "No photo was added. Check the paper itself before you accept it.", busy: false }))
      .catch((err) => setEvidence({ paperId: paper.id, url: null, error: err instanceof Error ? err.message : "Could not open the photo. Try again.", busy: false }));
  };
  const close = () => { setVerifyId(null); setRejectId(null); setRejectReason(""); setInspectedPlate(""); setOriginalInspected(false); };

  return (
    <div className="ax-page ax-papers">
      <PageHead eyebrow="People" title="Documents" />
      <p className="ax-note">Papers customers add wait here. Look at the original, then accept it or say why not. The customer is told either way.</p>
      {p.error && <p className="ax-status-msg ax-status-msg--warn" role="alert">{p.error}</p>}
      {p.message && <p className="ax-status-msg">{p.message}</p>}

      <div className="ax-detail">
        <div className="ax-detail-main">
          <section className="ax-panel">
            <Segmented<StatusFilter>
              value={p.filter}
              options={[
                { value: "PENDING", label: "To check" },
                { value: "VERIFIED", label: "Accepted" },
                { value: "REJECTED", label: "Not accepted" },
              ]}
              onChange={p.onFilter}
            />
            {p.loading ? (
              [0, 1, 2].map((i) => <div key={i} className="ax-skel ax-skel--row" />)
            ) : p.papers.length === 0 ? (
              <p className="ax-note">{p.filter === "PENDING" ? "Nothing to check. New papers show up here as customers add them." : "None yet."}</p>
            ) : (
              <ul className="ax-paper-list">
                {p.papers.map((paper) => {
                  const expired = paper.expiresOn !== null && paper.expiresOn < today;
                  const checking = verifyId === paper.id, refusing = rejectId === paper.id, editing = edit?.paperId === paper.id;
                  return (
                    <li key={paper.id} className="ax-paper-card">
                      <div className="ax-paper-top">
                        <span className="ax-close-h">{KIND_NAME[paper.kind]}</span>
                        {expired && <span className="ax-expiry ax-expiry--danger">Expired</span>}
                      </div>
                      <p className="ax-paper-car">{vehicleName(p.vehiclesById.get(paper.vehicleId))}</p>
                      <p className="ax-sub">Number {paper.reference}{paper.expiresOn ? ` · valid till ${formatDate(paper.expiresOn)}` : ""}</p>
                      <p className="ax-sub">{why(paper)}</p>

                      <div className="ax-paper-links">
                        <button type="button" className="ax-svc-link" disabled={evidence?.busy} onClick={() => openOriginal(paper)}>See the original</button>
                        {p.onUpdate && !editing && <button type="button" className="ax-svc-link" disabled={p.busy} onClick={() => { close(); setEdit({ paperId: paper.id, reference: paper.reference, issuedOn: paper.issuedOn ?? "", expiresOn: paper.expiresOn ?? "", notes: paper.notes ?? "" }); }}>Correct details</button>}
                        {paper.status === "PENDING" && !refusing && !checking && <button type="button" className="ax-svc-link" onClick={() => { close(); setEdit(null); setRejectId(paper.id); }}>Not accepted</button>}
                      </div>
                      {evidence?.paperId === paper.id && (evidence.busy ? <p className="ax-sub">Opening…</p> : evidence.url ? <a className="ax-paper-open" href={evidence.url} target="_blank" rel="noopener noreferrer">Open the photo (link works for a few minutes)</a> : <p className="ax-sub" role="alert">{evidence.error}</p>)}

                      {editing && edit && (
                        <div className="ax-paper-form" role="group" aria-label="Correct document details">
                          <input value={edit.reference} onChange={(e) => setEdit({ ...edit, reference: e.target.value })} maxLength={120} placeholder="Paper or policy number" aria-label="Reference number" disabled={p.busy} />
                          <div className="ax-form-pair">
                            <label className="ax-sub">Issued on<input type="date" value={edit.issuedOn} onChange={(e) => setEdit({ ...edit, issuedOn: e.target.value })} aria-label="Issued on" disabled={p.busy} /></label>
                            <label className="ax-sub">Valid till<input type="date" value={edit.expiresOn} onChange={(e) => setEdit({ ...edit, expiresOn: e.target.value })} aria-label="Expires on" disabled={p.busy} /></label>
                          </div>
                          <input value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} maxLength={300} placeholder="Note (optional)" aria-label="Note" disabled={p.busy} />
                          {paper.status !== "PENDING" && <p className="ax-note">Saving moves it back to To check, so someone looks at the original again.</p>}
                          <button
                            type="button"
                            className="ax-close-btn"
                            disabled={p.busy || !edit.reference.trim()}
                            onClick={() => {
                              const patch = paperPatch(paper, { reference: edit.reference.trim(), issuedOn: edit.issuedOn, expiresOn: edit.expiresOn, notes: edit.notes.trim() });
                              if (Object.keys(patch).length === 0) { setEdit(null); return; }
                              void p.onUpdate?.(paper, patch).then((ok) => { if (ok) setEdit(null); });
                            }}
                          >
                            Save changes
                          </button>
                          <button type="button" className="ax-svc-link" disabled={p.busy} onClick={() => setEdit(null)}>Cancel</button>
                        </div>
                      )}

                      {paper.status === "PENDING" && !editing && (checking ? (
                        <div className="ax-paper-form">
                          <input aria-label="Plate printed on original document" placeholder="Plate printed on the paper" maxLength={30} value={inspectedPlate} onChange={(e) => setInspectedPlate(e.target.value.toUpperCase())} />
                          <label className="ax-paper-tick"><input type="checkbox" checked={originalInspected} onChange={(e) => setOriginalInspected(e.target.checked)} /><span>I saw the original and the plate matches</span></label>
                          <button type="button" className="ax-close-btn" disabled={p.busy || !originalInspected || !inspectedPlate.trim()} onClick={() => void p.onReview(paper, "VERIFIED", "", inspectedPlate.trim()).then((ok) => { if (ok) close(); })}>Accept</button>
                          <button type="button" className="ax-svc-link" disabled={p.busy} onClick={close}>Cancel</button>
                        </div>
                      ) : refusing ? (
                        <div className="ax-paper-form">
                          <input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} maxLength={300} placeholder="Why not? The customer sees this" aria-label="Rejection reason" />
                          <button type="button" className="ax-close-btn" disabled={p.busy || !rejectReason.trim()} onClick={() => void p.onReview(paper, "REJECTED", rejectReason.trim()).then((ok) => { if (ok) close(); })}>Send to customer</button>
                          <button type="button" className="ax-svc-link" disabled={p.busy} onClick={close}>Cancel</button>
                        </div>
                      ) : (
                        <button type="button" className="ax-close-btn" disabled={p.busy} onClick={() => { close(); setEdit(null); setVerifyId(paper.id); }}>Check it</button>
                      ))}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="ax-detail-side">
          <section className="ax-panel ax-paper-form">
            <h2 className="ax-close-h">Add a paper at the counter</h2>
            <p className="ax-sub">For a paper a customer hands over in person.</p>
            <div className="ax-form-pair">
              <input value={plate} onChange={(e) => { setPlate(e.target.value.toUpperCase()); setFound(null); }} placeholder="Plate, e.g. GJ01AB1234" aria-label="Vehicle plate" disabled={p.busy} />
              <button
                type="button"
                className="ax-svc-link"
                disabled={p.busy || plate.trim().length < 6}
                onClick={() => {
                  setFound("searching");
                  void p.onResolvePlate(plate.trim()).then((v) => setFound(v ?? "missing"));
                }}
              >
                Find car
              </button>
            </div>
            {found === "searching" && <p className="ax-note">Searching…</p>}
            {found === "missing" && <p className="ax-status-msg ax-status-msg--warn">No car with that plate.</p>}
            {found && found !== "searching" && found !== "missing" && <p className="ax-status-msg">{vehicleName(found)}</p>}
            <div className="ax-form-pair">
              <select value={kind} onChange={(e) => setKind(e.target.value as PaperKind)} aria-label="Document kind" disabled={p.busy}>
                {(Object.keys(KIND_NAME) as PaperKind[]).map((k) => (
                  <option key={k} value={k}>{KIND_NAME[k]}</option>
                ))}
              </select>
              <input type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} aria-label="Expiry date" disabled={p.busy} />
            </div>
            <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Paper or policy number" aria-label="Reference number" disabled={p.busy} />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Note (optional)" aria-label="Note" disabled={p.busy} />
            <button
              type="button"
              className="ax-close-btn"
              disabled={p.busy || !found || found === "searching" || found === "missing" || !reference.trim()}
              onClick={() => {
                if (!found || found === "searching" || found === "missing") return;
                p.onSubmit({ vehicleId: found.id, kind, reference: reference.trim(), expiresOn, notes: notes.trim() });
                setReference(""); setExpiresOn(""); setNotes(""); setFound(null); setPlate("");
              }}
            >
              Add for checking
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
