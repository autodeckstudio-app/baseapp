"use client";

// Booking rules: every number the owner may change. New bookings follow what is saved here; bookings already made keep
// the rules they were made under. The 20% that reserves bigger work is part of the payment itself and is not changed here.
import { useState } from "react";
import { BOOKING_RULE_LIMITS, rulesInForce, type BookingRuleSet, type StudioConfig } from "@autodeck/core";
import { Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

type Key = keyof typeof BOOKING_RULE_LIMITS;
const GROUPS: { name: string; rows: { key: Key; label: string; unit: string }[] }[] = [
  { name: "Wash and detailing", rows: [
    { key: "dailyFreeHours", label: "Free to move or cancel until", unit: "hours before" },
    { key: "dailyLatePercent", label: "Charge after that", unit: "%" },
    { key: "dailyNoticeMinutes", label: "Earliest a customer can come", unit: "minutes from now" },
    { key: "finishLateMinutes", label: "Finish the same night, up to", unit: "minutes after closing" },
  ] },
  { name: "Protection, garage, modifications", rows: [
    { key: "bigFreeHours", label: "Free to move or cancel until", unit: "hours before" },
    { key: "bigLatePercent", label: "Charge after that", unit: "%" },
    { key: "bigLateMaxPaise", label: "Never more than", unit: "₹ a visit" },
    { key: "bigNoticeMinutes", label: "Earliest a customer can come", unit: "minutes from now" },
  ] },
  { name: "Orders and prices", rows: [
    { key: "orderPercent", label: "Paid before we order", unit: "%" },
    { key: "orderLateDays", label: "Late order, free to cancel after", unit: "days" },
    { key: "priceDays", label: "A price you send is good for", unit: "days" },
  ] },
  { name: "Changes and missed visits", rows: [
    { key: "freeMoves", label: "Changes of time in the app", unit: "per booking" },
    { key: "waitDays", label: "Time to pick a new day", unit: "days" },
    { key: "smallWorkMinutes", label: "Always free to take off, work up to", unit: "minutes" },
    { key: "creditsForgiven", label: "Late Club visits forgiven", unit: "per plan" },
  ] },
];
const scale = (k: Key): number => (k === "bigLateMaxPaise" ? 100 : 1);

export function BookingRulesPanel({ config, open, onClose, save }: { config: StudioConfig; open: boolean; onClose: () => void; save: (rules: BookingRuleSet) => Promise<unknown> }) {
  const now = rulesInForce(config);
  const [typed, setTyped] = useState<Partial<Record<Key, string>>>({});
  const { busy, said, run } = useSaving();
  const value = (k: Key): string => typed[k] ?? String(now[k] / scale(k));
  const wrong = (k: Key): string | null => {
    const [low, high] = BOOKING_RULE_LIMITS[k], raw = value(k).trim(), n = Number(raw) * scale(k);
    return /^\d+$/.test(raw) && n >= low && n <= high ? null : `From ${low / scale(k)} to ${high / scale(k)}`;
  };
  const keys = GROUPS.flatMap((g) => g.rows.map((r) => r.key));
  const changed = keys.filter((k) => value(k).trim() !== String(now[k] / scale(k)));
  const next = (): BookingRuleSet => ({ ...now, ...Object.fromEntries(changed.map((k) => [k, Number(value(k)) * scale(k)])) });
  return (
    <SidePanel open={open} title="Booking rules" sub="New bookings follow these" onClose={onClose}
      foot={<button type="button" className="of-go" disabled={busy || !changed.length || keys.some((k) => wrong(k))} onClick={() => void run(() => save(next()), "Saved. Bookings already made keep their old rules. The website Terms still show the old numbers.").then((ok) => { if (ok) setTyped({}); })}>{busy ? "Saving" : "Save rules"}</button>}>
      {GROUPS.map((g) => (
        <Sec key={g.name} title={g.name}>
          <div className="of-card of-rows">{g.rows.map((r) => (
            <div key={r.key} className="of-row of-rule">
              <label>
                <span><b>{r.label}</b><small className={wrong(r.key) ? "of-error" : undefined}>{wrong(r.key) ?? r.unit}</small></span>
                <input className="of-field" inputMode="numeric" aria-label={`${g.name}: ${r.label}`} disabled={busy} value={value(r.key)} onChange={(e) => setTyped((t) => ({ ...t, [r.key]: e.target.value }))} />
              </label>
            </div>
          ))}</div>
        </Sec>
      ))}
      <Said said={said} />
    </SidePanel>
  );
}
