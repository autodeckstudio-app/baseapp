"use client";

// The two fields that adding someone and changing someone share.
import type { StaffTeam } from "@autodeck/core";

const TEAMS: readonly (readonly [StaffTeam, string])[] = [["studio", "Studio"], ["garage", "Garage"], ["both", "Both"]];
export const PinField = ({ value, label, disabled, onChange }: { value: string; label: string; disabled: boolean; onChange: (v: string) => void }) => <input className="of-field" type="password" inputMode="numeric" maxLength={4} autoComplete="new-password" aria-label={label} placeholder="4 numbers" disabled={disabled} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))} />;
export const TeamPick = ({ value, disabled, onPick }: { value: StaffTeam; disabled: boolean; onPick: (t: StaffTeam) => void }) => <div className="of-seg of-seg--wide" role="group" aria-label="Team">{TEAMS.map(([v, l]) => <button key={v} type="button" disabled={disabled} aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</div>;
