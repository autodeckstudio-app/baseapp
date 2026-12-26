"use client";

// The Club in the side panel: a plan, a member, a payment to confirm, and selling a plan at the desk.
// Members who already bought keep the terms they paid for.
import { useEffect, useRef, useState } from "react";
import { isNewFriend, normaliseReferralCode, planPriceToday, type Membership, type MembershipPlan, type MembershipRefreshUsage, type MembershipTier, type ServiceJob } from "@autodeck/core";
import type { PendingMembershipRow } from "../lib/membership-service";
import type { StorePayInput } from "../lib/store-service";
import { formatDate, formatPaise } from "../lib/format";
import { Named, Note, Reach, Row, Rows, Sec, Tick } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { PayFields, payInput } from "./store-parts";
import { Said, useSaving } from "./use-saving";

export const TIER_NAME: Record<MembershipTier, string> = { starter: "Starter", silver: "Silver", gold: "Gold", platinum: "Platinum" };
const INVITE = { given: "The friend got a wash", not_new: "No wash given: the phone or car was already known", limit: "No wash given: the friend reached the yearly limit", waiting: "The friend gets a wash after the first one here" };
export const TIERS = Object.keys(TIER_NAME) as MembershipTier[];

export interface PlanDraft {
  planId: string | null; tier: MembershipTier; name: string; priceInRupees: string; includedWashes: string;
  discountPercent: string; freePickups: string; prioritySlot: boolean; includedInteriorRefreshes: string;
}
const EMPTY: PlanDraft = { planId: null, tier: "silver", name: "", priceInRupees: "", includedWashes: "", discountPercent: "0", freePickups: "0", prioritySlot: false, includedInteriorRefreshes: "0" };
const draftOf = (p: MembershipPlan): PlanDraft => ({ planId: p.id, tier: p.tier, name: p.name, priceInRupees: String(p.priceInPaise / 100), includedWashes: String(p.includedWashes), discountPercent: String(p.discountPercent), freePickups: String(p.freePickups ?? 0), prioritySlot: !!p.prioritySlot, includedInteriorRefreshes: String(p.includedInteriorRefreshes ?? 0) });

/** A problem to show, or null when the draft can be saved. */
export function planProblem(d: PlanDraft): string | null {
  if (!d.name.trim()) return "Give the plan a name.";
  const price = Number(d.priceInRupees);
  if (!Number.isFinite(price) || price <= 0) return "Price must be more than ₹0.";
  const washes = Number(d.includedWashes);
  if (d.includedWashes.trim() === "" || !Number.isInteger(washes) || washes < 0) return "Washes must be a whole number.";
  const disc = Number(d.discountPercent);
  if (!Number.isFinite(disc) || disc < 0 || disc > 100) return "Discount must be between 0 and 100%.";
  const pickups = Number(d.freePickups);
  if (!Number.isInteger(pickups) || pickups < 0 || pickups > 31) return "Free pickups must be a whole number from 0 to 31.";
  const refreshes = Number(d.includedInteriorRefreshes);
  if (!Number.isInteger(refreshes) || refreshes < 0 || refreshes > 31) return "Inside cleans must be a whole number from 0 to 31.";
  return null;
}

