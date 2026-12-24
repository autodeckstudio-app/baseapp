// Pickup and drop requests: agree a time on the phone, mark each trip, then mark the request done.
import { retainedTransportLabel, pickupEligibility } from "@autodeck/core";
import { RetainedTransportActions } from "../../components/RetainedTransportActions";
import { RETAINED_TRANSPORT_PREVIEW, useRetainedTransportPreview } from "../../lib/use-retained-transport-preview";
import { DeskPage, NotReady } from "../../components/DeskPage";
import { ListRow, Note, Panel, Quiet, Section, Segment, TextLink } from "../../components/floor-kit";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { collection, doc, getDoc, getDocs, query, where, onSnapshot } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { COLLECTIONS } from "@autodeck/database";
import { db, functions } from "../../lib/firebase";
import { useAuth } from "../../hooks/useAuth";
import { Button } from "@autodeck/ui";
import { AgreedTimeInput } from "../../components/AgreedTimeInput";
import {PickupHandoverForm, type PickupHandoverSummary} from "../../components/PickupHandoverForm";
import {PICKUP_HANDOVER_ENABLED} from "../../lib/backend-features";
import { PICKUP_LEG_PROGRESS_ENABLED } from "../../lib/backend-features";
import { legsFor, canMarkLeg, legPayload, type LegName } from "../../lib/pickup-legs";
import { pickupFeeLabel, confirmBlockReason, checkAgreedTime } from "../../lib/pickup-form";

type Bk = { plate: string; car: string; when: string; status: string };
type Req = { pickupHandover?:PickupHandoverSummary|null;dropHandover?:PickupHandoverSummary|null;handoverUnavailable?:boolean; pickupCompletedAt?: string | null; dropCompletedAt?: string | null; feePaise?: number | null; memberMembershipId?: string | null; id: string; bookingId: string; kind: string; address: string; preferredTime: string; requestedPickupTime?: string; requestedDropTime?: string; agreedPickupAt?: string | null; agreedDropAt?: string | null; note: string; status: string; staffNote: string };
const KIND: Record<string, string> = { pickup: "Pick up", drop: "Drop back", both: "Pick up and drop back" };

function formatAgreed(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const time = d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
  return `${date} at ${time}`;
}

