"use client";

// "Other": cars and colours typed by hand, from any app. Put the spelling and size right once, tap Add, and every
// app offers it from then on. A customer's studio picture waits here too, for a car we have no picture of.
import { useEffect, useState } from "react";
import { carLook, CAR_PAINTS, STAFF_SEGMENTS, findCarModel, type CarPaint, type CarRequest } from "@autodeck/core";
import { decideCarRequest, getCarRequests, sharedCarUrl, type CarDecision } from "../lib/car-list";
import { SidePanel } from "./SidePanel";
import { CarPic, Note } from "./office-kit";

const typedTimes = (n: number) => (n === 1 ? "Typed once" : `Typed ${n} times`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Asked({ row, onDone }: { row: CarRequest; onDone: () => void }) {
  const [make, setMake] = useState(row.make), [model, setModel] = useState(row.model), [sizeKey, setSizeKey] = useState("");
  const [colour, setColour] = useState(row.colour ?? ""), [paint, setPaint] = useState<CarPaint | "">(row.paint ?? "");
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const car = row.kind === "car", known = car ? findCarModel(make, model) : null;
  const size = known?.sizeKey ?? sizeKey;
  // PPF is priced by size, so the size typed with the car is only shown: the office chooses.
  const guess = STAFF_SEGMENTS.find((s) => s.key === row.sizeKey)?.label;
  const name = car ? `${row.make} ${row.model}` : (row.colour ?? "");
  async function send(answer: CarDecision) {
    setBusy(true); setProblem("");
    try { await decideCarRequest(answer); onDone(); }
    catch (e) { setProblem(e instanceof Error && e.message ? e.message : "That was not saved. Try again."); setBusy(false); }
  }
  function add() {
    if (car) {
      if (!make.trim() || !model.trim() || !size) { setProblem("Fill in the brand, model and size."); return; }
      void send({ id: row.id, decision: "add_car", make: make.trim(), model: model.trim(), sizeKey: size });
    } else {
      if (!colour.trim() || !paint) { setProblem("Write the colour and choose the closest one."); return; }
      void send({ id: row.id, decision: "add_colour", colour: colour.trim(), paint });
    }
  }
  return (
    <form className="of-card of-answer" aria-label={name} onSubmit={(e) => { e.preventDefault(); add(); }}>
      <b>{name}</b><small>{car ? `${typedTimes(row.times)}${guess ? `, as ${guess}` : ""}` : `${row.make} ${row.model}. ${typedTimes(row.times)}`}</small>
      {car ? <>
        <input className="of-field" aria-label="Brand" maxLength={50} value={make} onChange={(e) => setMake(e.target.value)} />
        <input className="of-field" aria-label="Model" maxLength={100} value={model} onChange={(e) => setModel(e.target.value)} />
        <select className="of-field" aria-label="Size" value={size} disabled={Boolean(known)} onChange={(e) => setSizeKey(e.target.value)}>
          <option value="">Size</option>{STAFF_SEGMENTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </> : <>
        <input className="of-field" aria-label="Colour" maxLength={50} value={colour} onChange={(e) => setColour(e.target.value)} />
        <span className="of-paint"><select className="of-field" aria-label="Closest colour" value={paint} onChange={(e) => setPaint(e.target.value as CarPaint | "")}>
          <option value="">Closest colour</option>{CAR_PAINTS.map((p) => <option key={p} value={p}>{cap(p)}</option>)}
        </select>{paint ? <CarPic look={carLook({ make: row.make, model: row.model, color: paint })} /> : null}</span>
      </>}
      {known ? <small>{`Already on the list as ${known.make} ${known.model}. This spelling will point to it.`}</small> : null}
      <div className="of-reach">
        <button type="button" disabled={busy} onClick={() => void send({ id: row.id, decision: "ignore" })}>Not needed</button>
        <button type="submit" data-main disabled={busy}>{busy ? "Saving" : known ? "Use this car" : "Add"}</button>
      </div>
      {problem ? <p role="alert" className="of-error">{problem}</p> : null}
    </form>
  );
}

/** One tap: everyone with the same model and colour sees this picture until they add their own. */
function Picture({ row, onDone }: { row: CarRequest; onDone: () => void }) {
  const [src, setSrc] = useState<string | null>(null), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  useEffect(() => {
    let live = true;
    sharedCarUrl(row.id).then((url) => { if (live) setSrc(url); }, () => { if (live) setProblem("The picture did not load. Close this and try again."); });
    return () => { live = false; };
  }, [row.id]);
  async function send(decision: "add_picture" | "ignore") {
    setBusy(true); setProblem("");
    try { await decideCarRequest({ id: row.id, decision }); onDone(); }
    catch (e) { setProblem(e instanceof Error && e.message ? e.message : "That was not saved. Try again."); setBusy(false); }
  }
  const name = `${row.make} ${row.model}`;
  return (
    <div className="of-card of-answer" role="group" aria-label={`Picture of ${name}`}>
      <b>{name}</b><small>{`${row.year}, ${row.paint}. For everyone with this car, until they add their own.`}</small>
      <div className="of-shared-car">{src ? <img src={src} alt={`${name} in ${row.paint}`} /> : null}</div>
      <div className="of-reach">
        <button type="button" disabled={busy} onClick={() => void send("ignore")}>Not needed</button>
        <button type="button" data-main disabled={busy || !src} onClick={() => void send("add_picture")}>{busy ? "Saving" : "Use picture"}</button>
      </div>
      {problem ? <p role="alert" className="of-error">{problem}</p> : null}
    </div>
  );
}

export function CarListPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [rows, setRows] = useState<CarRequest[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setFailed(false); setRows(null);
    getCarRequests().then((r) => { if (live) setRows(r); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [open]);
  return (
    <SidePanel open={open} title="New cars to add" sub="Every app offers what you add" onClose={onClose}>
      {failed ? <div role="alert"><Note title="Could not load the list">Close this and try again.</Note></div>
        : !rows ? <p role="status">Loading</p>
        : rows.length ? rows.map((r) => {
          const Row = r.kind === "picture" ? Picture : Asked;
          return <Row key={r.id} row={r} onDone={() => setRows((all) => all?.filter((x) => x.id !== r.id) ?? null)} />;
        })
        : <Note title="All added">New cars and car pictures show up here.</Note>}
    </SidePanel>
  );
}
