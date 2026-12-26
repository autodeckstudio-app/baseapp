"use client";

// Cars: the day on one board, every visit in one list, and a tap opens the car in the side panel.
// Presentational only; the page feeds it.
import { useRef } from "react";
import type { CarLook } from "@autodeck/core";
import { BOARD, type BoardCard, type BoardKey, type Team } from "../lib/office-board";
import { CarPic, Note, Row, Rows } from "./office-kit";

export function Seg<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return <div className="of-seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v || l} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</div>;
}
export function Chips<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void }) {
  return <div className="of-picks" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v || l} type="button" className="of-chip" aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</div>;
}

export function Board({ columns, only, onOpen, onCantDo }: { columns: Record<BoardKey, BoardCard[]>; /** Another day has only cars coming in. */ only?: BoardKey | undefined; onOpen: (c: BoardCard) => void; /** The day cannot be done: ask its customers for a new time. */ onCantDo?: (() => void) | undefined }) {
  const box = useRef<HTMLDivElement>(null);
  const shown = BOARD.filter((c) => !only || c.key === only);
  return (
    <div ref={box} className="of-board" data-only={only ? "" : undefined}>
      {shown.map((c) => (
        <section key={c.key} aria-label={`${c.label}, ${columns[c.key].length}`}>
          <h2>{c.label}{columns[c.key].length ? <span>{columns[c.key].length}</span> : null}{c.key === "coming" && onCantDo ? <button type="button" className="of-link" onClick={onCantDo}>We can’t do these</button> : null}</h2>
          <div>
            {columns[c.key].map((x) => (
              <button key={x.key} type="button" className="of-card of-tile" onClick={() => onOpen(x)}>
                <CarPic look={x.look} />
                <b>{x.car}</b><small>{x.work}</small>
                <em data-tone={x.tone}>{x.note}</em>
              </button>
            ))}
            {columns[c.key].length ? null : <p className="of-none">{c.empty}</p>}
          </div>
        </section>
      ))}
    </div>
  );
}

export type VisitRow = { id: string; car: string; look: CarLook; sub: string; end: string; tone: "plain" | "late" | "ok" };
export function VisitRows({ rows, more, onOpen, onMore }: { rows: VisitRow[]; more: number; onOpen: (id: string) => void; onMore: () => void }) {
  if (!rows.length) return <Note title="Nothing found">Try fewer letters or another filter.</Note>;
  return (
    <>
      <Rows>{rows.map((r) => <Row key={r.id} onPress={() => onOpen(r.id)} pic={<CarPic look={r.look} />} title={r.car} sub={r.sub} end={r.end} tone={r.tone} />)}</Rows>
      {more > 0 ? <button type="button" className="of-more" onClick={onMore}>{`Show ${Math.min(more, 40)} more`}</button> : null}
    </>
  );
}
export type { Team };
