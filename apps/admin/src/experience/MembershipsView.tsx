"use client";

// Membership plans as the customer will see them: one glass card per tier,
// with price, included washes and member discount. Edits never change
// memberships already sold; their terms are fixed at purchase.
import { useState } from "react";
import type { Membership, MembershipPlan, MembershipTier } from "@autodeck/core";
import { endingThisWeek, membersByPlan, shortDay } from "./club";
import { PageHead } from "./Office";
import { formatPaise } from "../lib/format";

const TIER_NAME: Record<MembershipTier, string> = { starter: "Starter", silver: "Silver", gold: "Gold", platinum: "Platinum" };
const TIERS = Object.keys(TIER_NAME) as MembershipTier[];

export interface PlanDraft {
  planId: string | null;
  tier: MembershipTier;
  name: string;
  priceInRupees: string;
  includedWashes: string;
  discountPercent: string;
  freePickups: string;
  prioritySlot: boolean;
  includedInteriorRefreshes: string;
}
const EMPTY: PlanDraft = { planId: null, tier: "silver", name: "", priceInRupees: "", includedWashes: "", discountPercent: "0", freePickups: "0", prioritySlot: false, includedInteriorRefreshes: "0" };

// Returns a problem to show, or null when the draft can be saved.
export function planProblem(d: PlanDraft): string | null {
  if (!d.name.trim()) return "Give the plan a name.";
  const price = Number(d.priceInRupees);
  if (!Number.isFinite(price) || price <= 0) return "Price must be more than ₹0.";
  const washes = Number(d.includedWashes);
  if (!Number.isInteger(washes) || washes < 0) return "Washes must be a whole number.";
  const disc = Number(d.discountPercent);
  if (!Number.isFinite(disc) || disc < 0 || disc > 100) return "Discount must be between 0 and 100%.";
  const pickups = Number(d.freePickups);
  if (!Number.isInteger(pickups) || pickups < 0 || pickups > 31) return "Free pickups must be a whole number from 0 to 31.";
  const refreshes = Number(d.includedInteriorRefreshes);
  if (!Number.isInteger(refreshes) || refreshes < 0 || refreshes > 31) return "Interior refreshes must be a whole number from 0 to 31.";
  return null;
}

