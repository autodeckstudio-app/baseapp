"use client";

// Bookings: what waits for the office first, then one day or every date, with how full the week is beside it.
import type { ReactNode } from "react";
import type { BookingStatus } from "@autodeck/core";
import { DropPriceRequest } from "../components/DropRequest";
import { formatDayLong, shiftDay } from "../lib/format";
import { statusLabel } from "../lib/status-label";
import { Seg, VisitRows, type VisitRow } from "./floor-view";
import { Fold, Note, Row, Rows, Sec } from "./office-kit";
import { OfficeIcon } from "./OfficeIcon";

export const BOOKING_STATUSES: BookingStatus[] = ["PENDING", "CONFIRMED", "ACTIVE", "COMPLETED", "CANCELLED", "EXPIRED"];
export type BookingFilters = { status: BookingStatus | ""; date: string; serviceId: string; search: string };

export function BookingsView({ today, filters: f, onFilter, services, waiting, onDrop, rows, cancelled, codeNote, older, onOpen, onOlder, onAdd, children }: {
  today: string; filters: BookingFilters; onFilter: (next: Partial<BookingFilters>) => void; services: [string, string][];
  waiting: { id: string; title: string; sub: string; need: string; /** An unpaid price request the office can say no to here. */ canDrop?: boolean }[]; onDrop: (input: { bookingId: string; reason: string; feeAction: "waive" }) => Promise<unknown>; rows: VisitRow[]; cancelled: VisitRow[]; codeNote: string | null; older: boolean;
  onOpen: (id: string) => void; onOlder: () => void; onAdd: () => void; /** The week plan. */ children: ReactNode;
}) {
  const day = f.date !== "", narrowed = !!(f.status || f.serviceId || f.search.trim());
  return (
    <div className="of-page">
      <h1 className="of-only-read">Bookings</h1>
      <div className="of-tools-row">
        <Seg label="Show" value={day ? "day" : "all"} options={[["day", "One day"], ["all", "All dates"]]} onPick={(v) => onFilter(v === "day" ? { date: today, status: "", serviceId: "" } : { date: "" })} />
        <input className="of-field of-find of-find--last" type="search" aria-label="Search" placeholder="Name, plate or booking ID" value={f.search} onChange={(e) => onFilter({ search: e.target.value })} />
        <button type="button" className="of-go of-go--small" onClick={onAdd}>Add booking</button>
      </div>
      {waiting.length ? <Sec title="Waiting for you"><Rows>{waiting.map((w) => <div key={w.id} className="of-asks"><Row onPress={() => onOpen(w.id)} title={w.title} sub={w.sub} end={w.canDrop ? "Price" : w.need} tone={w.canDrop ? "go" : "late"} />{w.canDrop ? <DropPriceRequest bookingId={w.id} drop={onDrop} /> : null}</div>)}</Rows></Sec> : null}
      <div className="of-cols">
        <div className="of-stack">
          <div className="of-filters">
            {day ? <>
              <div className="of-month" role="group" aria-label="Day">
                <button type="button" className="of-round" aria-label="Day before" onClick={() => onFilter({ date: shiftDay(f.date, -1) })}><OfficeIcon name="back" size={18} /></button>
                <b aria-live="polite">{f.date === today ? "Today" : formatDayLong(f.date)}</b>
                <button type="button" className="of-round" aria-label="Day after" onClick={() => onFilter({ date: shiftDay(f.date, 1) })}><OfficeIcon name="next" size={18} /></button>
              </div>
              <input className="of-field of-field--date" type="date" aria-label="Pick a date" value={f.date} onChange={(e) => onFilter({ date: e.target.value })} />
            </> : <>
            <select className="of-field" aria-label="Status" value={f.status} onChange={(e) => onFilter({ status: e.target.value as BookingStatus | "" })}><option value="">Any status</option>{BOOKING_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}</select>
            <select className="of-field" aria-label="Service" value={f.serviceId} onChange={(e) => onFilter({ serviceId: e.target.value })}><option value="">Any service</option>{services.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
            </>}
          </div>
          {codeNote ? <p className="of-soft" role="status">{codeNote}</p> : null}
          {rows.length ? <VisitRows rows={rows} more={0} onOpen={onOpen} onMore={() => undefined} /> : narrowed || !day ? <Note title="Nothing found">Try fewer letters or another filter.</Note> : <Note title="No bookings on this day">New ones show up here.</Note>}
          {cancelled.length ? <Fold title={`Cancelled, ${cancelled.length}`}><VisitRows rows={cancelled} more={0} onOpen={onOpen} onMore={() => undefined} /></Fold> : null}
          {older ? <button type="button" className="of-more" onClick={onOlder}>Show older bookings</button> : null}
        </div>
        {children}
      </div>
    </div>
  );
}