export function PlanPanel(p: { plan: MembershipPlan | null; members: number; open: boolean; onClose: () => void; save: (d: PlanDraft) => Promise<unknown>; sell: (plan: MembershipPlan, on: boolean) => Promise<unknown> }) {
  const [d, setD] = useState<PlanDraft>(() => (p.plan ? draftOf(p.plan) : EMPTY));
  const [sure, setSure] = useState(false);
  const { busy, said, run } = useSaving();
  const plan = p.plan, problem = planProblem(d);
  const set = (patch: Partial<PlanDraft>) => setD((x) => ({ ...x, ...patch }));
  const number = (key: "priceInRupees" | "includedWashes" | "discountPercent" | "freePickups" | "includedInteriorRefreshes", name: string) => <Named name={name}><input className="of-field" inputMode="decimal" disabled={busy} value={d[key]} onChange={(e) => set({ [key]: e.target.value })} /></Named>;
  return (
    <SidePanel open={p.open} title={d.name || "New plan"} sub={plan ? `${TIER_NAME[plan.tier]}, ${p.members} ${p.members === 1 ? "member" : "members"}` : "For the Club"} onClose={p.onClose}
      foot={<button type="submit" form="club-plan" className="of-go" disabled={busy || !!problem}>{busy ? "Saving" : plan ? "Save changes" : "Put it on sale"}</button>}>
      <form id="club-plan" className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); if (!problem && !busy) void run(() => p.save(d), "Saved.").then((ok) => { if (ok && !plan) p.onClose(); }); }}>
        {plan ? null : <Sec title="Level"><div className="of-seg of-seg--wide" role="group" aria-label="Level">{TIERS.map((t) => <button key={t} type="button" disabled={busy} aria-pressed={d.tier === t} onClick={() => set({ tier: t })}>{TIER_NAME[t]}</button>)}</div></Sec>}
        <Named name="Name customers see"><input className="of-field" disabled={busy} value={d.name} onChange={(e) => set({ name: e.target.value })} /></Named>
        <div className="of-pair">{number("priceInRupees", "A month, ₹")}{number("includedWashes", "Washes a month")}</div>
        <div className="of-pair">{number("discountPercent", "Off other work, %")}{number("freePickups", "Free pickups")}</div>
        {number("includedInteriorRefreshes", "Inside cleans a month")}
        <Tick on={d.prioritySlot} label="First pick of times" disabled={busy} onChange={(v) => set({ prioritySlot: v })} />
        {problem && d.name ? <p className="of-soft" role="status">{problem}</p> : null}
        <p className="of-soft">Members keep what they paid for.</p>
        <Said said={said} />
      </form>
      {plan ? <Rows>{sure
        ? <Row onPress={() => { if (!busy) void run(() => p.sell(plan, !plan.active), plan.active ? "Not sold any more. Members are not affected." : "On sale again.").then((ok) => { if (ok) setSure(false); }); }} title={plan.active ? "Stop selling it?" : "Sell it again?"} end={plan.active ? "Yes, stop" : "Yes, sell"} tone={plan.active ? "late" : "act"} />
        : <Row onPress={() => setSure(true)} title={plan.active ? "On sale" : "Not on sale"} end={plan.active ? "Stop" : "Sell again"} />}</Rows> : null}
    </SidePanel>
  );
}

/** Money a customer says they paid for a plan. Confirming starts it and tells them. */
export function ClubPaymentPanel(p: { row: PendingMembershipRow | null; open: boolean; onClose: () => void; confirm: (row: PendingMembershipRow, pay: StorePayInput) => Promise<unknown> }) {
  const was = p.row?.payment?.method;
  const [pay, setPay] = useState<StorePayInput>({ method: was === "upi_manual" || was === "bank_transfer" ? was : "cash" });
  const { busy, said, run } = useSaving();
  const row = p.row;
  if (!row) return null;
  return (
    <SidePanel open={p.open} title={row.customerName} sub={`${row.planName}, asked ${formatDate(row.membership.createdAt)}`} onClose={p.onClose}
      foot={<button type="button" className="of-go" disabled={busy} onClick={() => void run(() => p.confirm(row, payInput(pay)), "The plan has started.").then((ok) => { if (ok) p.onClose(); })}>{busy ? "Saving" : row.payment ? `Got ${formatPaise(row.payment.amount)}` : "Money received"}</button>}>
      <Reach phone={row.customerPhone} name={row.customerName} />
      {row.payment ? null : <Note title="No payment on record">Check the money came before you confirm.</Note>}
      <Sec title="How did they pay?"><PayFields value={pay} disabled={busy} onChange={setPay} /></Sec>
      <p className="of-soft">The plan starts at once and they are told.</p>
      <Said said={said} />
    </SidePanel>
  );
}

