// Store orders at the counter. A customer shows their 4-digit code; staff find the order, pack it, hand it over and take the money.
// Completing an unpaid order takes the payment in the same step. Cancelling asks once more and puts the stock back.
import { useCallback, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { storeOrderHeadline, storeOrderNextSteps, storeStepAction } from "@autodeck/core";
import { Button, EmptyState, TextInput, colors, formatPaise, radius, spacing, typography } from "@autodeck/ui";
import { CanvasTitle } from "../../components/CanvasTitle";
import { counterErrorText, counterQueue, listCounterOrders, moveCounterOrder, storeNotLive, STORE_NOT_OPEN, type CounterOrder, type CounterStep } from "../../lib/store-counter";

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
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [closed, setClosed] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const lock = useRef(false);

  const load = useCallback(async () => {
    setError("");
    try {
      setOrders(await listCounterOrders());
    } catch (e) {
      if (storeNotLive(e)) { setClosed(true); setOrders([]); }
      else setError("Store orders could not load. Refresh and try again.");
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function act(o: CounterOrder, input: { status?: CounterStep; paid?: true }, done: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(o.id); setError(""); setMessage(""); setConfirmCancel(null);
    try {
      await moveCounterOrder({ orderId: o.id, ...input });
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
        onChangeText={(v) => { setSearch(v); setConfirmCancel(null); }} />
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
            {o.note ? <Text style={{ ...typography.body, color: colors.textPrimary }}>“{o.note}”</Text> : null}
            <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{formatPaise(o.totalPaise)}{o.paid ? " paid" : o.fulfilment === "deliver" ? " to take on delivery" : " to take at the counter"}</Text>
            {next ? (
              <View style={{ marginTop: spacing.sm }}>
                <Button label={working ? "Saving…" : needsPay ? `Take ${formatPaise(o.totalPaise)} and finish` : storeStepAction(next, o.fulfilment)} loading={working} disabled={!!busy}
                  onPress={() => void act(o, needsPay ? { paid: true, status: "completed" } : { status: next }, needsPay ? `${o.number} paid and done.` : `${o.number}: ${storeStepAction(next, o.fulfilment).toLowerCase()}.`)} />
              </View>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, alignItems: "center" }}>
              {!o.paid && next !== "completed" ? <TextLink label="Payment taken" disabled={!!busy} onPress={() => void act(o, { paid: true }, `${o.number} marked paid.`)} /> : null}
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
