// One place for every code a customer can show: a booking, a gift or a store order. Scan it or type it, and the right thing opens.
import { useRef, useState } from "react";
import { Text } from "react-native";
import { useRouter } from "expo-router";
import { FIRST_STUDIO_ID } from "@autodeck/core";
import { Button, TextInput, formatPaise } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { useAuth } from "../hooks/useAuth";
import { useJobPeople } from "../hooks/useJobPeople";
import { arrivesHere } from "../lib/car-arrival";
import { findCheckIn, type CheckInMatch } from "../lib/check-in";
import { codeKind } from "../lib/code-kind";
import { arrivalTime } from "../lib/coming-in";
import { markExpectedVisit, walkinFromVisit } from "../lib/expected-visits";
import { GIFT_STATE_LABEL, checkGiftCode, type GiftCheck } from "../lib/gift-check";
import { counterQueue, listCounterOrders, type CounterOrder } from "../lib/store-counter";
import { STEP_NOW, carStep } from "@autodeck/core";
import { CodeScanner, canScan } from "./CodeScanner";
import { ListRow, Panel, Quiet } from "./floor-kit";
import { Sheet } from "./Sheet";

type Found = { kind: "booking"; rows: CheckInMatch[] } | { kind: "gift"; gift: GiftCheck } | { kind: "order"; rows: CounterOrder[] };
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const dayWord = (d: string) => (d === today() ? "Today" : new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }));

export function CodeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const auth = useAuth();
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const people = useJobPeople(found?.kind === "booking" ? found.rows.flatMap((m) => (m.kind === "job" ? [m.job] : [])) : [], auth.status === "ready" ? auth.user.uid : null, tenantId);

  const reset = () => { seq.current++; setFound(null); setError(null); setBusy(false); };
  const close = () => { reset(); setText(""); onClose(); };
  const go = (to: Parameters<typeof router.push>[0]) => { close(); router.push(to); };

  async function find(input: string) {
    reset();
    const code = codeKind(input);
    if (!code) { setError("That code is not ours. It starts with AD or GW, or has 4 numbers."); return; }
    if (auth.status !== "ready") return;
    const mine = ++seq.current;
    setText(code.code); setBusy(true);
    try {
      const next: Found = code.kind === "gift" ? { kind: "gift", gift: await checkGiftCode(code.code) }
        : code.kind === "order" ? { kind: "order", rows: counterQueue((await listCounterOrders()).orders, code.code) }
        : { kind: "booking", rows: await findCheckIn(auth.claims.tenantId, auth.claims.studioId ?? FIRST_STUDIO_ID, code.code, today()) };
      if (mine !== seq.current) return;
      setFound(next);
      if (next.kind !== "gift" && !next.rows.length) setError("Nothing has this code. Check each letter, or find the customer by name or plate.");
    } catch (err) {
      if (mine === seq.current) setError(/not-found|No gift/i.test(err instanceof Error ? err.message : "") ? "Nothing has this code. Check each letter." : "Could not look up the code. Check your internet and try again.");
    } finally { if (mine === seq.current) setBusy(false); }
  }
  async function openVisit(m: Extract<CheckInMatch, { kind: "visit" }>) {
    setBusy(true); setError(null);
    try { go(walkinFromVisit(m.visit.status === "expected" ? await markExpectedVisit(m.visit, "arrived") : m.visit)); }
    catch { setError("That was not saved. Try again."); setBusy(false); }
  }

  const gift = found?.kind === "gift" ? found.gift : null;
  return (
    <Sheet open={open} title="Scan a code" onClose={close}>
      {open ? <CodeScanner onCode={(t) => void find(t)} /> : null}
      <TextInput label={canScan() ? "Or type it" : "Type the code"} autoCapitalize="characters" autoCorrect={false} value={text} maxLength={20} placeholder="AD-7K2M-9XQP" onChangeText={(v) => { reset(); setText(v); }} onSubmitEditing={() => void find(text)} />
      {found ? null : <Button label="Find" variant={canScan() ? "secondary" : "primary"} loading={busy} disabled={busy || !text.trim()} onPress={() => void find(text)} />}
      {error ? <Text accessibilityRole="alert" style={{ fontSize: 13, lineHeight: 20, fontWeight: "600", color: floor.late }}>{error}</Text> : null}
      {found?.kind === "booking" && found.rows.length ? (
        <Panel>
          {found.rows.map((m) => {
            if (m.kind === "visit") return <ListRow key={m.visit.id} title={m.visit.vehicleLabel || "Car"} sub={[m.visit.customerName, dayWord(m.visit.day), arrivalTime({ kind: "visit", id: m.visit.id, at: "", visit: m.visit }, m.visit.day)].filter(Boolean).join(", ")} end="Car is here" onPress={busy ? undefined : () => void openVisit(m)} />;
            const f = people.face(m.job);
            return <ListRow key={m.job.id} look={f.look} title={f.name} sub={[f.plate, ...(m.job.waitingSince ? [m.job.onOrder ? "Product on order" : "Kept, no time yet"] : [dayWord(m.job.scheduledDate), STEP_NOW[carStep(m.job)]])].filter(Boolean).join(", ")} end={arrivesHere(m.job) ? "Car is here" : "Open"} onPress={() => go(arrivesHere(m.job) ? `/(tabs)/jobs/arrive/${m.job.id}` : `/(tabs)/jobs/${m.job.id}`)} />;
          })}
        </Panel>
      ) : null}
      {found?.kind === "order" && found.rows.length ? <Panel>{found.rows.map((o) => <ListRow key={o.id} title={o.customerName ?? "Store order"} sub={o.lines.map((l) => l.name).join(", ")} end="Open" onPress={() => go({ pathname: "/(tabs)/store-orders", params: { code: o.collectionCode } })} />)}</Panel> : null}
      {gift ? (
        <>
          <Panel>
            <ListRow title={gift.state === "unused" ? "This gift is good" : GIFT_STATE_LABEL[gift.state]} sub={`Ends in ${gift.tail}`} />
            <ListRow title={gift.serviceName} sub={gift.state === "unused" && gift.expiresAt ? `Use before ${new Date(gift.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}` : undefined} end={formatPaise(gift.amountPaise)} tone="ink" />
          </Panel>
          <Quiet>This only checks the gift. The customer uses it when they book.</Quiet>
        </>
      ) : null}
    </Sheet>
  );
}
