// Store orders at the counter. A customer shows their 4-digit code; staff find the order, pack it, hand it over and take the money.
// Completing an unpaid order takes the cash in the same step; UPI is recorded by the office, which can see the account.
// Cancelling asks once more and frees the stock.
import { useCallback, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { storeOrderHeadline, storeOrderNeedsFitting, storeOrderNextSteps, storeStepAction } from "@autodeck/core";
import { Button, EmptyState, TextInput, colors, formatPaise, radius, spacing, typography } from "@autodeck/ui";
import { CanvasTitle } from "../../components/CanvasTitle";
import { chooseFittingVisit, counterErrorText, counterQueue, listCounterOrders, moveCounterOrder, storeNotLive, STORE_NOT_OPEN, type CounterOrder, type CounterStep, type FittingVisit } from "../../lib/store-counter";

const fitDay = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function TextLink({ label, onPress, disabled, danger }: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={{ minHeight: 44, minWidth: 44, justifyContent: "center", opacity: disabled ? 0.5 : 1 }}>
      <Text numberOfLines={1} style={{ ...typography.bodyMedium, color: danger ? colors.error : colors.textPrimary, textDecorationLine: "underline" }}>{label}</Text>
    </Pressable>
  );
}

export default function StoreOrdersScreen() {
  const [orders, setOrders] = useState<CounterOrder[] | null>(null);
  const [visits, setVisits] = useState<FittingVisit[]>([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [closed, setClosed] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const [confirmCash, setConfirmCash] = useState<string | null>(null);
  const lock = useRef(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await listCounterOrders();
      setOrders(r.orders); setVisits(r.visits);
    } catch (e) {
      if (storeNotLive(e)) { setClosed(true); setOrders([]); }
      else setError("Store orders could not load. Refresh and try again.");
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const act = (o: CounterOrder, input: { status?: CounterStep; payment?: { method: "cash" } }, done: string) => run(o, () => moveCounterOrder({ orderId: o.id, ...input }), done);

  async function run(o: CounterOrder, send: () => Promise<void>, done: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(o.id); setError(""); setMessage(""); setConfirmCancel(null); setConfirmCash(null);
    try {
      await send();
      setMessage(done);
      await load();
    } catch (err) {
      setError(counterErrorText(err));
      void load();
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  const queue = orders ? counterQueue(orders, search) : null;

  return (
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 130, width: "100%", maxWidth: 720, alignSelf: "center", gap: spacing.lg }}>
      <CanvasTitle eyebrow="Customer shows a code" title="Counter" views={{ group: "counter", current: "/(tabs)/store-orders" }} />
      <TextInput label="Code, order number, name or phone" value={search} maxLength={40} autoCorrect={false} placeholder="4-digit code the customer shows"
        onChangeText={(v) => { setSearch(v); setConfirmCancel(null); setConfirmCash(null); }} />
      {message ? <Text accessibilityRole="alert" style={{ ...typography.bodyMedium, color: colors.success }}>{message}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={{ ...typography.bodyMedium, color: colors.error }}>{error}</Text> : null}
      {queue === null ? (
        <Text style={{ ...typography.body, color: colors.textSecondary }}>{error ? "" : "Loading…"}</Text>
      ) : queue.length === 0 ? (
        closed
          ? <EmptyState title="Store not open yet" message={STORE_NOT_OPEN} fill={false} />
          : <EmptyState title={search.trim() ? "No open order matches" : "No store orders to do"} message={search.trim() ? "Check the code with the customer." : "Orders customers place in the app show here."} fill={false} />
      ) : queue.map((o) => {
        const steps = storeOrderNextSteps(o).filter((s): s is CounterStep => s !== "placed");
        const next = steps.find((s) => s !== "cancelled");
        const canCancel = steps.includes("cancelled") && !o.paid;
        const needsPay = next === "completed" && !o.paid;
        const working = busy === o.id;
        const fitted = storeOrderNeedsFitting(o);
        const theirs = fitted ? visits.filter((v) => !o.customerId || v.customerId === o.customerId) : [];
        const finish = needsPay && !fitted;
        const cash = `Take ${formatPaise(o.totalPaise)} cash`;
        return (
          <View key={o.id} style={{ gap: spacing.xs, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm }}>
              <Text style={{ ...typography.label, color: colors.accent }}>{storeOrderHeadline(o)}{o.paid ? " · paid" : ""}</Text>
              <Text style={{ ...typography.caption, color: colors.textMuted }}>{o.number}</Text>
            </View>
            <Text style={{ ...typography.heading, color: colors.textPrimary }}>{o.customerName ?? "Customer"}</Text>
            {o.lines.map((l) => (
              <Text key={`${l.productId}-${l.variantId}`} style={{ ...typography.body, color: colors.textPrimary }}>{l.quantity} × {l.name} · {l.variantLabel}</Text>
            ))}
            <Text style={{ ...typography.body, color: colors.textSecondary }}>
              {o.fulfilment === "deliver" ? `Deliver to ${o.address ?? "-"}` : `Collect at the studio · code ${o.collectionCode}`}
            </Text>
            {o.fittingDay ? <Text style={{ ...typography.body, color: colors.textSecondary }}>Fitting preferred {fitDay(o.fittingDay)}</Text> : null}
            {o.giftNote ? <Text style={{ ...typography.body, color: colors.textPrimary }}>Wrap as a gift. Write: “{o.giftNote}”</Text> : null}
            {o.note ? <Text style={{ ...typography.body, color: colors.textPrimary }}>“{o.note}”</Text> : null}
            <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{formatPaise(o.totalPaise)}{o.paid ? " paid" : o.fulfilment === "deliver" ? " to take on delivery" : " to take at the counter"}</Text>
            {fitted ? (
              <View style={{ gap: spacing.xs }}>
                <Text style={{ ...typography.body, color: colors.textSecondary }}>{theirs.length ? "Which visit fits this part?" : o.fittingJobId ? "Visit chosen for fitting." : "Book the car in first. Its visit then shows here."}</Text>
                {theirs.map((v) => {
                  const on = v.jobId === o.fittingJobId;
                  return (
                    <Pressable key={v.jobId} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={v.label} disabled={!!busy}
                      onPress={() => void run(o, () => chooseFittingVisit(o.id, on ? null : v.jobId), on ? `${o.number} is off the visit.` : `${o.number} is on that visit.`)}
                      style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: on ? colors.accent : colors.border }}>
                      <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{on ? `Chosen: ${v.label}` : v.label}</Text>
                    </Pressable>
                  );
                })}
                {!o.paid ? <Text style={{ ...typography.body, color: colors.textSecondary }}>Take the payment before fitting starts.</Text> : null}
              </View>
            ) : null}
            {confirmCash === o.id ? (
              <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
                <Text style={{ ...typography.body, color: colors.textPrimary }}>{`Do you have ${formatPaise(o.totalPaise)} in hand? This makes the bill.`}</Text>
                <Button label={working ? "Saving…" : "Yes, I have the cash"} loading={working} disabled={!!busy}
                  onPress={() => void act(o, { payment: { method: "cash" }, ...(finish ? { status: "completed" as const } : {}) }, finish ? `${o.number} paid and done.` : `${o.number} is paid.`)} />
                <TextLink label="Not yet" disabled={!!busy} onPress={() => setConfirmCash(null)} />
              </View>
            ) : next ? (
              <View style={{ marginTop: spacing.sm }}>
                <Button label={working ? "Saving…" : needsPay ? (finish ? `${cash} and finish` : cash) : storeStepAction(next, o.fulfilment, fitted)} loading={working} disabled={!!busy}
                  onPress={() => { if (needsPay) setConfirmCash(o.id); else void act(o, { status: next }, `${o.number}: ${storeStepAction(next, o.fulfilment, fitted).toLowerCase()}.`); }} />
              </View>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, alignItems: "center" }}>
              {!o.paid && next !== "completed" && confirmCash !== o.id ? <TextLink label={cash} disabled={!!busy} onPress={() => setConfirmCash(o.id)} /> : null}
              {o.customerPhone ? <TextLink label="Call" onPress={() => void Linking.openURL(`tel:${o.customerPhone}`)} /> : null}
              {canCancel ? (confirmCancel === o.id
                ? <><TextLink danger label={`Yes, cancel ${o.number}`} disabled={!!busy} onPress={() => void act(o, { status: "cancelled" }, `${o.number} cancelled. Stock is back.`)} /><TextLink label="Keep it" onPress={() => setConfirmCancel(null)} /></>
                : <TextLink label="Cancel order" disabled={!!busy} onPress={() => setConfirmCancel(o.id)} />) : null}
            </View>
          </View>
        );
      })}
      {orders ? <TextLink label="Refresh" disabled={!!busy} onPress={() => { setMessage(""); void load(); }} /> : null}
    </ScrollView>
  );
}
