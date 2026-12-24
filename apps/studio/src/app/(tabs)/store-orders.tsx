// Store orders at the counter. A customer shows their 4-digit code; staff find the order, pack it, hand it over and take the money.
// Completing an unpaid order takes the cash in the same step; UPI is recorded by the office, which can see the account.
// Cancelling asks once more and frees the stock.
import { useCallback, useRef, useState } from "react";
import { Linking, View } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { storeOrderHeadline, storeOrderNeedsFitting, storeOrderNextSteps, storeStepAction } from "@autodeck/core";
import { Button, TextInput, formatPaise } from "@autodeck/ui";
import { DeskPage, NotReady } from "../../components/DeskPage";
import { Choice } from "../../components/NewCarFields";
import { ListRow, Note, Panel, Quiet, Section, TextLink } from "../../components/floor-kit";
import { Sheet } from "../../components/Sheet";
import { chooseFittingVisit, counterErrorText, counterQueue, listCounterOrders, moveCounterOrder, storeNotLive, STORE_NOT_OPEN, type CounterOrder, type CounterStep, type FittingVisit } from "../../lib/store-counter";

const fitDay = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export default function StoreOrdersScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [orders, setOrders] = useState<CounterOrder[] | null>(null);
  const [visits, setVisits] = useState<FittingVisit[]>([]);
  const [search, setSearch] = useState(code ?? "");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [closed, setClosed] = useState(false);
  const [asking, setAsking] = useState<"cash" | "cancel" | null>(null);
  const lock = useRef(false);
  const scanned = useRef(code ?? "");

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await listCounterOrders();
      setOrders(r.orders); setVisits(r.visits);
      // A scanned code opens its order straight away.
      const hit = scanned.current ? counterQueue(r.orders, scanned.current) : [];
      scanned.current = "";
      if (hit.length === 1) setOpenId(hit[0]!.id);
    } catch (e) {
      if (storeNotLive(e)) { setClosed(true); setOrders([]); }
      else setError("Store orders could not load. Check your internet.");
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function run(send: () => Promise<void>, done: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true); setError(""); setMessage(""); setAsking(null);
    let failed = "";
    try { await send(); setMessage(done); } catch (err) { failed = counterErrorText(err); }
    await load();
    if (failed) setError(failed);
    lock.current = false;
    setBusy(false);
  }
  const act = (o: CounterOrder, input: { status?: CounterStep; payment?: { method: "cash" } }, done: string) => run(() => moveCounterOrder({ orderId: o.id, ...input }), done);
  const show = (id: string | null) => { setAsking(null); setError(""); setMessage(""); setOpenId(id); };

  const queue = orders ? counterQueue(orders, search) : null;
  const picked = orders ? counterQueue(orders, "").find((x) => x.id === openId) ?? null : null;

  function order(o: CounterOrder) {
    const steps = storeOrderNextSteps(o).filter((s): s is CounterStep => s !== "placed");
    const next = steps.find((s) => s !== "cancelled");
    const canCancel = steps.includes("cancelled") && !o.paid;
    const needsPay = next === "completed" && !o.paid;
    const fitted = storeOrderNeedsFitting(o);
    const theirs = fitted ? visits.filter((v) => !o.customerId || v.customerId === o.customerId) : [];
    const finish = needsPay && !fitted;
    const cash = `Take ${formatPaise(o.totalPaise)} cash`;
    return (
      <>
        <Panel>
          <ListRow title={storeOrderHeadline(o)} sub={o.number} end={formatPaise(o.totalPaise)} endSub={o.paid ? "Paid" : "Not paid yet"} tone="ink" />
          {o.lines.map((l) => <ListRow key={`${l.productId}-${l.variantId}`} title={l.name} sub={l.variantLabel} end={`${l.quantity} pc`} tone="ink" />)}
          {o.fulfilment === "deliver" ? <ListRow title="Deliver to" sub={o.address ?? "No address"} long /> : <ListRow title="Collects here" sub={`Their code ${o.collectionCode}`} />}
          {o.giftNote ? <ListRow title="Wrap as a gift, write" sub={o.giftNote} long /> : null}
          {o.note ? <ListRow title="Their note" sub={o.note} long /> : null}
          {o.fittingDay ? <ListRow title="Wants it fitted" end={fitDay(o.fittingDay)} tone="ink" /> : null}
          {o.customerPhone ? <ListRow title={o.customerName ?? "Customer"} sub={o.customerPhone} label="Call" end="Call" onPress={() => void Linking.openURL(`tel:${o.customerPhone}`)} /> : null}
        </Panel>
        {fitted ? (
          <Section title="Which visit fits it?">
            {theirs.length ? <View style={{ gap: 8 }}>{theirs.map((v) => { const on = v.jobId === o.fittingJobId; return <Choice key={v.jobId} label={v.label} spoken={v.label} on={on} onPress={() => void run(() => chooseFittingVisit(o.id, on ? null : v.jobId), on ? "Taken off the visit." : "Put on that visit.")} />; })}</View>
              : <Quiet>{o.fittingJobId ? "Its visit is chosen." : "Book the car in first. Its visit then shows here."}</Quiet>}
            {!o.paid ? <Quiet>Take the money before fitting starts.</Quiet> : null}
          </Section>
        ) : null}
        {error ? <Note bad>{error}</Note> : message ? <Note>{message}</Note> : null}
        {asking === "cash" ? (
          <>
            <Quiet>{`Is ${formatPaise(o.totalPaise)} in your hand? This makes the bill.`}</Quiet>
            <Button label="Yes, I have the cash" loading={busy} disabled={busy} onPress={() => void act(o, { payment: { method: "cash" }, ...(finish ? { status: "completed" as const } : {}) }, finish ? `${o.number} is paid and done.` : `${o.number} is paid.`)} />
            <Button label="Not yet" variant="ghost" disabled={busy} onPress={() => setAsking(null)} />
          </>
        ) : asking === "cancel" ? (
          <>
            <Quiet>The items go back on the shelf.</Quiet>
            <Button label={`Yes, cancel ${o.number}`} loading={busy} disabled={busy} onPress={() => void act(o, { status: "cancelled" }, `${o.number} is cancelled.`)} />
            <Button label="Keep it" variant="ghost" disabled={busy} onPress={() => setAsking(null)} />
          </>
        ) : (
          <>
            {next ? <Button label={needsPay ? (finish ? `${cash} and finish` : cash) : storeStepAction(next, o.fulfilment, fitted)} loading={busy} disabled={busy} onPress={() => { if (needsPay) setAsking("cash"); else void act(o, { status: next }, "Saved."); }} /> : null}
            {!o.paid && next !== "completed" ? <Button label={cash} variant="secondary" disabled={busy} onPress={() => setAsking("cash")} /> : null}
            {canCancel ? <TextLink label="Cancel order" danger disabled={busy} onPress={() => setAsking("cancel")} /> : null}
          </>
        )}
      </>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <DeskPage title="Store orders" top={<View style={{ marginTop: 14 }}><TextInput label="Code, name or phone" value={search} maxLength={40} autoCorrect={false} placeholder="4821" onChangeText={setSearch} /></View>}>
        {!picked && message ? <Note>{message}</Note> : null}
        {queue === null || (error && !picked) ? <NotReady error={error} onRetry={() => void load()} /> : null}
        {queue && !queue.length && !error ? <Quiet>{closed ? STORE_NOT_OPEN : search.trim() ? "No open order matches. Check the code with the customer." : "No store orders to do."}</Quiet> : null}
        {queue?.length ? <Panel>{queue.map((x) => <ListRow key={x.id} title={x.customerName ?? "Customer"} sub={`${storeOrderHeadline(x)}, ${x.number}`} end={formatPaise(x.totalPaise)} endSub={x.paid ? "Paid" : "Not paid"} tone="ink" onPress={() => show(x.id)} />)}</Panel> : null}
      </DeskPage>
      <Sheet open={!!picked} title={picked?.customerName ?? "Order"} onClose={() => setOpenId(null)}>{picked ? order(picked) : null}</Sheet>
    </View>
  );
}
