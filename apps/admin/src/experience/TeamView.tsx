"use client";

// Team: who can sign in to the studio app. Staff sign in with their mobile
// number and a 4-digit PIN that the owner sets here. Admin is the owner only.
import { useState, type ReactNode } from "react";
import type { Employee, StaffTeam } from "@autodeck/core";
import { PageHead } from "./Office";
import { mobileKey, pinOk, showMobile } from "../lib/staff-pin-input";

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
}

export function TeamView(p: {
  staff: Employee[];
  loading: boolean;
  error: string | null;
  message: string | null;
  busy: boolean;
  onAdd: (input: { name: string; phone: string; team: StaffTeam; pin: string }) => void;
  onPin: (emp: Employee, phone: string, pin: string) => void;
  /** Which part of the floor they see first in the studio app. */
  onTeam?: (emp: Employee, team: StaffTeam) => void;
  onRemove: (emp: Employee) => void;
  /** Today's shifts, shown above the team list. */
  today?: ReactNode;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [team, setTeam] = useState<StaffTeam>("both");
  const [pin, setPin] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [pinFor, setPinFor] = useState<string | null>(null);
  const [rowPhone, setRowPhone] = useState("");
  const [rowPin, setRowPin] = useState("");
  const current = p.staff.filter((s) => !s.terminatedAt);
  const past = p.staff.filter((s) => s.terminatedAt);
  const addOk = name.trim().length >= 2 && mobileKey(phone) !== null && pinOk(pin);

  const openPin = (emp: Employee) => {
    setPinFor(emp.id);
    setRowPhone(emp.phoneKey ?? mobileKey(emp.phone) ?? "");
    setRowPin("");
    setConfirmId(null);
  };

  return (
    <div className="ax-page">
      <PageHead eyebrow="People" title="Staff and shifts" />
      {p.today}
      {p.error && <p className="ax-status-msg ax-status-msg--warn" role="alert">{p.error}</p>}
      {p.message && <p className="ax-status-msg">{p.message}</p>}

      <div className="ax-detail">
        <div className="ax-detail-main">
          <section className="ax-panel">
            <span className="ax-label">Staff</span>
            {p.loading ? (
              [0, 1, 2].map((i) => <div key={i} className="ax-skel ax-skel--row" />)
            ) : current.length === 0 ? (
              <p className="ax-note">No staff yet. Add the first person on the right.</p>
            ) : (
              <ul className="ax-people">
                {current.map((emp) => (
                  <li key={emp.id} className="ax-person ax-person--staff">
                    <span className={`ax-avatar ax-avatar--${emp.role}`} aria-hidden="true">{initials(emp.name)}</span>
                    <span className="ax-person-main">
                      <span className="ax-person-name">{emp.name}</span>
                      <span className="ax-sub">
                        {showMobile(emp.phoneKey ?? emp.phone) || "No mobile"} · {emp.pinSet ? "PIN set" : "No PIN yet: they cannot sign in"}
                      </span>
                    </span>
                    {pinFor === emp.id ? (
                      <form
                        className="ax-row-actions"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const key = mobileKey(rowPhone);
                          if (!key || !pinOk(rowPin)) return;
                          p.onPin(emp, key, rowPin);
                          setPinFor(null);
                        }}
                      >
                        <input type="tel" inputMode="numeric" value={rowPhone} onChange={(e) => setRowPhone(e.target.value)} aria-label={`Mobile number for ${emp.name}`} placeholder="Mobile" style={{ width: 130 }} />
                        <input type="password" inputMode="numeric" maxLength={4} value={rowPin} onChange={(e) => setRowPin(e.target.value.replace(/\D/g, ""))} aria-label={`New PIN for ${emp.name}`} placeholder="PIN" autoComplete="new-password" style={{ width: 70 }} />
                        <button type="submit" className="ax-button ax-button--primary" disabled={p.busy || !mobileKey(rowPhone) || !pinOk(rowPin)}>Save PIN</button>
                        <button type="button" className="ax-button" onClick={() => setPinFor(null)}>Cancel</button>
                      </form>
                    ) : (
                      <span className="ax-person-controls">
                        {p.onTeam ? (
                          <select value={emp.team ?? "both"} onChange={(e) => p.onTeam?.(emp, e.target.value as StaffTeam)} aria-label={`Team for ${emp.name}`} title="What they see first in the studio app" disabled={p.busy}>
                            <option value="studio">Studio team</option>
                            <option value="garage">Garage team</option>
                            <option value="both">Both teams</option>
                          </select>
                        ) : null}
                        <button type="button" className="ax-button" disabled={p.busy} onClick={() => openPin(emp)}>{emp.pinSet ? "Reset PIN" : "Set PIN"}</button>
                        {confirmId === emp.id ? (
                          <span className="ax-row-actions">
                            <button type="button" className="ax-button ax-button--danger" disabled={p.busy} onClick={() => { p.onRemove(emp); setConfirmId(null); }}>Remove access</button>
                            <button type="button" className="ax-button" onClick={() => setConfirmId(null)}>Keep</button>
                          </span>
                        ) : (
                          <button type="button" className="ax-button" onClick={() => setConfirmId(emp.id)}>Remove</button>
                        )}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
          {past.length > 0 && (
            <section className="ax-panel">
              <span className="ax-label">Former staff</span>
              <ul className="ax-people">
                {past.map((emp) => (
                  <li key={emp.id} className="ax-person is-past">
                    <span className="ax-avatar" aria-hidden="true">{initials(emp.name)}</span>
                    <span className="ax-person-main">
                      <span className="ax-person-name">{emp.name}</span>
                      <span className="ax-sub">{showMobile(emp.phoneKey ?? emp.phone) || "No mobile"} · access removed</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="ax-detail-side">
          <form
            className="ax-panel"
            onSubmit={(e) => {
              e.preventDefault();
              const key = mobileKey(phone);
              if (!addOk || !key) return;
              p.onAdd({ name: name.trim(), phone: key, team, pin });
              setName("");
              setPhone("");
              setTeam("both");
              setPin("");
            }}
          >
            <span className="ax-label">Add staff</span>
            <label className="ax-form-row">
              <span>Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Vikram Solanki" autoComplete="off" />
            </label>
            <label className="ax-form-row">
              <span>Mobile number</span>
              <input type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" autoComplete="off" />
            </label>
            <label className="ax-form-row">
              <span>Team</span>
              <select value={team} onChange={(e) => setTeam(e.target.value as StaffTeam)}>
                <option value="studio">Studio team</option>
                <option value="garage">Garage team</option>
                <option value="both">Both teams</option>
              </select>
            </label>
            <label className="ax-form-row">
              <span>4-digit PIN</span>
              <input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" autoComplete="new-password" />
            </label>
            <button type="submit" className="ax-button ax-button--primary" style={{ width: "100%" }} disabled={p.busy || !addOk}>
              Add staff
            </button>
            <div className="ax-note" style={{ display: "grid", gap: 6, marginTop: 12 }}>
              <span>They sign in on the studio app with this mobile number and PIN.</span>
              <span>Tell them the PIN in person. Nothing is sent.</span>
              <span>5 wrong PINs lock it for 15 minutes. Reset PIN unlocks it.</span>
            </div>
          </form>
        </aside>
      </div>
    </div>
  );
}