export function MembershipsView(p: {
  plans: MembershipPlan[];
  loading: boolean;
  error: string | null;
  message: string | null;
  busy: boolean;
  onSave: (d: PlanDraft) => void;
  onToggle: (plan: MembershipPlan) => void;
  members?: Membership[] | undefined;
  names?: Record<string, string>;
  today?: string;
  weekEnd?: string;
  children?: React.ReactNode;
}) {
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const counts = membersByPlan(p.members ?? []);
  const ending = p.today && p.weekEnd ? endingThisWeek(p.members ?? [], p.today, p.weekEnd) : [];
  const planName = Object.fromEntries(p.plans.map((x) => [x.id, x.name]));
  const problem = draft ? planProblem(draft) : null;
  const sorted = [...p.plans].sort((a, b) => Number(b.active) - Number(a.active) || TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || a.priceInPaise - b.priceInPaise);

  return (
    <div className="ax-page">
      <PageHead eyebrow="People" title="Club">
        <a className="ax-button ax-button--primary ax-club-sell" href="#sell">Sell a plan</a>
      </PageHead>
      {p.error && <p className="ax-status-msg ax-status-msg--warn" role="alert">{p.error}</p>}
      {p.message && <p className="ax-status-msg">{p.message}</p>}

      <div className={draft ? "ax-detail" : undefined}>
        <div className="ax-detail-main">
          {p.loading ? (
            <div className="ax-plans">{[0, 1, 2].map((i) => <div key={i} className="ax-skel" style={{ height: 220 }} />)}</div>
          ) : sorted.length === 0 ? (
            <div className="ax-panel ax-empty">
              <p className="ax-title">No plans yet</p>
              <p>Create a Silver, Gold or Platinum plan so customers can subscribe from the app.</p>
            </div>
          ) : (
            <div className="ax-plans">
              {sorted.map((plan) => (
                <article key={plan.id} className={`ax-plan ax-plan--${plan.tier}${plan.active ? "" : " is-paused"}`}>
                  <div className="ax-plan-top">
                    <span className="ax-club-tier">{TIER_NAME[plan.tier]}</span>
                    {!plan.active && <span className="ax-chip">Not on sale</span>}
                  </div>
                  <p className="ax-club-count">{counts[plan.id] ?? 0}<span> {(counts[plan.id] ?? 0) === 1 ? "member" : "members"}</span></p>
                  <p className="ax-club-price">{formatPaise(plan.priceInPaise)} a month · {plan.name}</p>
                  <ul className="ax-plan-perks ax-club-perks">
                    <li>{plan.includedWashes} wash{plan.includedWashes === 1 ? "" : "es"} included each month</li>
                    {plan.discountPercent > 0 && <li>{plan.discountPercent}% off other services</li>}
                    {(plan.freePickups ?? 0) > 0 && <li>{plan.freePickups} free pickup{plan.freePickups === 1 ? "" : "s"} per month</li>}
                    {(plan.includedInteriorRefreshes ?? 0) > 0 && <li>{plan.includedInteriorRefreshes} interior refresh{(plan.includedInteriorRefreshes ?? 0) === 1 ? "" : "es"} per month</li>}
                    {plan.prioritySlot && <li>Priority slot</li>}
                  </ul>
                  <div className="ax-club-actions">
                    <button type="button" className="ax-club-link" onClick={() => setDraft({ planId: plan.id, tier: plan.tier, name: plan.name, priceInRupees: String(plan.priceInPaise / 100), includedWashes: String(plan.includedWashes), discountPercent: String(plan.discountPercent), freePickups: String(plan.freePickups ?? 0), prioritySlot: !!plan.prioritySlot, includedInteriorRefreshes: String(plan.includedInteriorRefreshes ?? 0) })}>Edit</button>
                    {confirmId === plan.id ? (
                      <>
                        <button type="button" className="ax-club-link" disabled={p.busy} onClick={() => { p.onToggle(plan); setConfirmId(null); }}>{plan.active ? "Yes, stop selling" : "Yes, sell again"}</button>
                        <button type="button" className="ax-club-link" onClick={() => setConfirmId(null)}>Cancel</button>
                      </>
                    ) : (
                      <button type="button" className="ax-club-link" onClick={() => setConfirmId(plan.id)}>{plan.active ? "Stop selling" : "Sell again"}</button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
          {!p.loading && (
            <p className="ax-club-new"><button type="button" className="ax-club-link" onClick={() => setDraft(EMPTY)}>Add a plan</button></p>
          )}
          {p.members && (
            <section className="ax-panel ax-club-ending">
              <h2 className="ax-close-h">Ending this week</h2>
              {ending.length === 0 ? <p className="ax-note">No plan ends in the next 7 days.</p> : (
                <div className="ax-week-scroll">
                  <table className="ax-shifts-table">
                    <thead><tr><th scope="col">Member</th><th scope="col">Plan</th><th scope="col">Washes used</th><th scope="col">Ends</th></tr></thead>
                    <tbody>
                      {ending.map((m) => (
                        <tr key={m.id}>
                          <th scope="row"><a href={`/customers/${m.customerId}`}>{p.names?.[m.customerId] ?? "Member"}</a></th>
                          <td>{planName[m.planId] ?? TIER_NAME[m.tier]}</td>
                          <td>{m.washesUsed} of {m.washesTotal}</td>
                          <td>{m.endDate && p.today ? shortDay(m.endDate, p.today) : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="ax-note">Washes do not carry over to the next month.</p>
            </section>
          )}
        </div>

        {draft && (
          <aside className="ax-detail-side">
            <form className="ax-panel" onSubmit={(e) => { e.preventDefault(); if (!problem) { p.onSave(draft); setDraft(null); } }}>
              <span className="ax-label">{draft.planId ? "Edit plan" : "New plan"}</span>
              <div className="ax-form-row">
                <span>Tier</span>
                <div className="ax-seg" role="group">
                  {TIERS.map((t) => (
                    <button key={t} type="button" aria-pressed={draft.tier === t} disabled={!!draft.planId} onClick={() => setDraft({ ...draft, tier: t })}>{TIER_NAME[t]}</button>
                  ))}
                </div>
              </div>
              <label className="ax-form-row"><span>Name customers see</span><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Gold Shine" /></label>
              <label className="ax-form-row"><span>Price per month (₹)</span><input inputMode="decimal" value={draft.priceInRupees} onChange={(e) => setDraft({ ...draft, priceInRupees: e.target.value })} placeholder="1499" /></label>
              <div className="ax-form-pair">
                <label className="ax-form-row"><span>Washes / month</span><input inputMode="numeric" value={draft.includedWashes} onChange={(e) => setDraft({ ...draft, includedWashes: e.target.value })} placeholder="4" /></label>
                <label className="ax-form-row"><span>Discount (%)</span><input inputMode="decimal" value={draft.discountPercent} onChange={(e) => setDraft({ ...draft, discountPercent: e.target.value })} placeholder="10" /></label>
              </div>
              <div className="ax-form-pair">
                <label className="ax-form-row"><span>Free pickups / month</span><input inputMode="numeric" value={draft.freePickups} onChange={(e) => setDraft({ ...draft, freePickups: e.target.value })} placeholder="0" /></label>
                <label className="ax-form-row"><span>Interior refreshes / month</span><input inputMode="numeric" value={draft.includedInteriorRefreshes} onChange={(e) => setDraft({ ...draft, includedInteriorRefreshes: e.target.value })} placeholder="0" /></label>
              </div>
              <label className="ax-form-row"><span>Priority slot</span><input type="checkbox" checked={draft.prioritySlot} onChange={(e) => setDraft({ ...draft, prioritySlot: e.target.checked })} /></label>
              {problem && draft.name && <p className="ax-note" style={{ color: "var(--ad-warning)" }}>{problem}</p>}
              <div className="ax-panel-actions">
                <button type="submit" className="ax-button ax-button--primary" disabled={p.busy || !!problem}>{draft.planId ? "Save changes" : "Create plan"}</button>
                <button type="button" className="ax-button" onClick={() => setDraft(null)}>Cancel</button>
              </div>
              <p className="ax-note">Members who already bought a plan keep the terms they paid for.</p>
            </form>
          </aside>
        )}
      </div>
      {p.children}
    </div>
  );
}
