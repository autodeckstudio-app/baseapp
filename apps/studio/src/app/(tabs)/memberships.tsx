// Club at the counter: take the payment for a plan asked for in the app, or sell one to a customer who is here.
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { isNewFriend, normaliseReferralCode, planPriceToday, type Customer, type Membership, type MembershipPlan, type Payment, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { Button, TextInput } from "@autodeck/ui";
import { db, functions } from "../../lib/firebase";
import { useAuth } from "../../hooks/useAuth";
import { DeskPage, NotReady } from "../../components/DeskPage";
import { ListRow, Note, Panel, Quiet, Section } from "../../components/floor-kit";
import { Choice, THIRD } from "../../components/NewCarFields";
import { MembershipPaymentFields } from "../../components/MembershipPaymentFields";
import { canCollectPayment, receiptMatches, type ReceiptBinding } from "../../lib/record-payment-rules";

type PaidMethod = "cash" | "upi_manual" | "bank_transfer";
const PAID_METHODS: { value: PaidMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "upi_manual", label: "UPI" },
  { value: "bank_transfer", label: "Bank" },
];

type PendingRow = {
  membership: Membership;
  payment: Payment | null;
  customerName: string;
  customerPhone: string;
  planName: string;
};

function normalizePhone(input: string): string {
  const digits = input.replace(/[^0-9]/g, "");
  return `+91${digits.slice(-10)}`;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })} ${d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase()}`;
}

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;

export default function MembershipsScreen() {
  const auth = useAuth();
  // Opened from a customer's page: that customer is already found, nobody types the number again.
  const { phone: from } = useLocalSearchParams<{ phone?: string }>();
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const [pending, setPending] = useState<PendingRow[] | null>(null);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [methodById, setMethodById] = useState<Record<string, PaidMethod>>({});
  const [refById, setRefById] = useState<Record<string, string>>({});
  // Walk-in sale state
  const [phone, setPhone] = useState("");
  const [searched, setSearched] = useState(false);
  const [found, setFound] = useState<Customer | null>(null);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [planId, setPlanId] = useState("");
  const [saleMethod, setSaleMethod] = useState<PaidMethod>("cash");
  const [saleReceipt, setSaleReceipt] = useState<ReceiptBinding | null>(null);
  const [saleRef, setSaleRef] = useState("");
  // Their visits: a wash paid today counts towards the plan, and only someone new can use a friend's code.
  const [visits, setVisits] = useState<ServiceJob[]>([]);
  const [friend, setFriend] = useState("");

  const load = useCallback(async () => {
    if (!tenantId) return;
    setError(null);
    const [memSnap, planSnap] = await Promise.all([
      getDocs(query(collection(db, COLLECTIONS.memberships()), where("tenantId", "==", tenantId), where("status", "==", "pending"))),
      getDocs(query(collection(db, COLLECTIONS.membershipPlans()), where("tenantId", "==", tenantId))),
    ]);
    const planList = planSnap.docs.map((d) => d.data() as MembershipPlan).filter((p) => p.tenantId === tenantId);
    setPlans(planList);
    const rows: PendingRow[] = [];
    for (const d of memSnap.docs) {
      const membership = d.data() as Membership;
      const [paySnap, custSnap] = await Promise.all([
        getDocs(query(collection(db, COLLECTIONS.payments()), where("tenantId", "==", tenantId), where("membershipId", "==", membership.id))),
        getDoc(doc(db, COLLECTIONS.customers(), membership.customerId)),
      ]);
      const payments = paySnap.docs.map((p) => p.data() as Payment);
      const payment = payments.find((p) => p.status === "pending" || p.status === "processing") ?? payments[0] ?? null;
      const customer = custSnap.exists() ? (custSnap.data() as Customer) : null;
      const plan = planList.find((p) => p.id === membership.planId);
      rows.push({
        membership,
        payment,
        customerName: customer?.name ?? "Unknown customer",
        customerPhone: customer?.phone ?? "",
        planName: plan?.name ?? membership.tier,
      });
    }
    rows.sort((a, b) => b.membership.createdAt.localeCompare(a.membership.createdAt));
    setPending(rows);
  }, [tenantId]);

  useEffect(() => { void load().catch((e) => { setError(e instanceof Error ? e.message : "Try again."); }); }, [load]);

  async function approve(row: PendingRow) {
    const approveMethod = methodById[row.membership.id] ?? ((row.payment?.method as PaidMethod) || "cash");
    if (approveMethod !== "cash" && (refById[row.membership.id] ?? "").trim().length < 6) { setMessage("Enter the payment reference so the office can match it."); return; }
    setBusy(true);
    setMessage(null);
    try {
      const fn = httpsCallable<{ membershipId: string; method: PaidMethod; manualReference?: string | undefined }, { ok: boolean }>(functions, "confirmMembershipPayment");
      await fn({
        membershipId: row.membership.id,
        method: methodById[row.membership.id] ?? ((row.payment?.method as PaidMethod) || "cash"),
        manualReference: refById[row.membership.id]?.trim() || undefined,
      });
      setMessage(`${row.planName} is on for ${row.customerName}. They have been told.`);
      await load();
    } catch {
      setMessage("The payment was not saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function lookup(number = phone) {
    if (!tenantId) return;
    setBusy(true);
    setMessage(null);
    setFound(null);
    setSearched(false);
    setSaleReceipt(null);
    setSaleRef("");
    setVisits([]);
    setFriend("");
    try {
      const snap = await getDocs(query(collection(db, COLLECTIONS.customers()), where("tenantId", "==", tenantId), where("phone", "==", normalizePhone(number))));
      const c = snap.docs.map((d) => d.data() as Customer).find((x) => !x.deletedAt) ?? null;
      if (c) setVisits((await getDocs(query(collection(db, COLLECTIONS.jobs()), where("tenantId", "==", tenantId), where("customerId", "==", c.id)))).docs.map((d) => d.data() as ServiceJob));
      setFound(c);
      setSearched(true);
      if (c && !planId) setPlanId(activePlans()[0]?.id ?? "");
    } catch {
      setMessage("Search did not work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!from || !tenantId) return;
    const digits = from.replace(/[^0-9]/g, "").slice(-10);
    setPhone(digits);
    void lookup(digits);
  }, [from, tenantId]);

  function activePlans(): MembershipPlan[] {
    return plans.filter((p) => p.active).sort((a, b) => a.priceInPaise - b.priceInPaise);
  }

  const plan = activePlans().find((p) => p.id === planId);
  const today = (p: MembershipPlan) => planPriceToday(visits, p);
  const isNew = isNewFriend(visits), friendCode = isNew ? normaliseReferralCode(friend) : null, friendWrong = isNew && friend.trim() !== "" && !friendCode;

  function saleBinding(): ReceiptBinding {
    return { customerKey: normalizePhone(phone), planId, amountPaise: plan ? today(plan).payPaise : -1 };
  }

  async function sell() {
    const bound = receiptMatches(saleReceipt, saleBinding());
    // UPI is a claim only: staff cannot verify account arrivals and never
    // handle the reference, so no receipt guard applies to a UPI claim.
    const isUpiClaim = saleMethod === "upi_manual";
    const guard = isUpiClaim ? null : canCollectPayment({ method: saleMethod, verified: bound, reference: saleRef });
    if (guard) { setMessage(!bound && saleReceipt !== null ? "Re-confirm the payment for this customer and plan." : guard); return; }
    setBusy(true);
    setMessage(null);
    try {
      let customerId = found?.id;
      if (!customerId) {
        if (!newName.trim() || !newEmail.trim()) {
          setMessage("Add their name and email first.");
          return;
        }
        const reg = httpsCallable<{ name: string; email: string; phone?: string }, { customer: Customer }>(functions, "createWalkinCustomer");
        const result = await reg({ name: newName.trim(), email: newEmail.trim(), phone: normalizePhone(phone) });
        customerId = result.data.customer.id;
      }
      if (!planId) {
        setMessage("Choose a plan.");
        return;
      }
      const fn = httpsCallable<{ customerId: string; planId: string; method: PaidMethod; manualReference?: string | undefined; countWash?: { jobId: string; toPayPaise: number }; friendCode?: string }, { membershipId: string }>(functions, "createWalkinMembership");
      const count = plan ? today(plan).countWash : null;
      await fn({ customerId, planId, method: saleMethod, ...(isUpiClaim ? {} : { manualReference: saleRef.trim() || undefined }), ...(count ? { countWash: count } : {}), ...(friendCode ? { friendCode } : {}) });
      setMessage(isUpiClaim
        ? "Sent to the office. The plan starts once they see the money in the account."
        : "Done. The plan is on.");
      setFound(null);
      setPhone("");
      setSearched(false);
      setNewName("");
      setNewEmail("");
      setSaleRef("");
      setSaleReceipt(null);
      setVisits([]);
      setFriend("");
      await load();
    } catch (e) {
      setMessage(/failed-precondition|not-found/.test(String((e as { code?: string }).code)) ? (e as Error).message : "That did not go through. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const chosen = (r: PendingRow): PaidMethod => methodById[r.membership.id] ?? ((r.payment?.method as PaidMethod) || "cash");
  return (
    <DeskPage title="Club" sub="Sell a plan or take a payment">
      {message ? <Note>{message}</Note> : null}
      {error || !pending ? <NotReady error={error} onRetry={() => void load().catch((e) => setError(e instanceof Error ? e.message : "Try again."))} /> : null}
      {pending?.length ? <Section title="Waiting to pay">{pending.map((r) => (
        <View key={r.membership.id} style={{ gap: 10 }}>
          <Panel>
            <ListRow title={r.customerName} sub={r.customerPhone || undefined} end={r.payment ? rupees(r.payment.amount) : "No payment yet"} endSub={fmtDate(r.membership.createdAt)} tone="ink" />
            <ListRow title={r.planName} sub={r.payment?.method === "upi_manual" ? "Paid by UPI. The office checks the account and confirms it." : undefined} long />
          </Panel>
          {r.payment?.method === "upi_manual" ? null : (
            <>
              <View accessibilityLabel="How they paid" style={{ flexDirection: "row", gap: 8 }}>
                {PAID_METHODS.map((m) => <Choice key={m.value} label={m.label} width={THIRD} on={chosen(r) === m.value} onPress={() => { setMethodById((prev) => ({ ...prev, [r.membership.id]: m.value })); setRefById((prev) => ({ ...prev, [r.membership.id]: "" })); }} />)}
              </View>
              <TextInput label={chosen(r) === "cash" ? "Note (optional)" : "Payment reference (required)"} value={refById[r.membership.id] ?? ""} onChangeText={(t) => setRefById((prev) => ({ ...prev, [r.membership.id]: t }))} />
              <Button label="Payment received" variant="secondary" loading={busy} disabled={busy} onPress={() => void approve(r)} />
            </>
          )}
        </View>
      ))}</Section> : null}

      {pending ? (
        <Section title="Sell a plan">
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}><View style={{ flex: 1, minWidth: 0 }}><TextInput label="Mobile" keyboardType="phone-pad" placeholder="98250 11223" value={phone} onChangeText={(t) => { setPhone(t); setSearched(false); setFound(null); setSaleReceipt(null); setSaleRef(""); }} /></View>
          {!searched ? <Button label="Find" accessibilityLabel="Find customer" size="md" fullWidth={false} style={{ alignSelf: "flex-end", marginBottom: 8 }} onPress={() => void lookup()} loading={busy} disabled={busy || phone.replace(/[^0-9]/g, "").length < 10} /> : null}</View>
          {found ? <Panel><ListRow title={found.name} sub={found.phone} end="Found" tone="ink" /></Panel> : null}
          {searched && !found ? (
            <>
              <Quiet>New here. Add their name and email.</Quiet>
              <TextInput label="Name" value={newName} onChangeText={setNewName} />
              <TextInput label="Email" autoCapitalize="none" keyboardType="email-address" value={newEmail} onChangeText={setNewEmail} />
            </>
          ) : null}
        </Section>
      ) : null}
      {pending && searched ? (
        <Section title="Which plan?">
          {activePlans().length ? <View style={{ gap: 8 }}>{activePlans().map((p) => <Choice key={p.id} label={`${p.name}, ${rupees(today(p).payPaise)}`} on={planId === p.id} onPress={() => { setPlanId(p.id); setSaleReceipt(null); setSaleRef(""); }} />)}</View> : <Quiet>No plan is on sale. Ask the office.</Quiet>}
          {plan && today(plan).countWash ? <Note>{`Today's wash counts as the first of ${plan.includedWashes}. Take ${rupees(today(plan).payPaise)} only.`}</Note> : null}
          {isNew ? <TextInput label={friendWrong ? "That does not look like a code" : "A friend's code (optional)"} autoCapitalize="characters" value={friend} onChangeText={setFriend} /> : null}
          <MembershipPaymentFields amountPaise={plan ? today(plan).payPaise : null} method={saleMethod} onMethod={(m) => { setSaleMethod(m); setSaleReceipt(null); setSaleRef(""); }} verified={receiptMatches(saleReceipt, saleBinding())} onVerified={(v) => setSaleReceipt(v ? saleBinding() : null)} reference={saleRef} onReference={setSaleRef} />
          <Button label={saleMethod === "upi_manual" ? "Send to the office" : "Start the plan"} onPress={() => void sell()} loading={busy} disabled={busy || !planId || friendWrong} />
        </Section>
      ) : null}
    </DeskPage>
  );
}