export function MemberPanel(p: { member: Membership | null; name: string; plan: string; open: boolean; onClose: () => void; usage: (membershipId: string) => Promise<MembershipRefreshUsage[]>; restore: (membershipId: string, usageId: string, reason: string) => Promise<unknown> }) {
  const m = p.member;
  return (
    <SidePanel open={p.open && !!m} title={p.name} sub={m ? `${p.plan}, ${memberEnds(m).toLowerCase()}` : ""} onClose={p.onClose}>
      {m ? (
        <>
          <Rows>
            <Row title="Washes" end={`${m.washesUsed} of ${m.washesTotal} used`} tone="plain" />
            {m.refreshesTotal ? <Row title="Inside cleans" end={`${m.refreshesUsed ?? 0} of ${m.refreshesTotal} used`} tone="plain" /> : null}
            {m.invitedBy ? <Row href={`/customers/${m.invitedBy.customerId}`} title="Sent by a friend" sub={INVITE[m.invitedBy.result ?? "waiting"]} end="Open" /> : null}
            <Row href={`/customers/${m.customerId}`} title="Everything about them" end="Open" />
          </Rows>
          {m.refreshesTotal ? <RefreshRecords key={m.id} membershipId={m.id} usage={p.usage} restore={p.restore} /> : null}
        </>
      ) : null}
    </SidePanel>
  );
}
export const memberEnds = (m: Membership) => (m.status === "active" ? (m.endDate ? `Ends ${formatDate(m.endDate)}` : "Not started") : m.status.charAt(0).toUpperCase() + m.status.slice(1));

