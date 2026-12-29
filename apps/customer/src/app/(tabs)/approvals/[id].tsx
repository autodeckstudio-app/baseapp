import { useState, useEffect, useRef } from "react";
import { View } from "react-native";
import { customerErrorCopy } from "../../../lib/server-error";
import { listenToSafeJobs } from "../../../lib/customer-job-read";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { GST_ENABLED, type ApprovalRequest, type Vehicle, type Booking } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { Button, Loading, Notice, Screen, T, rupees } from "../../../ui/kit";
import { Facts } from "../../../ui/choices";
import { Dock, DOCK_ROOM } from "../../../ui/Dock";
import { Section } from "../../../ui/floor";
import { VisitPhoto } from "../../../ui/visit-photos";
import { ObjectHeader } from "../../../ui/ObjectHeader";
import { listenToApproval, respondToApproval } from "../../../lib/approval-service";
import { db } from "../../../lib/firebase";

const STATUS_LABELS: Record<string, string> = {
  pending: "Nothing extra is done until you say yes",
  approved: "You said yes",
  rejected: "You said no",
  expired: "This request expired",
  cancelled: "Cancelled by the studio",
};

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" })}, ${d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true })}`;
}

export default function ApprovalDetailScreen() {
  const { id, returnTo } = useLocalSearchParams<{ id: string; returnTo?: string }>();
  const router = useRouter();
  const originBack = returnTo === "home" ? () => router.navigate("/(tabs)") : undefined;
  const [retryTick,setRetryTick] = useState(0);
  const [approval, setApproval] = useState<ApprovalRequest | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);
  const [confirming, setConfirming] = useState<"approved" | "rejected" | null>(null);
  const [quoteScopeRead,setQuoteScopeRead]=useState<"loading"|"ready"|"error">("loading");
  const [linkedBooking,setLinkedBooking]=useState<Booking|null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const approvalRef=useRef(approval);approvalRef.current=approval;const scopeRef=useRef(id);scopeRef.current=id;const generation=useRef(0);const decidingRef=useRef(false);
  useEffect(() => {
    generation.current++;setDeciding(false);decidingRef.current=false;
    setApproval(null);setVehicle(null);setConfirming(null);setActionError(null);if (!id) {setLoading(false);return undefined;}
    setLoading(true);setError(null);
    let alive=true;const stop=listenToApproval(
      id,
      (data) => {
        if(!alive)return;setError(null);setApproval(data);
        setLoading(false);
      },
      (err) => {
        if(!alive)return;setError("This request could not load. Check your connection and retry.");
        setLoading(false);
      },
    );return()=>{generation.current++;alive=false;stop()};
  }, [id,retryTick]);

  useEffect(() => {
    let alive=true;setVehicle(null);if (!approval?.vehicleId) return;
    void getDoc(doc(db, COLLECTIONS.vehicles(), approval.vehicleId)).then((snap) => {
      if (alive&&snap.exists()) setVehicle(snap.data() as Vehicle);
    }).catch(()=>{if(alive)setVehicle(null)});return()=>{alive=false};
  }, [approval?.vehicleId]);

  useEffect(()=>{setQuoteScopeRead(approval?.jobId?"loading":"ready");setLinkedBooking(null);let active=true;let stop:(()=>void)|undefined;if(approval?.jobId){/* Customers read jobs only through the safe server view (no staff notes or history). */let done=false;const stopJob=listenToSafeJobs({jobId:approval.jobId},rows=>{if(done)return;done=true;stopJob();const job=rows[0];if(active&&!job?.bookingId)setQuoteScopeRead(job?"ready":"error");if(active&&job?.bookingId)stop=onSnapshot(doc(db,COLLECTIONS.customerBookings(),job.bookingId),b=>{if(active){setLinkedBooking(b.exists()?b.data() as Booking:null);setQuoteScopeRead(b.exists()?"ready":"error")}},()=>{if(active){setLinkedBooking(null);setQuoteScopeRead("error")}});},()=>{if(done)return;done=true;stopJob();if(active){setLinkedBooking(null);setQuoteScopeRead("error")}});const prev=stop;stop=()=>{done=true;stopJob();prev?.()};}return()=>{active=false;stop?.()};},[approval?.jobId]);
  const initialQuotePending=Boolean(linkedBooking&&(linkedBooking.priceOnRequest||(linkedBooking as Booking & {requiresPriceApproval?:boolean}).requiresPriceApproval)&&linkedBooking.quoteStatus!=="approved");
  async function handleDecision(decision: "approved" | "rejected") {
    if(decision==="approved"&&(initialQuotePending||quoteScopeRead!=="ready"))return;
    if (!id || decidingRef.current || approvalRef.current?.status!=="pending"||scopeRef.current!==id) return;
    const scope=id,gen=generation.current;decidingRef.current=true;
    setDeciding(true);
    setActionError(null);
    try {
      await respondToApproval(id, decision);
      if(scopeRef.current===scope&&generation.current===gen)setConfirming(null);
    } catch (err) {
      if(scopeRef.current===scope&&generation.current===gen)setActionError(customerErrorCopy(err instanceof Error ? err.message : "", "Could not record your decision. Try again."));
    } finally {
      if(scopeRef.current===scope&&generation.current===gen){decidingRef.current=false;setDeciding(false);}
    }
  }

  if (loading) return <Loading label="Opening the request" />;
  if (error) {
    return (
      <Screen onBack={originBack}>
        <Notice title="Can't load this request" body={error} action={<Button kind="quiet" label="Retry" onPress={() => setRetryTick(n=>n+1)} />} />
      </Screen>
    );
  }
  if (!approval) {
    return (
      <Screen onBack={originBack}>
        <Notice title="Approval not found" body="It may have been withdrawn." action={<Button label="Go back" onPress={originBack ?? (() => router.canGoBack() ? router.back() : router.replace("/(tabs)/bookings"))} />} />
      </Screen>
    );
  }

  const isPending = approval.status === "pending", size = Boolean(approval.carSize);
  const goBack = originBack ?? (() => router.canGoBack() ? router.back() : router.replace("/(tabs)/bookings"));
  const booking = `/(tabs)/bookings/${approval.bookingId??approval.jobId}` as const;
  const blocked = quoteScopeRead !== "ready"
    ? { title: quoteScopeRead === "loading" ? "Checking the original quote" : "Original quote could not load", body: "Your request stays here. Open the booking to check the first quote.", open: booking }
    : initialQuotePending ? { title: "Say yes to the first quote", body: "This extra work comes after it.", open: `/(tabs)/bookings/${linkedBooking!.id}` as const } : null;
  const dock = !isPending ? null
    : confirming ? <Dock price={confirming === "approved" ? rupees(approval.newTotal) : null} sub={confirming === "approved" ? "New total" : size ? "We will talk to you" : "The rest carries on"} other={{ label: "Back", onPress: () => setConfirming(null), disabled: deciding }}
        main={{ label: confirming === "approved" ? size ? "Yes, go ahead" : "Yes, do it" : size ? "Say no" : "Leave it out", busy: deciding, onPress: () => void handleDecision(confirming) }} />
    : <Dock price={rupees(approval.priceImpact)} sub="Extra, tax included" other={{ label: "No", onPress: () => setConfirming("rejected") }} main={{ label: "Approve", disabled: !!blocked, onPress: () => setConfirming("approved") }} />;

  return (
    <Screen onBack={originBack} bottomClearance={dock ? DOCK_ROOM : 96} dock={dock}
      header={<ObjectHeader object="tools" title={size ? isPending ? "Your car is bigger than booked" : "Car size" : isPending ? "One more thing found" : approval.priceImpact < 0 ? "Lower price" : "Extra work"} sub={size && isPending ? "Nothing changes until you say yes" : STATUS_LABELS[approval.status] ?? approval.status} />}
    >
      {actionError ? <Notice title="Not done" body={actionError} /> : null}
      {isPending && confirming ? <Notice title={confirming === "approved" ? size ? "Pay for the right size?" : "Approve this extra work?" : size ? "Say no to the new price?" : "Leave this out?"} body={confirming === "approved" ? `${approval.serviceName}, ${rupees(approval.priceImpact)} more.` : size ? "We will talk to you before any work starts." : `We will not do ${approval.serviceName}. Your booked work carries on.`} /> : null}
      {isPending && blocked && !confirming ? <Notice title={blocked.title} body={blocked.body} action={quoteScopeRead === "loading" ? undefined : <Button kind="quiet" label="Open" onPress={() => router.push(blocked.open as never)} />} /> : null}
      <Section name={approval.serviceName}>
        <T>{approval.reason}</T>
        <T role="caption" tone="secondary">{vehicle ? `${vehicle.make} ${vehicle.model}, asked ${formatWhen(approval.createdAt)}` : `Asked ${formatWhen(approval.createdAt)}`}</T>
      </Section>
      {approval.jobId && approval.photos?.length ? <View style={{ flexDirection: "row", gap: 10 }}>{approval.photos.map((path) => <VisitPhoto key={path} jobId={approval.jobId} path={path} label="What we found" />)}</View> : null}
      {approval.lines?.length ? <Section name="What it covers">
        <Facts rows={approval.lines.map((l) => ({ label: l.label, value: rupees(l.amountPaise) }))} />
        {GST_ENABLED ? <T role="caption" tone="secondary">Before GST. The price below includes it.</T> : null}
      </Section> : null}
      <Section name="Price">
        <Facts rows={[{ label: "Before", value: rupees(approval.originalAmount) }, approval.priceImpact < 0 ? { label: "Less to pay", value: rupees(-approval.priceImpact) } : { label: "Extra", value: `+${rupees(approval.priceImpact)}` }, { label: "New total", value: rupees(approval.newTotal), strong: true }]} />
      </Section>
      {isPending ? null : <Button label="Back to booking" kind="quiet" onPress={goBack} />}
    </Screen>
  );
}
