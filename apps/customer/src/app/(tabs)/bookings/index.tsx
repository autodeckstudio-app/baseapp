import { OwnerCover, OwnerAction } from "../../../ui/OwnerCover";
import { TabPills } from "../../../ui/TabPills";
import { ScenePhoto } from "../../../ui/stage";
import { workShot } from "../../../lib/car-shots";
import { orderWords } from "../../../lib/order-words";
import { clockTime } from "../../../lib/clock";
import {VisitEstimatesSection} from '../../../ui/VisitEstimatesSection';
import {useVisitEstimates} from '../../../hooks/useVisitEstimates';
import {useSharedVisit} from '../../../hooks/useSharedVisit';
import {visitProgress} from '@autodeck/core';
import { cancellationErrorMessage } from "../../../lib/cancellation-error";
import { bookingSections } from "../../../lib/booking-sections";

// Bookings: what's coming first, then history.
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useRouter, useFocusEffect, useLocalSearchParams } from "expo-router";
import {useVehiclePreference} from "../../../lib/active-vehicle";
import { bookingSuggestions, dueSoonFor, lastServiceFor } from "../../../lib/booking-ideas";
import { withUsWords } from "../../../ui/EveningBefore";
import { carLook, bookingCode, isBookingMissed, needsNewTime, vehicleSnapshotLabel, type Booking } from "@autodeck/core";
import { formatDateShort } from "@autodeck/ui";
import { listOwnerKey } from "../../../lib/owner-key";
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
import { BookingSuggestions } from "../../../ui/BookingSuggestions";
import { CombosSection } from "../../../ui/CombosSection";
import { CarThumb } from "../../../ui/CarThumb";
import type { ApprovalRequest, ServiceJob } from "@autodeck/core";
import { listenToApprovalsForJob } from "../../../lib/approval-service";
import { cancelBooking } from "../../../lib/booking-service";
import { CancelBooking } from "../../../ui/CancelBooking";
import { getRescheduleEligibility, cancelState } from "../../../lib/booking-rules";
import { liveJobOf, recentDistinctServices, groupByMonth } from "../../../lib/bookings-view";
import { dryingStage, jobStage, readyIsAhead, quoteLine } from "../../../ui/job-stage";
import { loadServiceNames, missingNameIds } from "../../../lib/service-names";
import { listenToMyInvoices } from "../../../lib/invoice-service";
import { visitServices, visitTitle, visitAlso } from "../../../lib/visit-services";
import type { Invoice } from "@autodeck/core";
import { Button, Loading, Notice, PageHeader, Screen, T, rupees } from "../../../ui/kit";
import { MoreLine, Panel, PanelRow, Section, Ticket } from "../../../ui/floor";
import { carCut, useSharedPictures } from "../../../ui/car-cut";
import { VisitScene } from "../../../ui/VisitScene";
import { PAY_TO_KEEP, dayWords, waitsForPay } from "../../../lib/home-stage";
import { lightReached, minutesLeft } from "../../../lib/visit-stage";

