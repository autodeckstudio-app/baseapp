"use client";

// The fields that adding someone and changing someone share.
import { OVERTIME_CHOICES, STAFF_WORK, STAFF_WORK_LABEL, timeText, type StaffWork } from "@autodeck/core";

export const PinField = ({ value, label, disabled, onChange }: { value: string; label: string; disabled: boolean; onChange: (v: string) => void }) => <input className="of-field" type="password" inputMode="numeric" maxLength={4} autoComplete="new-password" aria-label={label} placeholder="4 numbers" disabled={disabled} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))} />;

/** What someone does. Undefined until the office has said; null is every kind of work. */
export function WorkPick({ value, disabled, onPick }: { value: StaffWork | null | undefined; disabled: boolean; onPick: (w: StaffWork | null) => void }) {
  return (
    <select className="of-field" aria-label="Their work" disabled={disabled} value={value === undefined ? "" : value ?? "all"} onChange={(e) => onPick(e.target.value === "all" ? null : (e.target.value as StaffWork))}>
      {value === undefined ? <option value="" disabled>What do they do?</option> : null}
      {STAFF_WORK.map((w) => <option key={w} value={w}>{STAFF_WORK_LABEL[w]}</option>)}
      <option value="all">All work</option>
    </select>
  );
}
export const WORK_HINT: Record<StaffWork, string> = {
  washer: "Sees the wash cars first.",
  detailer: "Sees washing, detailing, film and coating. Can write prices.",
  garage_manager: "Sees the whole garage, writes prices and gives cars to helpers.",
  garage_helper: "Sees the garage, takes free cars. No prices.",
};

export const TimePick = ({ value, disabled, onPick }: { value: number; disabled: boolean; onPick: (m: number) => void }) => <select className="of-field" aria-label="Extra time" disabled={disabled} value={value} onChange={(e) => onPick(Number(e.target.value))}>{[...new Set([value, ...OVERTIME_CHOICES])].filter((m) => m > 0).sort((a, b) => a - b).map((m) => <option key={m} value={m}>{timeText(m)}</option>)}</select>;