/** Inside cleans used, and giving one back with a reason. Mount with a key per membership: a late answer for another one is dropped. */
export function RefreshRecords({ membershipId, usage, restore }: { membershipId: string; usage: (id: string) => Promise<MembershipRefreshUsage[]>; restore: (id: string, usageId: string, reason: string) => Promise<unknown> }) {
  const [rows, setRows] = useState<MembershipRefreshUsage[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const [giving, setGiving] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const { busy, said, run } = useSaving();
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => {
    let on = true;
    setFailed(false);
    usage(membershipId).then((r) => { if (on) setRows(r); }).catch(() => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [membershipId, usage, again]);
  const give = (row: MembershipRefreshUsage) => {
    if (busy || !live.current || row.restoredAt || !reason.trim()) return;
    void run(async () => {
      await restore(membershipId, row.id, reason.trim());
      if (live.current) { setRows((r) => r?.map((x) => (x.id === row.id ? { ...x, restoredAt: new Date().toISOString() } : x)) ?? null); setGiving(null); setReason(""); }
    }, "Given back.");
  };
  if (failed) return <Note title="Could not load the inside cleans"><button type="button" className="of-link" onClick={() => setAgain((n) => n + 1)}>Try again</button></Note>;
  if (!rows) return <p className="of-soft" role="status">Loading</p>;
  return (
    <Sec title="Inside cleans used">
      {rows.length ? <Rows>{rows.map((r) => r.restoredAt ? <Row key={r.id} title={formatDate(r.usedAt)} end={`Given back ${formatDate(r.restoredAt)}`} tone="plain" /> : <Row key={r.id} onPress={() => { setGiving(r.id); setReason(""); }} title={formatDate(r.usedAt)} end="Give back" />)}</Rows> : <Note title="None used yet" />}
      {rows.filter((r) => r.id === giving).map((r) => (
        <form key={r.id} className="of-write of-under" onSubmit={(e) => { e.preventDefault(); give(r); }}>
          <input className="of-field" aria-label="Why give it back" placeholder="Why give it back?" maxLength={300} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} />
          <button type="submit" className="of-go" disabled={busy || !reason.trim()}>{busy ? "Saving" : "Give it back"}</button>
        </form>
      ))}
      <Said said={said} />
    </Sec>
  );
}

export interface ClubBuyer { id: string; name: string; visits?: ServiceJob[] }
export interface PlanSale { customerId: string; planId: string; pay: StorePayInput; countWash: { jobId: string; toPayPaise: number } | null; friendCode: string | null }
/** Sell a plan at the desk. It starts once the payment is saved. A new customer is added first, and kept if the sale has to be tried again. */
export function SellPlanPanel(p: { open: boolean; plans: MembershipPlan[]; onClose: () => void; find: (phone: string) => Promise<ClubBuyer | null>; addCustomer: (c: { name: string; email: string; phone: string }) => Promise<ClubBuyer>; sell: (s: PlanSale) => Promise<unknown> }) {
  const [phone, setPhone] = useState("");
  const [buyer, setBuyer] = useState<ClubBuyer | null>(null);
  const [fresh, setFresh] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [planId, setPlanId] = useState("");
  const [pay, setPay] = useState<StorePayInput>({ method: "cash" });
  const { busy, said, run } = useSaving();
  const looked = useRef("");
  const plans = p.plans.filter((x) => x.active), plan = plans.find((x) => x.id === planId);
  const typed = (value: string) => {
    setPhone(value); setBuyer(null); setFresh(false); looked.current = value;
    if (value.replace(/\D/g, "").length >= 10) p.find(value).then((c) => { if (looked.current === value) { setBuyer(c); setFresh(!c); } }).catch(() => { if (looked.current === value) void run(() => Promise.reject(new Error("Could not look up that number. Check the internet.")), ""); });
  };
  const visits = buyer?.visits ?? [], today = plan ? planPriceToday(visits, plan) : null;
  const [friend, setFriend] = useState("");
  const isNew = (!!buyer || fresh) && isNewFriend(visits), friendCode = isNew ? normaliseReferralCode(friend) : null;
  const ready = !!plan && !(isNew && friend.trim() && !friendCode) && (buyer || (fresh && name.trim() && /\S+@\S+\.\S+/.test(email)));
  const sell = () => {
    if (!plan || !ready || busy) return;
    void run(async () => {
      const who = buyer ?? await p.addCustomer({ name: name.trim(), email: email.trim(), phone });
      setBuyer(who);
      await p.sell({ customerId: who.id, planId: plan.id, pay: payInput(pay), countWash: today?.countWash ?? null, friendCode });
    }, `${plan.name} has started.`).then((ok) => { if (ok) { looked.current = ""; setPhone(""); setBuyer(null); setFresh(false); setName(""); setEmail(""); setFriend(""); setPay({ method: "cash" }); } });
  };
  return (
    <SidePanel open={p.open} title="Sell a plan" sub="At the desk" onClose={p.onClose} foot={<button type="button" className="of-go" disabled={busy || !ready} onClick={sell}>{busy ? "Saving" : plan ? `Take ${formatPaise(today?.payPaise ?? plan.priceInPaise)}` : "Choose a plan"}</button>}>
      <Sec title="Who">
        <div className="of-answer">
          <input className="of-field" inputMode="tel" aria-label="Customer mobile number" placeholder="Mobile number" maxLength={16} disabled={busy} value={phone} onChange={(e) => typed(e.target.value)} />
          {buyer ? <Rows><Row title={buyer.name} end="Found" tone="ok" /></Rows> : fresh ? (
            <><p className="of-soft">New here. Add them:</p>
              <input className="of-field" aria-label="Name" placeholder="Name" maxLength={80} disabled={busy} value={name} onChange={(e) => setName(e.target.value)} />
              <input className="of-field" type="email" aria-label="Email" placeholder="Email" maxLength={120} disabled={busy} value={email} onChange={(e) => setEmail(e.target.value)} /></>
          ) : null}
        </div>
      </Sec>
      <Sec title="Which plan">{plans.length ? <div className="of-picks of-picks--wrap" role="group" aria-label="Which plan">{plans.map((x) => <button key={x.id} type="button" className="of-chip" disabled={busy} aria-pressed={planId === x.id} onClick={() => setPlanId(x.id)}>{x.name}</button>)}</div> : <Note title="No plan on sale">Add one first.</Note>}</Sec>
      {plan && today?.countWash ? <Note title="Today's wash counts">{`It is the first of ${plan.includedWashes}. They pay ${formatPaise(today.payPaise)} more.`}</Note> : null}
      {isNew ? <Named name="A friend's code (optional)"><input className="of-field" maxLength={12} disabled={busy} value={friend} onChange={(e) => setFriend(e.target.value)} /></Named> : null}
      <Sec title="How do they pay?"><PayFields value={pay} disabled={busy} onChange={setPay} /></Sec>
      <Said said={said} />
    </SidePanel>
  );
}