const STATUS: Record<Booking["status"], string> = { PENDING: "Waiting", CONFIRMED: "Confirmed", ACTIVE: "In the studio", COMPLETED: "Done", CANCELLED: "Cancelled", EXPIRED: "Expired" };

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
  const [visitMode, setVisitMode] = useState<"upcoming" | "past">("upcoming");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const cancelLock=useRef(false),loadVersion=useRef(0);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cars, setCars] = useState<Record<string, Vehicle>>({});
  useSharedPictures(Object.values(cars));
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [extraNames, setExtraNames] = useState<Record<string, string>>({});
  const [svcs, setSvcs] = useState<Record<string, Service>>({});
  const preferredId=useVehiclePreference(ownerKey?.key??null,auth.status==="ready"?auth.claims.tenantId:null);
  const activeId=preferredId&&cars[preferredId]?preferredId:null;
  useEffect(() => {
    setVisitMode("upcoming");loadVersion.current++;cancelLock.current=false;setCancelBusy(false);setCars({});setJobs([]);setJobsError(false);setJobsReady(false);setWalkIns([]);setInvoices([]);setSvcs({});setExtraNames({});setConfirmCancel(false);setCancelError(null);setAllPast(false);setBookings(null);if (auth.status !== "ready" || !ownerKey) return;let alive=true;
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

  if(auth.status==="loading")return <Loading tab label="Checking your account" />;
  if(auth.status!=="ready")return <Screen><Notice title="Sign in to view your bookings" body="Your account session could not be verified." action={<Button label="Sign in" onPress={()=>router.push("/login")} />} /></Screen>;
  if(!auth.customerDocId)return <Screen header={<PageHeader title="Bookings" />}><Notice title={auth.claims.role!=="customer"?"Bookings use a customer account":"Customer profile could not be verified"} body={auth.claims.role!=="customer"?"You are signed in with a staff or admin account. You can browse services here, but customer bookings need a customer account. Your staff access has not changed.":"We could not verify the customer profile linked to this sign-in. Your bookings have not been changed. Return to your account and try signing in again, or contact the studio."} action={<Button label="Go to your account" onPress={()=>router.navigate("/(tabs)/profile")} />} /><Button label="Browse services" kind="quiet" onPress={()=>router.navigate("/(tabs)/catalogue")} /></Screen>;
  if (!bookings && !error) return <Loading tab label="Loading bookings" />;
  const all = [...(bookings ?? []), ...walkIns];
  const { inStudio, upcoming, past } = bookingSections(all);
  const known = { ...Object.fromEntries(Object.values(svcs).map((x) => [x.id, x.name])), ...extraNames };
  const estimateCar = (id: string): string => { const c = cars[id]; return (c ? [c.make, c.model].filter(Boolean).join(" ") : "") || "Your car"; };
  // A booking snapshot can hold null make/model (incomplete car record): never print "null", fall back to "Car".
  const carName = (c: Parameters<typeof vehicleSnapshotLabel>[0]): string => vehicleSnapshotLabel(c) || "Car";
  const nameOf = (b: Booking): string[] => visitServices(b, invoices.find((i) => i.jobId === b.id || i.bookingId === b.id), known);

  const carList = Object.values(cars);
  const dayAndTime = (b: Booking) => `${formatDateShort(b.scheduledDate)}, ${clockTime(b.scheduledTime)}`;
  const list = (items: Booking[]) => <Panel>
    {items.map((b) => {
      const car = cars[b.vehicleId] ?? (b.vehicleSnapshot ? { ...b.vehicleSnapshot, photoUrl: null, category: b.vehicleCategory } : undefined);
      const ordered = orderWords(b), waits = needsNewTime(b), missed = isBookingMissed(b), svc = svcs[b.serviceId];
      // The car's own bill counts work agreed to during the visit; the booking keeps the first price.
      const word = ordered ? ordered.word : missed ? "Missed" : waits ? "Pick a time" : b.status === "COMPLETED" ? rupees(jobs.find((j) => j.bookingId === b.id)?.totalAmount ?? b.totalAmount) : b.status === "PENDING" && b.payMode === "online" ? "Pay to confirm" : STATUS[b.status];
      return <PanelRow key={b.id} testID="visit-row" onPress={() => router.push(`/(tabs)/bookings/${b.id}`)} mark={<View style={{ width: 40, height: 40, borderRadius: 11, overflow: "hidden" }}>{svc ? <ServicePhoto service={svc} height={40} width={40} /> : <CarThumb car={car} height={40} width={40} radius={0} />}</View>}
        title={visitTitle(nameOf(b))} sub={[ordered ? ordered.title : waits ? (b.checkOf ? "Free check, nothing to pay" : "Kept for you") : dayAndTime(b), visitAlso(nameOf(b)), carList.length > 1 || !cars[b.vehicleId] ? carName(car) : null].filter(Boolean).join(", ")} {...(missed || b.status !== "COMPLETED" ? { word } : { value: word })} />;
    })}
  </Panel>;

  const liveBooking = liveJob ? all.find((b) => b.id === (liveJob.bookingId ?? liveJob.id)) : undefined;
  const liveQuote = liveBooking?.priceOnRequest ? liveBooking.quoteStatus : undefined;
  const stage = liveJob ? liveJob.visitId?sharedProgress?{...jobStage(sharedProgress.status)!,headline:sharedProgress.headline,line:quoteLine(liveQuote)??sharedProgress.line}:null:dryingStage(jobStage(liveJob.status, false, liveQuote), liveJob) : null;
  const stay = liveJob?.visitId ? null : liveJob?.stay ?? liveBooking?.stay ?? null;
  const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const readyText = stay && stage && stage.index < 3 ? `Goes home ${dayWords(stay.until, todayIst)}` : !liveJob?.visitId && liveBooking && stage && stage.index < 3 && readyIsAhead(liveBooking.estimatedEndDate, liveBooking.estimatedEndTime) ? `Ready ${formatDateShort(liveBooking.estimatedEndDate)}, ${clockTime(liveBooking.estimatedEndTime)}` : null;
  const pending = approvals.filter((a) => a.status === "pending");
  const next = upcoming[0];
  const nextCar = next ? cars[next.vehicleId] ?? (next.vehicleSnapshot ? { ...next.vehicleSnapshot, photoUrl: null, category: next.vehicleCategory } : undefined) : undefined;
  const nextElig = next ? getRescheduleEligibility(next, svcs[next.serviceId]?.category) : null;
  const nextCancel = next ? cancelState(next, Date.now(), svcs[next.serviceId]?.category) : null;
  const rebook = recentDistinctServices(all, 3).filter((b) => svcs[b.serviceId] && !svcs[b.serviceId]!.priceOnRequest);
  // Ideas for the empty page: only from this car's real history and the live catalogue. A block with no data is not drawn.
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

  const openVisit = (id: string) => router.push(`/(tabs)/bookings/${id}`);
  const failed = error || jobsError;
  const nothing = !failed && jobsReady && bookings !== null && !liveJob && !next;
  const done = sharedProgress ? sharedProgress.status === "READY_FOR_DELIVERY" : !liveJob?.visitId && liveJob?.status === "READY_FOR_DELIVERY";
  const liveId = liveJob ? liveJob.bookingId ?? liveJob.id : null;
  const minutes = liveJob && !liveJob.visitId && !done && !stay ? minutesLeft(liveJob.estimatedEndAt) : null;
  const stageCar = liveJob ? cars[liveJob.vehicleId] ?? liveBooking?.vehicleSnapshot : next ? cars[next.vehicleId] ?? next.vehicleSnapshot : selCar;
  const nextOrder = next ? orderWords(next) : null;
  const nextWaits = !!next && !nextOrder && needsNewTime(next);
  const nextMissed = !!next && isBookingMissed(next);
  // One scene for the page: the car in the studio wins, then the next visit, then nothing booked.
  const words: Pick<Parameters<typeof VisitScene>[0], "picture" | "title" | "sub" | "main" | "other" | "big" | "step" | "reached"> =
    liveJob && !stage ? { picture: "live", title: sharedVisit?.error ? "Visit unavailable" : "Checking visit…", main: { label: "Open it", onPress: () => openVisit(liveId!) } }
    : liveJob && stage && done ? { picture: "covered", title: "It is ready", main: { label: "Unveil it", onPress: () => openVisit(liveId!) } }
    : liveJob && stage && liveQuote === "quoted" ? { picture: "live", title: "Your price is ready", sub: "We start only after your yes.", step: stage.index, reached: lightReached(sharedProgress?.status ?? liveJob.status), main: { label: "See it", onPress: () => openVisit(liveId!) } }
    : liveJob && stage ? { picture: "live", title: minutes ? `${minutes} min to go` : stage.headline, big: !!minutes, sub: minutes ? stage.headline : liveQuote === "requested" || liveQuote === "quoted" ? stage.line : readyText ?? stage.line, step: stage.index, reached: lightReached(sharedProgress?.status ?? liveJob.status), main: { label: "Watch it", icon: "watch", onPress: () => openVisit(liveId!) }, other: { label: "Message us", icon: "chat", onPress: () => router.navigate("/(tabs)/messages") } }
    : next && nextOrder ? { picture: "booked", title: nextOrder.title, sub: nextOrder.sub, main: nextOrder.canPick ? { label: "Pick a time", icon: "clock", onPress: () => router.push({ pathname: "/(tabs)/bookings/reschedule", params: { bookingId: next.id } }) } : { label: next.status === "PENDING" ? "Pay to order" : "See your order", onPress: () => openVisit(next.id) } }
    : next && nextWaits ? { picture: "booked", title: next.checkOf ? "Pick a time" : "Pick a new time", sub: next.checkOf ? "Your free check, nothing to pay" : next.movedByUs ? "We could not take your car that day" : `${visitTitle(nameOf(next))} is kept for you`, main: nextElig?.eligible ? { label: "Pick a time", icon: "clock", onPress: () => router.push({ pathname: "/(tabs)/bookings/reschedule", params: { bookingId: next.id } }) } : { label: "See the visit", icon: "bookings", onPress: () => openVisit(next.id) } }
    : next?.droppedOffAt ? { picture: "booked", ...withUsWords(next, todayIst), main: { label: "See the visit", icon: "bookings", onPress: () => openVisit(next.id) } }
    : next ? { picture: "booked", title: nextMissed ? "You missed this one" : waitsForPay(next) ? PAY_TO_KEEP : next.status === "PENDING" ? "Not confirmed yet" : `See you ${dayWords(next.scheduledDate, todayIst)}`, sub: [clockTime(next.scheduledTime), visitTitle(nameOf(next))].join(", "), main: waitsForPay(next) ? { label: "Pay now", onPress: () => openVisit(next.id) } : { label: "See the visit", icon: "bookings", onPress: () => openVisit(next.id) }, other: nextElig?.eligible ? { label: "Change the time", icon: "clock", onPress: () => router.push({ pathname: "/(tabs)/bookings/reschedule", params: { bookingId: next.id } }) } : null }
    : nothing ? { picture: "none", title: "Nothing booked", main: { label: "Book now", onPress: () => router.navigate("/(tabs)/catalogue") } }
    : { picture: "none", title: failed ? "This did not load" : "Your visits" };
  // Changing the reading order never hides approvals, active work or money due.
  const pastFirst = visitMode === "past" && past.length > 0 && !confirmCancel && !cancelBusy;
  const previous = past.length > 0 ? <View testID="bookings-past" style={{ gap: 16 }}>
        <Section name="Past visits" side={past.length > 3 ? <MoreLine label={allPast ? "Show fewer" : `See all ${past.length}`} spoken={allPast ? "Show fewer past visits" : `See all ${past.length} past visits`} onPress={() => setAllPast(!allPast)} /> : null}>
          {allPast ? groupByMonth(past).map((g) => <View key={g.key} style={{ gap: 8 }}><T role="label" tone="secondary">{g.label}</T>{list(g.items)}</View>) : list(past.slice(0, 3))}
        </Section>
      </View> : null;
  return (
    <Screen tab scene={({ bar, gutter }) => liveJob
      ? <VisitScene testID="bookings-scene" gutter={gutter} bar={bar} look={carLook(stageCar)} cut={carCut(stageCar)} {...words} />
      : <OwnerCover testID="bookings-scene" bar={bar} gutter={gutter} title="Bookings"
          image={<ScenePhoto src={workShot(carLook(stageCar), "wheel")} />} />}>
      {error ? <Notice title="Can't load bookings" body="Check your connection and try again." action={<Button kind="quiet" icon="refresh" label="Try again" onPress={() => void load()} />} /> : null}
      {error && bookings === null && owner ? <SavedCopyPanel owner={owner} /> : null}
      {jobsError ? <Notice title="Can't load your visits" body="Check your connection and try again." action={<Button kind="quiet" icon="refresh" label="Try again" onPress={() => jobsRetry.current?.()} />} /> : null}

      {pending.length > 0 ? <Section name="Needs your yes" testID="bookings-pending">
        <Panel>{pending.map((a) => <PanelRow key={a.id} object="tools" title={a.serviceName} sub={a.priceImpact ? `${rupees(a.priceImpact)} more` : a.reason} word="See" onPress={() => router.push(`/(tabs)/approvals/${a.id}`)} />)}</Panel>
      </Section> : null}
      <VisitEstimatesSection est={estimates} vehicleLabel={estimateCar} />
      {liveId ? <Panel testID="bookings-live">
        <PanelRow object="garage" title={liveBooking ? visitTitle(nameOf(liveBooking)) : "Your visit"} sub={carName(cars[liveJob!.vehicleId] ?? liveBooking?.vehicleSnapshot)} word="Details" onPress={() => openVisit(liveId)} />
      </Panel> : null}

      {past.length > 0 && !confirmCancel && !cancelBusy ? <TabPills<"upcoming" | "past"> still tabs={[{ key: "upcoming", label: "Upcoming" }, { key: "past", label: "Past" }]} value={pastFirst ? "past" : "upcoming"} onChange={setVisitMode} /> : null}
      {pastFirst ? previous : null}
      {!liveJob ? <OwnerAction title={words.title} sub={words.sub} main={words.main} other={words.other} /> : null}
      {next ? <View testID="bookings-upcoming" style={{ gap: 16 }}>
        {liveJob ? <Section name="Coming up">{list([next])}</Section> : !nextMissed && !nextOrder && !nextWaits && next.status === "CONFIRMED" ? <Ticket line="Show this at the studio" code={bookingCode(next.id)} /> : null}
        {!liveJob ? <Panel>
          <PanelRow object="garage" title={carName(nextCar)} sub={nextOrder ? visitTitle(nameOf(next)) : nextWaits ? `Was ${formatDateShort(next.scheduledDate)}` : `${formatDateShort(next.scheduledDate)}, ${clockTime(next.scheduledTime)}`} word={nextOrder ? nextOrder.word : nextMissed ? "Missed" : nextWaits ? "Kept" : next.status === "PENDING" && next.payMode === "online" ? "Pay to confirm" : STATUS[next.status]} onPress={() => openVisit(next.id)} />
          {nextCancel?.canCancel && !confirmCancel ? <PanelRow testID="next-visit-cancel" object="bookings" title={nextOrder ? "Changed your mind?" : "Cannot make it?"} word="Cancel" label={nextOrder ? "Cancel this order" : "Cancel this visit"} onPress={() => setConfirmCancel(true)} /> : null}
        </Panel> : null}
        {nextElig && !nextOrder && !nextElig.eligible && nextElig.reason ? <T role="caption" tone="tertiary">{nextElig.reason}</T> : null}
        {confirmCancel && nextCancel ? <CancelBooking cancel={nextCancel} order={!!orderWords(next)} covered={next.membershipWashUsed || next.settlementKind === "membership_covered" ? "Your Club wash is not charged in money." : next.giftId ? "Your gift stays yours." : null} busy={cancelBusy}
          onCancel={() => void doCancel()} onKeep={() => setConfirmCancel(false)} onMove={nextElig?.eligible ? () => { setConfirmCancel(false); router.push({ pathname: "/(tabs)/bookings/reschedule", params: { bookingId: next.id } }); } : undefined} /> : null}
        {cancelError ? <Notice title="Cancellation not confirmed" body={cancelError} /> : null}
        {upcoming.length > 1 ? <Section name="Also coming up">{list(upcoming.slice(1))}</Section> : null}
      </View> : null}

      {nothing && selCar ? <BookingSuggestions vehicle={selCar} suggestions={suggestions} onChooseTime={(serviceId, vehicleId) => router.push({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId, vehicleId } })} /> : null}
      {nothing ? <CombosSection catalogue={Object.values(svcs)} onBook={(id) => router.push(`/(tabs)/book/${id}`)} /> : null}

      {!!next && rebook.length > 0 ? <Section name="Book again">
        <Panel>{rebook.map((b) => { const sv = svcs[b.serviceId]!; return <PanelRow key={sv.id} mark={<View style={{ width: 40, height: 40, borderRadius: 11, overflow: "hidden" }}><ServicePhoto service={sv} height={40} width={40} /></View>} title={sv.name.replace(/^Kovalent\s+/i, "")} word="Book" onPress={() => router.push(`/(tabs)/book/${sv.id}`)} />; })}</Panel>
      </Section> : null}
      {!pastFirst ? previous : null}
    </Screen>
  );
}
