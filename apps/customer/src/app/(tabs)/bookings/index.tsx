import { DateLeaf, TabHead } from "../../../ui/TabHead";
import { PageScene } from "../../../ui/PageScene";
import { StatePanel } from "../../../ui/StatePanel";
import {VisitEstimatesSection} from '../../../ui/VisitEstimatesSection';
import {useVisitEstimates} from '../../../hooks/useVisitEstimates';
import {useSharedVisit} from '../../../hooks/useSharedVisit';
import {visitProgress} from '@autodeck/core';
import { cancellationErrorMessage } from "../../../lib/cancellation-error";
import { metrics } from "../../../lib/metrics";
import { bookingSections } from "../../../lib/booking-sections";

// Bookings: what's coming first, then history.
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useRouter, useFocusEffect, useLocalSearchParams } from "expo-router";
import {useVehiclePreference} from "../../../lib/active-vehicle";
import { bookingSuggestions, dueSoonFor, lastServiceFor } from "../../../lib/booking-ideas";
import { isBookingMissed, vehicleSnapshotLabel, type Booking } from "@autodeck/core";
import { formatDateShort } from "@autodeck/ui";
import { listOwnerKey } from "../../../lib/owner-key";
import { space } from "@autodeck/ui/theme";
import { useAuth } from "../../../hooks/useAuth";
import { listenToMyVehicles } from "../../../lib/vehicle-service";
import { getServiceCatalogue } from "../../../lib/catalogue-service";
import { ServicePhoto } from "../../../ui/ServicePhoto";
import type { Service, Vehicle } from "@autodeck/core";
import { getMyBookings } from "../../../lib/booking-service";
import { saveBookingsCopy } from "../../../lib/saved-copy";
import { SavedCopyPanel } from "../../../ui/saved-copy";
import { rememberVisits, visitOwner } from "../../../lib/visit-snapshot";

import { listenToMyJobs, bookingFromJob } from "../../../lib/job-service";
import { VisitCard } from "../../../ui/VisitCard";
import { BookingSuggestions } from "../../../ui/BookingSuggestions";
import { CombosSection } from "../../../ui/CombosSection";
import { CarThumb } from "../../../ui/CarThumb";
import { NextVisitHero } from "../../../ui/NextVisitHero";
import { sceneImagery } from "../../../lib/imagery";
import type { ApprovalRequest, ServiceJob } from "@autodeck/core";
import { listenToApprovalsForJob } from "../../../lib/approval-service";
import { cancelBooking } from "../../../lib/booking-service";
import { getRescheduleEligibility, cancelState, cancelConfirmBody } from "../../../lib/booking-rules";
import { liveJobOf, recentDistinctServices, groupByMonth } from "../../../lib/bookings-view";
import { jobStage, readyIsAhead, quoteLine, liveCardAction } from "../../../ui/job-stage";
import { LiveStageCard } from "../../../ui/LiveStageCard";
import { loadServiceNames, missingNameIds } from "../../../lib/service-names";
import { listenToMyInvoices } from "../../../lib/invoice-service";
import { visitServices, visitTitle, visitAlso } from "../../../lib/visit-services";
import type { Invoice } from "@autodeck/core";
import { glassInner } from "../../../lib/glass";
import { HeroImage, Button, CanvasTitle, Chip, Kicker, Loading, Notice, PageHeader, Pane, Screen, SectionTitle, T, rupees } from "../../../ui/kit";

