"use client";

// Car records: every car on file. A tap opens the car in the side panel with its papers
// (insurance, FASTag, PUC, RC, warranty), how long each has left, and what can be corrected.
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { PAINT_PROTECTION, carLook, type Vehicle, type Protection, type ProtectionKind, type ProtectionStatus, type PaperVerification, type PaperKind, type PaperStatus } from "@autodeck/core";
import { formatDate, formatPlate } from "../lib/format";
import { CarPic, Named, Note, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";

export const KIND_LABEL: Record<ProtectionKind, string> = {
  insurance: "Insurance",
  fasttag: "FASTag",
  puc: "PUC certificate",
  rc: "Registration (RC)",
  extended_warranty: "Extended warranty",
  ceramic: "Ceramic coating",
  ppc: "Paint protection coating (PPC)",
  pps: "Sprayed film (PPS)",
  ppf: "Paint protection film (PPF)",
  other: "Other",
};
const KINDS = Object.keys(KIND_LABEL) as ProtectionKind[];

const DOC_KIND_LABEL: Record<PaperKind, string> = {
  RC: "Registration (RC)",
  INSURANCE: "Insurance",
  PUC: "PUC certificate",
  FASTAG: "FASTag",
  OTHER: "Other",
};

const DOC_STATUS_LABEL: Record<PaperStatus, string> = {
  PENDING: "To check",
  VERIFIED: "Accepted",
  REJECTED: "Not accepted",
};

function docTitle(d: PaperVerification): string {
  return d.kind === "OTHER" && d.title ? d.title : DOC_KIND_LABEL[d.kind];
}

export interface ProtectionDraft {
  kind: ProtectionKind;
  provider: string;
  policyNumber: string;
  startDate: string;
  expiryDate: string;
  notes: string;
}
const EMPTY: ProtectionDraft = { kind: "insurance", provider: "", policyNumber: "", startDate: "", expiryDate: "", notes: "" };

// An admin correction edits the viewed record's declarative fields and, for
// cosmetic records only, its coverage scope. `coverage` is undefined when the
// admin explicitly chose to keep the recorded scope - the choice itself is
// never defaulted for them.
export type CoverageLevel = NonNullable<Protection["coverage"]>;
// A blank field is an explicit CLEAR (null), never a silent keep; an omitted
// change is only ever the recorded value itself (coverage "keep", or a field
// the admin did not blank).
export interface CorrectionDraft {
  provider: string | null;
  policyNumber: string | null;
  startDate: string | null;
  expiryDate: string | null;
  notes: string | null;
  warrantyYears: number | null;
  coverage: CoverageLevel | undefined;
}
export const COVERAGE_LABEL: Record<CoverageLevel, string> = {
  full_body: "Full body",
  full_front: "Full front",
  high_impact: "High-impact kit",
};
const CORRECTABLE_KINDS: ProtectionKind[] = [...PAINT_PROTECTION];
export function lifecycleLabel(lifecycle: Protection["lifecycle"]): string {
  // Malformed legacy values render as neutral history, never a guessed
  // "Removed".
  if (lifecycle === "superseded") return "Replaced";
  if (lifecycle === "removed") return "Removed";
  return "History";
}

// Whole days from `today` to an ISO date; negative when past.
export function daysLeft(expiry: string, today: string): number {
  return Math.round((Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

/** How long a paper has left, in words, and whether that needs someone. */
export function expiryWords(date: string | null, today: string): { text: string; late: boolean } {
  if (!date) return { text: "No end date", late: false };
  const d = daysLeft(date, today), days = `${Math.abs(d)} day${Math.abs(d) === 1 ? "" : "s"}`;
  if (d < 0) return { text: `Ended ${formatDate(date)}`, late: true };
  return { text: d === 0 ? "Ends today" : d <= 30 ? `${days} left` : `Till ${formatDate(date)}`, late: d <= 30 };
}
const isCurrent = (x: Protection) => (x.lifecycle ?? "current") === "current";
/** Only what is known: company, number and when it ends. */
const factsOf = (x: Protection, today: string) => [x.provider, x.policyNumber, isCurrent(x) && x.status === "expired" ? "Ended" : x.expiryDate ? expiryWords(x.expiryDate, today).text : ""].filter(Boolean).join(", ");

/** Cars on file and the papers their owners sent: one page, two lists. */
export function RecordsSwitch({ at }: { at: "cars" | "papers" }) {
  const go = (key: typeof at, href: string, label: string) => <Link href={href} aria-current={at === key ? "page" : undefined}>{label}</Link>;
  return <nav className="of-seg" aria-label="Car records">{go("cars", "/vehicles", "Cars")}{go("papers", "/papers", "Papers")}</nav>;
}

function Form({ title, note, onSubmit, children }: { title: string; note?: string; onSubmit: (e: { preventDefault: () => void }) => void; children: ReactNode }) {
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => { box.current?.scrollIntoView?.({ block: "nearest" }); }, []);
  return <form ref={box} className="of-card of-write" onSubmit={onSubmit}><h3 className="of-h3">{title}</h3>{note ? <p className="of-soft">{note}</p> : null}{children}</form>;
}

export function VehiclesView(p: {
  today: string;
  searching: boolean;
  vehicle: Vehicle | null;
  protections: Protection[];
  documents: PaperVerification[];
  error: string | null;
  message: string | null;
  fleet: Vehicle[];
  ownerNames: Record<string, string>;
  onPick: (v: Vehicle) => void;
  onOpenOwner: (ownerId: string) => void;
  onSearch: (plate: string) => void;
  onAdd: (draft: ProtectionDraft) => void;
  // Authority fingerprint of the viewing session (uid|tenant|studio|role|
  // verifying) and the page's selection generation. Any change disarms an
  // open correction permanently.
  authorityKey: string;
  selectionKey: string;
  // Callbacks hand back the fingerprint captured at arm/event time so the
  // parent can refuse retained invocations; they never read current state.
  onStatus: (vehicle: Vehicle, prot: Protection, status: ProtectionStatus, capturedFp: string) => void;
  onCorrect: (vehicle: Vehicle, prot: Protection, draft: CorrectionDraft, capturedFp: string) => void;
  onRemove?: (vehicle: Vehicle, how: "archive" | "delete") => void;
  /** A film or coating the customer added that is not on the car. A copy is kept. */
  onRemoveFilm?: (film: Protection) => void;
}) {
  const [removing, setRemoving] = useState(false);
  // Closed by hand: the car stays read, so the panel can slide away with its content; the next pick opens it again.
  const [shut, setShut] = useState(false);
  const [shown, setShown] = useState(40);
  const [plate, setPlate] = useState("");
  const [draft, setDraft] = useState<ProtectionDraft>(EMPTY);
  const [adding, setAdding] = useState(false);
  // Frozen correction target: the FULL identity (viewed vehicle + record) is
  // captured at open with a fresh generation. Navigating to another car
  // disarms the generation PERMANENTLY - an A->B->A round trip never revives
  // the form - so a correction can never land on a different car's record,
  // and a later snapshot of the same record never retargets it.
  const [target, setTarget] = useState<{ gen: number; vehicle: Vehicle; prot: Protection } | null>(null);
  const genRef = useRef(0);
  // The CURRENTLY armed correction: immutable arm id + full authority
  // fingerprint. A retained old submit compares against THIS ref, so a
  // cancel, navigation, authority change, or fresh re-arm makes it a no-op.
  const armRef = useRef<{ gen: number; fp: string } | null>(null);
  const [corr, setCorr] = useState({ provider: "", policyNumber: "", startDate: "", expiryDate: "", notes: "", warrantyYears: "" });
  // Explicit scope election: null until the admin picks, including "keep".
  const [scopeChoice, setScopeChoice] = useState<"keep" | CoverageLevel | null>(null);
  const [corrError, setCorrError] = useState<string | null>(null);

  const fpOf = (v: Vehicle | null) => (v ? `${v.id}|${v.tenantId}|${v.ownerId}|${p.authorityKey}|${p.selectionKey}` : "");

  function openCorrection(x: Protection) {
    // Synchronous read-scope guard: the row must belong to the car actually
    // being viewed (a stale list from a previous car can never arm).
    if (!p.vehicle || x.vehicleId !== p.vehicle.id || x.tenantId !== p.vehicle.tenantId) return;
    setAdding(false);
    setCorrError(null);
    genRef.current += 1;
    armRef.current = { gen: genRef.current, fp: fpOf(p.vehicle) };
    setTarget({ gen: genRef.current, vehicle: p.vehicle, prot: x });
    setCorr({
      provider: x.provider ?? "",
      policyNumber: x.policyNumber ?? "",
      startDate: x.startDate ?? "",
      expiryDate: x.expiryDate ?? "",
      notes: x.notes ?? "",
      warrantyYears: (x.warrantyYears !== null && x.warrantyYears !== undefined) ? String(x.warrantyYears) : "",
    });
    setScopeChoice(null);
  }

  // Synchronous render-time disarm (no effect window): the moment the viewed
  // car, its owner/tenant, or the session authority differs from the armed
  // fingerprint, the arm is dead - and an A->B->A round trip never revives
  // it, because only a fresh openCorrection mints a new generation.
  if (armRef.current && fpOf(p.vehicle ?? null) !== armRef.current.fp) armRef.current = null;
  const live = target && armRef.current && armRef.current.gen === target.gen ? target : null;

  function submitCorrection(e: { preventDefault: () => void }) {
    e.preventDefault();
    // Retained-submit guard: only the CURRENTLY armed generation may submit.
    if (!live || !armRef.current || armRef.current.gen !== live.gen) return;
    const cosmetic = CORRECTABLE_KINDS.includes(live.prot.kind);
    // The handler itself enforces the election - a disabled button is not a
    // guard against Enter/direct submit.
    if (cosmetic && scopeChoice === null) {
      setCorrError("Choose a coverage scope first. Keep as recorded changes nothing.");
      return;
    }
    let warrantyYears: number | null = null;
    if (corr.warrantyYears.trim() !== "") {
      const n = Number(corr.warrantyYears);
      if (!Number.isInteger(n) || n < 1 || n > 50) {
        setCorrError("Warranty years must be a whole number between 1 and 50.");
        return;
      }
      warrantyYears = n;
    }
    const clear = (v: string) => (v.trim() === "" ? null : v.trim());
    const capturedFp = armRef.current.fp;
    armRef.current = null;
    p.onCorrect(live.vehicle, live.prot, {
      provider: clear(corr.provider),
      policyNumber: clear(corr.policyNumber),
      startDate: clear(corr.startDate),
      expiryDate: clear(corr.expiryDate),
      notes: clear(corr.notes),
      warrantyYears,
      coverage: scopeChoice === null || scopeChoice === "keep" ? undefined : scopeChoice,
    }, capturedFp);
    setTarget(null);
  }
  const plateKey = (r: string | undefined) => (r ?? "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const counts = new Map<string, number>();
  for (const v of p.fleet) { const k = plateKey(v.registrationNumber); if (k) counts.set(k, (counts.get(k) ?? 0) + 1); }
  const dupes = new Set([...counts].filter(([, n]) => n > 1).map(([k]) => k));
  const f = plate.trim().toLowerCase();
  const found = [...p.fleet]
    .filter((v) => !f || (!!f.replace(/[^a-z0-9]/g, "") && plateKey(v.registrationNumber).toLowerCase().includes(f.replace(/[^a-z0-9]/g, ""))) || [v.make, v.model, p.ownerNames[v.ownerId]].filter(Boolean).join(" ").toLowerCase().includes(f))
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  const car = p.vehicle, open = !!car && !shut;
  const nameOf = (v: Vehicle) => [v.make, v.model].filter(Boolean).join(" ") || "Car";
  const close = () => { armRef.current = null; setTarget(null); setAdding(false); setRemoving(false); setShut(true); };
  // A stale list from another car can never be answered here.
  const mark = (x: Protection, status: ProtectionStatus) => { if (p.vehicle && x.vehicleId === p.vehicle.id && x.tenantId === p.vehicle.tenantId) p.onStatus(p.vehicle, x, status, fpOf(p.vehicle)); };
  const asked = p.protections.filter((x) => isCurrent(x) && x.status === "unverified"), kept = p.protections.filter((x) => !asked.includes(x));
  const said = <>{p.error ? <p className="of-error" role="alert">{p.error}</p> : null}{p.message ? <p className="of-ok" role="status">{p.message}</p> : null}</>;
  const put = <K extends keyof typeof corr>(k: K) => (e: { target: { value: string } }) => setCorr({ ...corr, [k]: e.target.value });
  const write = <K extends keyof ProtectionDraft>(k: K) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });

  return (
    <div className="of-page">
      <h1 className="of-only-read">Car records</h1>
      <div className="of-tools-row">
        <RecordsSwitch at="cars" />
        <form className="of-find" role="search" onSubmit={(e) => { e.preventDefault(); if (plate.trim().length < 4) return; setShut(false); p.onSearch(plate); }}>
          <input className="of-field" type="search" value={plate} onChange={(e) => { setPlate(e.target.value.toUpperCase()); setShown(40); }} placeholder="Plate, car or owner" aria-label="Number plate" />
        </form>
      </div>
      {open ? null : said}
      {dupes.size > 0 ? <Note title={dupes.size === 1 ? "One plate is on two cars" : `${dupes.size} plates are on more than one car`}>Check the owner before you book.</Note> : null}
      {p.searching ? <p className="of-soft" role="status">Looking</p> : null}
      {found.length ? (
        <>
          <Rows>{found.slice(0, shown).map((v) => <Row key={v.id} onPress={() => { setShut(false); p.onPick(v); }} pic={<CarPic look={carLook(v)} />} title={nameOf(v)} sub={[v.registrationNumber ? formatPlate(v.registrationNumber) : "No plate", p.ownerNames[v.ownerId]].filter(Boolean).join(", ")} {...(dupes.has(plateKey(v.registrationNumber)) ? { end: "Same plate twice", tone: "late" as const } : { end: "Open" })} />)}</Rows>
          {found.length > shown ? <button type="button" className="of-more" onClick={() => setShown(shown + 40)}>{`Show ${Math.min(found.length - shown, 40)} more`}</button> : null}
        </>
      ) : <Note title={f ? "No car matches that" : "No cars yet"}>Type a number plate to start.</Note>}

      <SidePanel open={open} title={car ? nameOf(car) : "Car"} sub={car ? [car.registrationNumber ? formatPlate(car.registrationNumber) : "", car.color, car.year].filter(Boolean).join(", ") : ""} onClose={close}>
        {car ? (
          <>
            {said}
            {live ? (
              <Form title={KIND_LABEL[live.prot.kind]} note="An empty field is removed from the record." onSubmit={submitCorrection}>
                <Named name="Company"><input className="of-field" value={corr.provider} onChange={put("provider")} aria-label="Correct provider" /></Named>
                <Named name="Policy or reference number"><input className="of-field" value={corr.policyNumber} onChange={put("policyNumber")} aria-label="Correct policy number" /></Named>
                <div className="of-pair of-pair--dates">
                  <Named name="Starts"><input className="of-field" type="date" value={corr.startDate} onChange={put("startDate")} aria-label="Correct start date" /></Named>
                  <Named name="Ends"><input className="of-field" type="date" value={corr.expiryDate} onChange={put("expiryDate")} aria-label="Correct expiry date" /></Named>
                </div>
                <Named name="Warranty in years"><input className="of-field" inputMode="numeric" value={corr.warrantyYears} onChange={put("warrantyYears")} aria-label="Correct warranty years" /></Named>
                <Named name="Note"><input className="of-field" value={corr.notes} onChange={put("notes")} aria-label="Correct notes" /></Named>
                {CORRECTABLE_KINDS.includes(live.prot.kind) ? (
                  <fieldset className="of-choose">
                    <legend>Which parts are covered? Choose one</legend>
                    <label className="of-tick"><input type="radio" name="corr-scope" checked={scopeChoice === "keep"} onChange={() => setScopeChoice("keep")} /><span>Keep as recorded{live.prot.coverage ? ` (${COVERAGE_LABEL[live.prot.coverage]})` : " (not on file)"}</span></label>
                    {(Object.keys(COVERAGE_LABEL) as CoverageLevel[]).map((c) => <label className="of-tick" key={c}><input type="radio" name="corr-scope" checked={scopeChoice === c} onChange={() => setScopeChoice(c)} /><span>{COVERAGE_LABEL[c]}</span></label>)}
                  </fieldset>
                ) : null}
                {corrError ? <p className="of-error" role="alert">{corrError}</p> : null}
                <button type="submit" className="of-go" disabled={CORRECTABLE_KINDS.includes(live.prot.kind) && scopeChoice === null}>Save changes</button>
                {live.prot.status === "unverified" ? null : <button type="button" className="of-btn" onClick={() => { const x = live.prot; armRef.current = null; setTarget(null); mark(x, x.status === "expired" ? "verified" : "expired"); }}>{live.prot.status === "expired" ? "It is still running" : "It has ended"}</button>}
                <button type="button" className="of-link" onClick={() => { armRef.current = null; setTarget(null); }}>Cancel</button>
              </Form>
            ) : adding ? (
              <Form title="Add a paper" onSubmit={(e) => { e.preventDefault(); p.onAdd(draft); setDraft(EMPTY); setAdding(false); }}>
                <Named name="Type"><select className="of-field" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as ProtectionKind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></Named>
                <Named name="Company"><input className="of-field" value={draft.provider} onChange={write("provider")} placeholder="ICICI Lombard" /></Named>
                <Named name="Policy or reference number"><input className="of-field" value={draft.policyNumber} onChange={write("policyNumber")} /></Named>
                <div className="of-pair of-pair--dates">
                  <Named name="Starts"><input className="of-field" type="date" value={draft.startDate} onChange={write("startDate")} /></Named>
                  <Named name="Ends"><input className="of-field" type="date" value={draft.expiryDate} onChange={write("expiryDate")} /></Named>
                </div>
                <Named name="Note"><input className="of-field" value={draft.notes} onChange={write("notes")} /></Named>
                <button type="submit" className="of-go">Save</button>
                <button type="button" className="of-btn" onClick={() => setAdding(false)}>Cancel</button>
              </Form>
            ) : <div className="of-stand"><CarPic look={carLook(car)} view="three" /></div>}
            {car.ownerId ? <Rows><Row onPress={() => p.onOpenOwner(car.ownerId)} title={p.ownerNames[car.ownerId] ?? "Owner"} sub="Owner. Calls, visits and car details" end="Open" /></Rows> : null}
            {asked.length > 0 ? (
              <Sec title={asked.length === 1 ? "Is this on the car?" : "Are these on the car?"}>
                {asked.map((x) => (
                  <div key={x.id} className="of-card of-write">
                    <Row title={KIND_LABEL[x.kind]} sub={[x.source === "customer" ? "The customer added this" : "Nobody has checked this yet", factsOf(x, p.today)].filter(Boolean).join(". ")} onPress={() => openCorrection(x)} end="Edit" />
                    <div className="of-pair">
                      {p.onRemoveFilm ? <button type="button" className="of-btn" onClick={() => p.onRemoveFilm?.(x)}>No, remove</button> : null}
                      <button type="button" className="of-btn of-btn--main" onClick={() => mark(x, "verified")}>Yes, it is</button>
                    </div>
                  </div>
                ))}
              </Sec>
            ) : null}
            <Sec title="Protection and papers" end={live || adding ? undefined : <button type="button" className="of-link" onClick={() => { armRef.current = null; setTarget(null); setAdding(true); }}>Add a paper</button>}>
              {kept.length ? <Rows>{kept.map((x) => {
                // History is evidence and never changes: no Edit on a replaced or removed record.
                const now = isCurrent(x), sub = factsOf(x, p.today);
                return <Row key={x.id} title={KIND_LABEL[x.kind]} {...(sub ? { sub } : {})} {...(now ? { onPress: () => openCorrection(x), end: "Edit" } : { end: lifecycleLabel(x.lifecycle), tone: "plain" as const })} />;
              })}</Rows> : p.documents.length || asked.length ? <p className="of-soft">Nothing added by the studio yet.</p> : <Note title="Nothing yet">Add insurance, PUC or a warranty. The owner is reminded before it ends.</Note>}
            </Sec>
            {p.documents.length > 0 ? (
              <Sec title="Papers from the customer">
                <Rows>{p.documents.map((d) => { const e = expiryWords(d.expiresOn, p.today); return <Row key={d.id} href={`/papers?status=${d.status}&paper=${d.id}`} title={docTitle(d)} {...(d.status === "PENDING" ? { sub: [d.reference, d.expiresOn ? e.text : ""].filter(Boolean).join(", "), end: "Check it" } : { sub: [d.reference, DOC_STATUS_LABEL[d.status]].filter(Boolean).join(", "), end: e.text, tone: e.late ? "late" as const : "plain" as const })} />; })}</Rows>
              </Sec>
            ) : null}
            {p.onRemove ? removing ? (
              <div className="of-card of-write">
                <p>Old visits and bills stay. A hidden car can come back from its owner&apos;s page. A deleted one cannot.</p>
                <div className="of-pair">
                  <button type="button" className="of-btn" onClick={() => { p.onRemove?.(car, "archive"); setRemoving(false); }}>Hide it</button>
                  <button type="button" className="of-btn" onClick={() => { p.onRemove?.(car, "delete"); setRemoving(false); }}>Delete it</button>
                </div>
                <button type="button" className="of-link" onClick={() => setRemoving(false)}>Keep it</button>
              </div>
            ) : <Rows><Row onPress={() => setRemoving(true)} title="Remove this car" sub="Sold, a test or a mistake" end="Remove" tone="late" /></Rows> : null}
          </>
        ) : null}
      </SidePanel>
    </div>
  );
}
