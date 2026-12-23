"use client";

// Team: who can sign in and what they see. Studio staff get the floor app;
// Office staff get everything. Access is by Google account on this roster.
import { useState, type ReactNode } from "react";
import type { Employee, StaffAccessRequest, StaffTeam } from "@autodeck/core";
import { PageHead } from "./Office";

type Role = "studio";

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
}

export function TeamView(p: {
  staff: Employee[];
  loading: boolean;
  error: string | null;
  message: string | null;
  busy: boolean;
  onAdd: (input: { name: string; email: string; phone?: string; role: Role }) => void;
  onRole: (emp: Employee, role: Role) => void;
  /** Studio staff only: which part of the floor they see first in the studio app. */
  onTeam?: (emp: Employee, team: StaffTeam) => void;
  onRemove: (emp: Employee) => void;
  requests?: StaffAccessRequest[];
  onDecide?: (req: StaffAccessRequest, decision: "approve" | "reject", role: Role) => void;
  /** Today's shifts, shown above the team list. */
  today?: ReactNode;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const role: Role = "studio";
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const current = p.staff.filter((s) => !s.terminatedAt);
  const past = p.staff.filter((s) => s.terminatedAt);
  const pendingReqs = (p.requests ?? []).filter((r) => r.status === "pending");
  const reqRole: Role = "studio";
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  return (
    <div className="ax-page">
      <PageHead eyebrow="People" title="Staff and shifts" />
      {p.today}
      {p.error && <p className="ax-status-msg ax-status-msg--warn" role="alert">{p.error}</p>}
      {p.message && <p className="ax-status-msg">{p.message}</p>}

      <div className="ax-detail">
        <div className="ax-detail-main">
          {pendingReqs.length > 0 && (
            <section className="ax-panel">
              <span className="ax-label">Waiting for your approval</span>
              <ul className="ax-people">
                {pendingReqs.map((r) => (
                  <li key={r.uid} className="ax-person">
                    <span className="ax-avatar" aria-hidden="true">{initials(r.name)}</span>
                    <span className="ax-person-main">
                      <span className="ax-person-name">{r.name}</span>
                      <span className="ax-sub">{r.email}{r.phone ? ` · ${r.phone}` : ""}</span>
                    </span>
                    <span className="ax-row-actions">
                      <button type="button" className="ax-button ax-button--primary" disabled={p.busy} onClick={() => p.onDecide?.(r, "approve", reqRole)}>Approve</button>
                      <button type="button" className="ax-button" disabled={p.busy} onClick={() => p.onDecide?.(r, "reject", reqRole)}>Decline</button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="ax-panel">
            <span className="ax-label">People with access</span>
            {p.loading ? (
              [0, 1, 2].map((i) => <div key={i} className="ax-skel ax-skel--row" />)
            ) : current.length === 0 ? (
              <p className="ax-note">No one on the team yet. Add the first person on the right.</p>
            ) : (
              <ul className="ax-people">
                {current.map((emp) => (
                  <li key={emp.id} className="ax-person ax-person--staff">
                    
                    <span className={`ax-avatar ax-avatar--${emp.role}`} aria-hidden="true">{initials(emp.name)}</span>
                    <span className="ax-person-main">
                      <span className="ax-person-name">{emp.name}</span>
                      <span className="ax-sub">{emp.email ?? emp.phone}{emp.authUid ? "" : " · hasn't signed in yet"}</span>
                    </span>
                    <span className="ax-person-controls">
                    {p.onTeam ? (
                      <select value={emp.team ?? "both"} onChange={(e) => p.onTeam?.(emp, e.target.value as StaffTeam)} aria-label={`Team for ${emp.name}`} title="What they see first in the studio app" disabled={p.busy}>
                        <option value="studio">Studio team</option>
                        <option value="garage">Garage team</option>
                        <option value="both">Both teams</option>
                      </select>
                    ) : null}
                    {confirmId === emp.id ? (
                      <span className="ax-row-actions">
                        <button type="button" className="ax-button ax-button--danger" disabled={p.busy} onClick={() => { p.onRemove(emp); setConfirmId(null); }}>Remove access</button>
                        <button type="button" className="ax-button" onClick={() => setConfirmId(null)}>Keep</button>
                      </span>
                    ) : (
                      <button type="button" className="ax-button" onClick={() => setConfirmId(emp.id)}>Remove</button>
                    )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {past.length > 0 && (
            <section className="ax-panel">
              <span className="ax-label">Former team</span>
              <ul className="ax-people">
                {past.map((emp) => (
                  <li key={emp.id} className="ax-person is-past">
                    <span className="ax-avatar" aria-hidden="true">{initials(emp.name)}</span>
                    <span className="ax-person-main">
                      <span className="ax-person-name">{emp.name}</span>
                      <span className="ax-sub">{emp.email ?? emp.phone} · access removed</span>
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
              // Contact number is optional: the Google account alone grants sign-in
              // (basket item 1: name/email/contact; the Google account alone grants sign-in.)
              p.onAdd({ name: name.trim(), email: email.trim().toLowerCase(), ...(phone.trim() === "" ? {} : { phone: phone.trim() }), role });
              setName("");
              setEmail("");
              setPhone("");
            }}
          >
            <span className="ax-label">Add someone</span>
            <label className="ax-form-row">
              <span>Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Vikram Solanki" autoComplete="off" />
            </label>
            <label className="ax-form-row">
              <span>Google account</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" autoComplete="off" />
            </label>
            <label className="ax-form-row">
              <span>Contact number (optional)</span>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" autoComplete="off" />
            </label>
            <button type="submit" className="ax-button ax-button--primary" style={{ width: "100%" }} disabled={p.busy || !name.trim() || !emailOk}>
              Add to team
            </button>
            <div className="ax-note" style={{display:"grid",gap:6}}><span>Sign-in: exact Google email.</span><span>Invite: nothing sent automatically.</span><span>Next: tell them access is ready.</span></div>
          </form>
        </aside>
      </div>
    </div>
  );
}