const STATUS: Record<Booking["status"], { label: string; tone: "accent" | "premium" | "neutral" | "danger" }> = {
  PENDING: { label: "Pending", tone: "accent" },
  CONFIRMED: { label: "Confirmed", tone: "premium" },
  ACTIVE: { label: "In the studio", tone: "accent" },
  COMPLETED: { label: "Done", tone: "neutral" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
  EXPIRED: { label: "Expired", tone: "neutral" },
};

export default function BookingsScreen() {
  const router = useRouter();
  const {estimateId}=useLocalSearchParams<{estimateId?:string}>();
  const auth = useAuth();
  const ownerKey=listOwnerKey(auth);const owner=auth.status==="ready"&&ownerKey?`${auth.claims.tenantId}:${auth.user.uid}:${ownerKey.key}`:null;const ownerRef=useRef(owner);ownerRef.current=owner;
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState(false);
  const [walkIns, setWalkIns] = useState<Booking[]>([]);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  // A failed or stalled jobs read is not "nothing booked": the screen says it could not load instead.
  const [jobsError, setJobsError] = useState(false);
  // Until the first jobs read settles, an empty pane would be a guess, not a fact.
  const [jobsReady, setJobsReady] = useState(false);
  const jobsRetry = useRef<(() => void) | null>(null);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  // One page, newest first: live now, upcoming, then a few past visits with the rest one tap away.
  const [allPast, setAllPast] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const cancelLock=useRef(false),loadVersion=useRef(0);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cars, setCars] = useState<Record<string, Vehicle>>({});
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [extraNames, setExtraNames] = useState<Record<string, string>>({});
  const [svcs, setSvcs] = useState<Record<string, Service>>({});
  const preferredId=useVehiclePreference(ownerKey?.key??null,auth.status==="ready"?auth.claims.tenantId:null);
  const activeId=preferredId&&cars[preferredId]?preferredId:null;
  useEffect(() => {
    loadVersion.current++;cancelLock.current=false;setCancelBusy(false);setCars({});setJobs([]);setJobsError(false);setJobsReady(false);setWalkIns([]);setInvoices([]);setSvcs({});setExtraNames({});setConfirmCancel(false);setCancelError(null);setAllPast(false);setBookings(null);if (auth.status !== "ready" || !ownerKey) return;let alive=true;
    const un = listenToMyVehicles(ownerKey.key, auth.claims.tenantId, (vs) => {if(alive)setCars(Object.fromEntries(vs.map((v) => [v.id, v])))}, () => {});
    const unJobs = listenToMyJobs(auth.claims.tenantId, ownerKey.key, (js) => { if(!alive)return;rememberVisits(visitOwner(auth.claims.tenantId,ownerKey.key),{jobs:js});setJobsError(false);setJobsReady(true);setJobs(js); setWalkIns(js.filter((j) => !j.bookingId).map(bookingFromJob)); }, () => { if (alive) setJobsError(true); });
    jobsRetry.current = (unJobs as unknown as { retry?: () => void }).retry ?? null;
    const unInv = listenToMyInvoices(auth.claims.tenantId, ownerKey.key, v=>{if(alive)setInvoices(v)}, () => {});
    getServiceCatalogue().then((l) => {if(alive)setSvcs(Object.fromEntries(l.map((x) => [x.id, x])))}).catch(() => {});
    return () => { alive=false;un(); unJobs(); jobsRetry.current=null; unInv(); };
  }, [owner]);

  const liveJob = liveJobOf(jobs);
  const sharedVisit=useSharedVisit(liveJob);
  const sharedProgress=sharedVisit?.data?.status==='grouped'?visitProgress(sharedVisit.data):null;
  const liveJobId = liveJob?.id ?? null;
  useEffect(() => {
    setApprovals([]);
    if (auth.status !== "ready" || !ownerKey || !liveJobId) return;
    let alive=true;const stop=listenToApprovalsForJob(liveJobId, auth.claims.tenantId, ownerKey.key, v=>{if(alive)setApprovals(v)}, () => {});return()=>{alive=false;stop()};
  }, [owner, liveJobId]);

  const load = useCallback(async () => {
    if (auth.status !== "ready" || !ownerKey) return;
    const scope=owner,version=++loadVersion.current;setError(false);
    try {
      const rows=await getMyBookings(ownerKey.key, auth.claims.tenantId);if(ownerRef.current===scope&&loadVersion.current===version){rememberVisits(visitOwner(auth.claims.tenantId,ownerKey.key),{bookings:rows});setBookings(rows);}
    } catch {
      if(ownerRef.current===scope&&loadVersion.current===version)setError(true);
    }
  }, [owner]);

  // The customer's own estimates live with this screen so the tab that owns them,
  // and the empty states underneath, stay honest.
  const estimates=useVisitEstimates(owner,auth.status==="ready"?auth.customerDocId:null,typeof estimateId==="string"?estimateId:null,()=>void load());

  // Keep what the list shows on the phone, so it can still be read without internet.
  useEffect(() => {
    if (!owner || bookings === null) return;
    const names = { ...Object.fromEntries(Object.values(svcs).map((x) => [x.id, x.name])), ...extraNames };
    void saveBookingsCopy(owner, bookings, (b) => visitTitle(visitServices(b, undefined, names)), (b) => vehicleSnapshotLabel(cars[b.vehicleId] ?? b.vehicleSnapshot) || "Car");
  }, [owner, bookings, svcs, extraNames, cars]);

  // Tabs stay mounted: reload every time the screen gains focus so a fresh booking shows up.
  useFocusEffect(
    useCallback(() => {
      if (auth.status === "ready") void load();
    }, [auth.status, load]),
  );

  useEffect(() => {
    const knownNow = Object.fromEntries(Object.values(svcs).map((x) => [x.id, x.name]));
    const ids = missingNameIds([...(bookings ?? []), ...walkIns].map((b) => b.serviceId), knownNow);
    if (ids.length === 0) return;
    let alive = true;
    void loadServiceNames(ids).then((m) => { if (alive && Object.keys(m).length) setExtraNames((p) => ({ ...p, ...m })); });
    return () => { alive = false; };
  }, [bookings, walkIns, svcs]);

  if(auth.status==="loading")return <Loading label="Checking your account" />;
  if(auth.status!=="ready")return <Screen><Notice title="Sign in to view your bookings" body="Your account session could not be verified." action={<Button label="Sign in" onPress={()=>router.push("/login")} />} /></Screen>;
  if(!auth.customerDocId)return <Screen header={<PageHeader title="Bookings" />}><Notice title={auth.claims.role!=="customer"?"Bookings use a customer account":"Customer profile could not be verified"} body={auth.claims.role!=="customer"?"You are signed in with a staff or admin account. You can browse services here, but customer bookings need a customer account. Your staff access has not changed.":"We could not verify the customer profile linked to this sign-in. Your bookings have not been changed. Return to your account and try signing in again, or contact the studio."} action={<Button label="Go to your account" onPress={()=>router.navigate("/(tabs)/profile")} />} /><Button label="Browse services" kind="quiet" onPress={()=>router.navigate("/(tabs)/catalogue")} /></Screen>;
  if (!bookings && !error) return <Loading label="Loading bookings" />;
  const all = [...(bookings ?? []), ...walkIns];
  const { inStudio, upcoming, past } = bookingSections(all);
  const known = { ...Object.fromEntries(Object.values(svcs).map((x) => [x.id, x.name])), ...extraNames };
  const estimateCar = (id: string): string => { const c = cars[id]; return (c ? [c.make, c.model].filter(Boolean).join(" ") : "") || "Your car"; };
  // A booking snapshot can hold null make/model (incomplete car record): never print "null", fall back to "Car".
  const carName = (c: Parameters<typeof vehicleSnapshotLabel>[0]): string => vehicleSnapshotLabel(c) || "Car";
  const nameOf = (b: Booking): string[] => visitServices(b, invoices.find((i) => i.jobId === b.id || i.bookingId === b.id), known);

  const list = (items: Booking[]) => (
    <View style={{ gap: 12 }}>
      {items.map((b) => {
        const car = cars[b.vehicleId] ?? (b.vehicleSnapshot ? { ...b.vehicleSnapshot, photoUrl: null, category: b.vehicleCategory } : undefined);
        const missed = isBookingMissed(b);
        return (
          <VisitCard key={b.id} onPress={() => router.push(`/(tabs)/bookings/${b.id}`)} photo={car?.photoUrl || !svcs[b.serviceId] ? <CarThumb car={car} height={64} width={64} radius={0} /> : <ServicePhoto service={svcs[b.serviceId]!} height={64} width={64} />} title={visitTitle(nameOf(b))} car={[carName(car), visitAlso(nameOf(b))].filter(Boolean).join(" \u00b7 ")} when={`${formatDateShort(b.scheduledDate)} \u00b7 ${b.scheduledTime}`} price={rupees(b.totalAmount)} chip={<Chip label={missed ? "Missed" : (b.status === "PENDING" && b.payMode === "online" ? "Pending payment" : STATUS[b.status].label)} tone={missed ? "danger" : STATUS[b.status].tone} />} />
        );
      })}
    </View>
  );

  const liveBooking = liveJob ? all.find((b) => b.id === (liveJob.bookingId ?? liveJob.id)) : undefined;
  const liveQuote = liveBooking?.priceOnRequest ? liveBooking.quoteStatus : undefined;
  const stage = liveJob ? liveJob.visitId?sharedProgress?{...jobStage(sharedProgress.status)!,headline:sharedProgress.headline,line:quoteLine(liveQuote)??sharedProgress.line}:null:jobStage(liveJob.status, false, liveQuote) : null;
  const readyText = !liveJob?.visitId && liveBooking && stage && stage.index < 3 && readyIsAhead(liveBooking.estimatedEndDate, liveBooking.estimatedEndTime) ? `${formatDateShort(liveBooking.estimatedEndDate)}, ${liveBooking.estimatedEndTime}` : null;
  const pending = approvals.filter((a) => a.status === "pending");
  const liveNow = !!liveJob || pending.length > 0 || estimates.live.length > 0 || !!estimates.lapsed;
  const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const next = upcoming[0];
  const nextCar = next ? cars[next.vehicleId] ?? (next.vehicleSnapshot ? { ...next.vehicleSnapshot, photoUrl: null, category: next.vehicleCategory } : undefined) : undefined;
  const nextElig = next ? getRescheduleEligibility(next, svcs[next.serviceId]?.category) : null;
  const nextCancel = next ? cancelState(next, Date.now(), svcs[next.serviceId]?.category) : null;
  const rebook = recentDistinctServices(all, 3).filter((b) => svcs[b.serviceId] && !svcs[b.serviceId]!.priceOnRequest);
  // Ideas for the empty page: only from this car's real history and the live catalogue. A block with no data is not drawn.
  const carList = Object.values(cars);
  const selCar = carList.find((c) => c.id === activeId) ?? carList[0] ?? null;
  const lastId = lastServiceFor(all, selCar?.id ?? null);
  const lastSvc = lastId ? svcs[lastId] : undefined;
  const due = dueSoonFor(jobs as never, selCar?.id ?? null, svcs, Date.now());
  const suggestions = bookingSuggestions(lastSvc, due);
  const doCancel = async () => {
    if (!next||cancelLock.current) return;const scope=owner;cancelLock.current=true;
    setCancelBusy(true);
    setCancelError(null);
    try {
      await cancelBooking(next.id, "Cancelled by customer");
      if(ownerRef.current!==scope)return;setConfirmCancel(false);
      await load();
    } catch (err) {
      if(ownerRef.current===scope)setCancelError(cancellationErrorMessage(err));
    } finally {
      if(ownerRef.current===scope){cancelLock.current=false;setCancelBusy(false);}
    }
  };

  // One useful line beside the name: the car in the studio, else the next visit, else what is behind them.
  const bookingsLine = error || jobsError || bookings === null || !jobsReady ? "" : liveJob ? "Your car is with us now" : next ? `Next visit ${formatDateShort(next.scheduledDate)}, ${next.scheduledTime}` : past.length > 0 ? `${past.length} past ${past.length === 1 ? "visit" : "visits"}` : "No visits yet";
  return (
    <Screen tab appBar="Bookings" header={<TabHead mark={<DateLeaf date={next?.scheduledDate ?? todayIst} />} title="Bookings" sub={bookingsLine} live={!!liveJob} />}>
      {!error && jobsReady && !jobsError && !liveJob && !next && bookings !== null ? <PageScene scene="bookings" title="Nothing booked" sub="Pick a service and a time." action={{ label: "Book now", onPress: () => router.navigate("/(tabs)/catalogue") }} /> : null}
      <View style={{ gap: metrics.tabGap }}>
      {error ? <Notice title="Can't load bookings" body="Check your connection and try again." action={<Button kind="quiet" icon="refresh" label="Try again" onPress={() => void load()} />} /> : null}
      {error && bookings === null && owner ? <SavedCopyPanel owner={owner} /> : null}
      {jobsError ? <Notice title="Can't load your visits" body="Check your connection and try again." action={<Button kind="quiet" icon="refresh" label="Try again" onPress={() => jobsRetry.current?.()} />} /> : null}

      {liveNow ? <View testID="bookings-live" style={{ gap: space.line }}>
      <SectionTitle>Live now</SectionTitle>
      <VisitEstimatesSection est={estimates} vehicleLabel={estimateCar} />

      {liveJob?.visitId&&!stage?<Pane pad="inset"><T role="heading">{sharedVisit?.error?"Visit unavailable":"Checking visit…"}</T></Pane>:null}
      {liveJob && stage ? (
        <LiveStageCard stage={stage} readyText={liveQuote === "requested" || liveQuote === "quoted" ? null : readyText} actionLabel={liveCardAction(liveQuote)} onAction={() => router.push(`/(tabs)/bookings/${liveJob.bookingId ?? liveJob.id}`)} />
      ) : null}

      {pending.length > 0 ? (
        <View style={{ gap: space.line }}>
          <SectionTitle>Waiting for your OK</SectionTitle>
          {pending.map((a) => (
            <VisitCard key={a.id} onPress={() => router.push(`/(tabs)/approvals/${a.id}`)} photo={<View style={{ flex: 1, backgroundColor: glassInner.backgroundColor }} />} title={a.serviceName} car={a.reason} when="Review and decide" price={a.priceImpact ? `+${rupees(a.priceImpact)}` : ""} chip={<Chip label="Needs your OK" tone="accent" />} />
          ))}
        </View>
      ) : null}
      </View> : null}

      {next || liveJob ? <View testID="bookings-upcoming" style={{ gap: space.line }}>
      <SectionTitle>Upcoming</SectionTitle>
      {next ? (
        <View style={{ gap: space.line }}>
          <NextVisitHero date={next.scheduledDate} today={todayIst} time={next.scheduledTime} title={visitTitle(nameOf(next))} car={carName(nextCar)} status={isBookingMissed(next) ? "Missed" : (next.status === "PENDING" && next.payMode === "online" ? "Pending payment" : STATUS[next.status].label)} onPress={() => router.push(`/(tabs)/bookings/${next.id}`)} trailingAction={(nextElig?.eligible || (nextCancel?.canCancel && !confirmCancel)) ? (
            // Labelled actions on the status row: no lone icons, no empty row underneath.
            <View style={{ flexDirection: "row", gap: 8 }}>
              {nextElig?.eligible ? <Button kind="quiet" label="Reschedule" onPress={() => router.push({ pathname: "/(tabs)/bookings/reschedule", params: { bookingId: next.id } })} /> : null}
              {nextCancel?.canCancel && !confirmCancel ? <Button kind="quiet" label="Cancel" testID="next-visit-cancel" onPress={() => setConfirmCancel(true)} /> : null}
            </View>) : null}>
          </NextVisitHero>
          {nextElig && !nextElig.eligible && nextElig.reason ? <T role="caption" tone="tertiary">{nextElig.reason}</T> : null}
          {confirmCancel ? (
            <Notice
              title="Cancel this booking?"
              body={nextCancel ? cancelConfirmBody(nextCancel, !next.membershipWashUsed && next.settlementKind !== "membership_covered" && (next.paymentStatus === "paid" || next.paymentStatus === "partial")) : ""}
              action={
                <View style={{ gap: space.breath }}>
                  <Button label="Hold to cancel booking" hold kind="danger" busy={cancelBusy} onPress={() => void doCancel()} />
                  <Button label="Keep it" kind="quiet" onPress={() => setConfirmCancel(false)} />
                </View>
              }
            />
          ) : null}
          {cancelError ? <Notice title="Cancellation not confirmed" body={cancelError} /> : null}
          {upcoming.length > 1 ? <View style={{ gap: space.line }}><SectionTitle>Also coming up</SectionTitle>{list(upcoming.slice(1))}</View> : null}
        </View>
      ) : null}

      {!error && jobsReady && !jobsError && !next && liveJob ? (
        <StatePanel compact icon="bookings" title="Nothing booked" body="Choose a service." action={<Button label="Book now" onPress={() => router.navigate("/(tabs)/catalogue")} />} />
      ) : null}
      </View> : null}

      {!error && jobsReady && !jobsError && !next && selCar ? <BookingSuggestions vehicle={selCar} suggestions={suggestions} onChooseTime={(serviceId,vehicleId)=>router.push({pathname:"/(tabs)/book/[serviceId]",params:{serviceId,vehicleId}})} /> : null}

      {!error && jobsReady && !jobsError && !next ? <CombosSection catalogue={Object.values(svcs)} onBook={(id) => router.push(`/(tabs)/book/${id}`)} /> : null}

      {!!next && rebook.length > 0 ? (
        <View style={{ gap: space.line }}>
          <SectionTitle>Book again</SectionTitle>
          {rebook.map((b) => {
            const sv = svcs[b.serviceId]!;
            return (
              <VisitCard key={sv.id} onPress={() => router.push(`/(tabs)/book/${sv.id}`)} photo={<ServicePhoto service={sv} height={64} />} title={sv.name.replace(/^Kovalent\s+/i, "")} car="Pick a time, then review" when="" price="" chip={<Chip label="Book again" tone="accent" />} />
            );
          })}
        </View>
      ) : null}

      {past.length > 0 ? (
        <View testID="bookings-past" style={{ gap: space.line }}>
          <SectionTitle>Past visits</SectionTitle>
          {allPast
            ? groupByMonth(past).map((g) => <View key={g.key} style={{ gap: space.line }}><T role="label" tone="secondary">{g.label.toUpperCase()}</T>{list(g.items)}</View>)
            : list(past.slice(0, 3))}
          {past.length > 3 ? <Button kind="quiet" label={allPast ? "Show fewer" : `See all ${past.length} past visits`} onPress={() => setAllPast(!allPast)} /> : null}
        </View>
      ) : null}
      </View>
    </Screen>
  );
}