export default function PickupsScreen() {
  const auth = useAuth();
  const [history,setHistory]=useState(false);
  const loadGeneration=useRef(0);
  const [rows, setRows] = useState<Req[] | null>(null);
  const [error,setError] = useState<string|null>(null);
  const [bookings, setBookings] = useState<Record<string, Bk | null>>({});
  const [hidden, setHidden] = useState(0);
  const [bookingIdsKey,setBookingIdsKey]=useState("[]");
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [errId, setErrId] = useState<string | null>(null);
  const [agreedPickup, setAgreedPickup] = useState<Record<string, string>>({});
  const [agreedDrop, setAgreedDrop] = useState<Record<string, string>>({});
  const studioId = auth.status === "ready" ? auth.claims.studioId : null;
  const principalId=auth.status === "ready" ? auth.user?.uid : null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;

  const principalScope=[principalId,tenantId,studioId,history].join("|");
  const liveScope=useRef(principalScope);liveScope.current=principalScope;
  const [resolvedScope,setResolvedScope]=useState("");
  const load = useCallback(async () => {
    if (!tenantId || !studioId) return;
    const generation=++loadGeneration.current,scope=principalScope;
    setError(null);
    const snap = await getDocs(query(collection(db, COLLECTIONS.pickupRequests()), where("tenantId", "==", tenantId), where("studioId", "==", studioId)));
    const allRequests = snap.docs.map((d) => ({...d.data(),id:d.id ?? d.data().id}) as Req);
    if(generation!==loadGeneration.current||liveScope.current!==scope)return;
    setBookingIdsKey(JSON.stringify([...new Set(allRequests.map(r=>r.bookingId))].sort()));
    const list = RETAINED_TRANSPORT_PREVIEW?allRequests:allRequests.filter((r) => (history ? r.status === "DONE" || r.status === "DECLINED" : r.status === "REQUESTED" || r.status === "CONFIRMED"));
    // Every request must belong to a real booking. Look each one up; requests with no booking behind them are not shown.
    const found: Record<string, Bk | null> = {};
    await Promise.all(list.map(async (r) => {
      try {
        const b = await getDoc(doc(db, COLLECTIONS.bookings(), r.bookingId));
        if (!b.exists()) { if(RETAINED_TRANSPORT_PREVIEW)throw Error("Booking unavailable.");found[r.id] = null; return; }
        const d = b.data() as { vehicleSnapshot?: { registrationNumber?: string | null; make?: string | null; model?: string | null }; scheduledAt?: string; status?: string };
        const v = d.vehicleSnapshot;
        found[r.id] = { plate: v?.registrationNumber ?? "", car: [v?.make, v?.model].filter(Boolean).join(" "), when: d.scheduledAt ? formatAgreed(d.scheduledAt) : "", status: d.status ?? "" };
      } catch { throw new Error("Booking status unavailable. Try again."); }
    }));
    if(generation!==loadGeneration.current||liveScope.current!==scope)return;
    setBookings(found);
    // Same eligibility matrix as Admin: a COMPLETED booking still shows while a return (drop) is owed or the request just needs closing.
    const real = RETAINED_TRANSPORT_PREVIEW?list:list.filter((r) => history ? !!found[r.id] : pickupEligibility(r, found[r.id]?.status ?? null).actionable);
    if(PICKUP_HANDOVER_ENABLED&&!RETAINED_TRANSPORT_PREVIEW)await Promise.all(real.map(async r=>{try{for(const leg of legsFor(r)){const {data}=await httpsCallable<{requestId:string;leg:LegName},{record:PickupHandoverSummary|null}>(functions,"getPickupHandover")({requestId:r.id,leg:leg.leg});if(leg.leg==="pickup")r.pickupHandover=data.record;else r.dropHandover=data.record;}}catch{r.handoverUnavailable=true;}}));
    if(generation!==loadGeneration.current||liveScope.current!==scope)return;
    setHidden(list.length - real.length);
    setRows(real);setResolvedScope(scope);
  }, [tenantId, studioId, history, principalId, principalScope]);

  useEffect(() => { setRows(null);setBookings({});setAgreedPickup({});setAgreedDrop({});void load().catch((e) => { setError(e instanceof Error ? e.message : "Try again."); }); return()=>{loadGeneration.current++};}, [load]);

  // Incoming requests and Admin/customer changes must refresh an already-open tab.
  useEffect(()=>{
    if(!tenantId||!studioId)return;
    let active=true;
    const fail=(e:unknown)=>{if(active){setRows(null);setError(e instanceof Error?e.message:"Requests unavailable. Try again.")}};
    const stop=onSnapshot(query(collection(db,COLLECTIONS.pickupRequests()),where("tenantId","==",tenantId),where("studioId","==",studioId)),()=>{if(active)void load().catch(fail)},fail);
    return()=>{active=false;stop()};
  },[tenantId,studioId,load]);
  // Booking eligibility can change without a pickup-request write.
  useEffect(()=>{
    if(!tenantId||!studioId)return;
    let active=true;
    const stops=(JSON.parse(bookingIdsKey) as string[]).map(id=>{
      let initial=true;
      return onSnapshot(doc(db,COLLECTIONS.bookings(),id),()=>{if(initial){initial=false;return}if(active)void load().catch(e=>{if(active){setRows(null);setError(e instanceof Error?e.message:"Booking status unavailable.")}})},e=>{if(active){setRows(null);setError(e.message)}});
    });
    return()=>{active=false;stops.forEach(stop=>stop())};
  },[bookingIdsKey,tenantId,studioId,load]);

  const verified=useRetainedTransportPreview(auth.status==='ready'?JSON.stringify([principalId,auth.claims.role,tenantId,studioId]):null,resolvedScope===principalScope?rows?.map(r=>r.id)??null:null);
  const physical=new Map(verified.status==='ready'?verified.data.batch.rows.filter(r=>r.kind==='retained').map(r=>[r.requestId,r.physical]):[]);
  const exactStatuses=new Map(verified.status==='ready'?verified.data.bookings.map(b=>[b.requestId,b.status]):[]);
  const shownRows=!RETAINED_TRANSPORT_PREVIEW?rows:(rows??[]).filter(r=>{const p=physical.get(r.id);return p?(p.placement==='history')===history:history?r.status==='DONE'||r.status==='DECLINED':(r.status==='REQUESTED'||r.status==='CONFIRMED')&&pickupEligibility(r,exactStatuses.get(r.id)??null).actionable;});

  async function markLeg(r: Req, leg: LegName) {
    if (physical.has(r.id) || RETAINED_TRANSPORT_PREVIEW&&verified.status!=="ready" || busyRef.current || !PICKUP_LEG_PROGRESS_ENABLED || !canMarkLeg(r, leg)) return;
    busyRef.current = true; setBusy(r.id); setErrId(r.id); setError(null);
    try { await httpsCallable(functions, "updatePickupRequest")(legPayload(r.id, leg)); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update request. Try again."); }
    finally { busyRef.current = false; setBusy(null); }
  }

  async function setStatus(r: Req, status: "CONFIRMED" | "DONE" | "DECLINED") {
    if(busy || physical.has(r.id) || RETAINED_TRANSPORT_PREVIEW&&verified.status!=="ready") return;
    setBusy(r.id);
    setErrId(r.id);
    try {
      const payload: Record<string, string> = { requestId: r.id, status };
      if (status === "CONFIRMED") {
        // Timing is agreed with the customer by phone call; it must be entered here.
        if (r.kind !== "drop") {
          const c = checkAgreedTime(agreedPickup[r.id] ?? "");
          if (!c.ok) { setError(`Pickup time: ${c.error}`); setBusy(null); return; }
          payload.agreedPickupAt = c.value;
        }
        if (r.kind !== "pickup") {
          const c = checkAgreedTime(agreedDrop[r.id] ?? "");
          if (!c.ok) { setError(`Drop time: ${c.error}`); setBusy(null); return; }
          payload.agreedDropAt = c.value;
        }
      }
      await httpsCallable(functions, "updatePickupRequest")(payload);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update request. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const retry = () => { setError(null); void load().catch((e) => setError(e instanceof Error ? e.message : "Try again.")); };
  const broken = RETAINED_TRANSPORT_PREVIEW && verified.status === "unavailable" ? "Check your internet." : error && rows === null ? error : null;
  const waiting = rows === null || resolvedScope !== principalScope || (RETAINED_TRANSPORT_PREVIEW && verified.status !== "ready");
  const list = broken || waiting ? [] : shownRows ?? [];

  function card(r: Req) {
    const retained = physical.get(r.id);
    const confirmed = r.status === "CONFIRMED";
    const isNew = r.status === "REQUESTED";
    const block = confirmBlockReason(r);
    const b = bookings[r.id];
    const asked = r.kind !== "drop" ? (r.requestedPickupTime || r.preferredTime) : r.requestedDropTime;
    const legs = legsFor(r).filter((l) => !retained || !retained.unusedLegs.includes(l.leg));
    const agreed = (leg: LegName) => (leg === "pickup" ? r.agreedPickupAt : r.agreedDropAt);
    const state = retained ? retainedTransportLabel(retained) : history ? (r.status === "DONE" ? "Done" : "Declined") : confirmed ? "Agreed" : "New";
    return (
      <Section key={r.id} title={KIND[r.kind] ?? r.kind} note={state}>
        <Panel>
          <ListRow title={b?.car || "Car"} sub={[b?.plate, b?.when && `booked ${b.when}`].filter(Boolean).join(", ") || undefined} long />
          <ListRow title="Address" sub={r.address} long />
          {isNew && asked ? <ListRow title="They asked for" end={asked} tone="ink" /> : null}
          <ListRow title={retained ? "Original quote" : "Fee"} end={pickupFeeLabel(r.feePaise, r.memberMembershipId, r.kind)} tone="ink" />
          {confirmed || history ? legs.map((l) => {
            const time = agreed(l.leg);
            const mark = PICKUP_LEG_PROGRESS_ENABLED && confirmed && !retained && !history && !l.doneAt;
            return <ListRow key={l.leg} title={l.label} sub={l.doneAt ? `Done ${formatAgreed(l.doneAt)}` : time ? `Agreed ${formatAgreed(time)}` : "Not done yet"} long end={mark ? (l.leg === "pickup" ? "Picked up" : "Dropped back") : undefined} onPress={mark && busy === null ? () => void markLeg(r, l.leg) : undefined} />;
          }) : null}
        </Panel>
        {!retained && isNew ? (
          <View style={{ gap: 10 }}>
            {r.kind !== "drop" ? <AgreedTimeInput label="Pickup time agreed on the call" value={agreedPickup[r.id] ?? ""} onChange={(v) => setAgreedPickup((s) => ({ ...s, [r.id]: v }))} /> : null}
            {r.kind !== "pickup" ? <AgreedTimeInput label="Drop time agreed on the call" value={agreedDrop[r.id] ?? ""} onChange={(v) => setAgreedDrop((s) => ({ ...s, [r.id]: v }))} /> : null}
          </View>
        ) : null}
        {block && !retained ? <Quiet>{block}</Quiet> : null}
        {retained?.placement === "active" ? <RetainedTransportActions key={principalScope + JSON.stringify(retained)} requestId={r.id} /> : null}
        {!retained && PICKUP_HANDOVER_ENABLED && (confirmed || history) ? legsFor(r).map((l) => <PickupHandoverForm key={`${r.id}:${l.leg}:${tenantId}:${studioId}:${principalId}`} requestId={r.id} leg={l.leg} record={l.leg === "pickup" ? r.pickupHandover : r.dropHandover} unavailable={r.handoverUnavailable} readOnly={history} onSaved={() => void load()} />) : null}
        {error && errId === r.id ? <Note bad>{error}</Note> : null}
        {!retained && !history ? (
          <View style={{ gap: 8 }}>
            {isNew ? <Button label="Agree the time" disabled={busy !== null || block !== null} loading={busy === r.id} onPress={() => void setStatus(r, "CONFIRMED")} /> : null}
            {confirmed ? <Button label="Mark done" disabled={busy !== null} loading={busy === r.id} onPress={() => void setStatus(r, "DONE")} /> : null}
            <TextLink label="Decline" danger disabled={busy !== null} onPress={() => void setStatus(r, "DECLINED")} />
          </View>
        ) : null}
      </Section>
    );
  }

  return (
    <DeskPage title="Pickup and drop" top={PICKUP_HANDOVER_ENABLED || RETAINED_TRANSPORT_PREVIEW ? <View style={{ marginTop: 14 }}><Segment label="Which requests to show" value={history ? "past" : "open"} options={[{ id: "open", label: "To do" }, { id: "past", label: "Past" }]} onChange={(v) => setHistory(v === "past")} /></View> : null}>
      {broken || waiting ? <NotReady error={broken} onRetry={retry} /> : null}
      {!broken && !waiting && !list.length ? <Quiet>{history ? "Nothing here yet." : "No pickup or drop requests right now."}</Quiet> : null}
      {list.map(card)}
      {!RETAINED_TRANSPORT_PREVIEW && !broken && !waiting && hidden > 0 ? <Quiet>{`${hidden} more ${hidden === 1 ? "is" : "are"} not shown: the booking was cancelled, or nothing is left to do.`}</Quiet> : null}
    </DeskPage>
  );
}
