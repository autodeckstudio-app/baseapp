import { useState, useEffect, useCallback, useRef } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getBookingById, getAvailability, rescheduleBooking, requestBookingReschedule, generateIdempotencyKey, todayIST, type AvailableSlot } from "../../../lib/booking-service";
import { getServiceCatalogue } from "../../../lib/catalogue-service";
import { extraServiceIdsOf, rescheduleEntry, formatStudioLocal } from "../../../lib/booking-rules";
import type { Booking } from "@autodeck/core";
import { rescheduleRule, isBiggerService, intentKey, PREMIUM_REQUEST_CUTOFF_HOURS } from "@autodeck/core";
import { Button, Loading, Notice, Screen, T } from "../../../ui/kit";
import { Facts } from "../../../ui/choices";
import { Dock, DOCK_ROOM } from "../../../ui/Dock";
import { ServiceTimePicker } from "../../../ui/ServiceTimePicker";
import { ObjectHeader } from "../../../ui/ObjectHeader";

export default function RescheduleBookingScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [svcCategory, setSvcCategory] = useState<string | null>(null);
  const [svcLoaded, setSvcLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [pendingSlot, setPendingSlot] = useState<AvailableSlot | null>(null);
  // Exactly-once: the submission key is tied to the selected slot and survives
  // retries and re-renders; picking a different slot mints a new key so the
  // server never sees one key with two payloads (which it rejects as conflict).
  const submitKeyRef = useRef<{ intent: string; key: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [doneLabel, setDoneLabel] = useState<string | null>(null);

  const requestGeneration=useRef(0),slotGeneration=useRef(0),submitLock=useRef(false);const routeRef=useRef(bookingId);routeRef.current=bookingId;
  const loadBooking = useCallback(() => {
    const generation=++requestGeneration.current;submitLock.current=false;setSubmitting(false);slotGeneration.current++;setBooking(null);setSvcCategory(null);setSvcLoaded(false);setSlots([]);setPendingSlot(null);setDoneLabel(null);setActionError(null);submitKeyRef.current=null;setLoadFailed(false);
    if(!bookingId){setLoading(false);setSvcLoaded(true);return;}
    setLoading(true);
    void(async()=>{try{const b=await getBookingById(bookingId);if(generation!==requestGeneration.current)return;setBooking(b);if(b){const all=await getServiceCatalogue();if(generation!==requestGeneration.current)return;setSvcCategory(all.find(x=>x.id===b.serviceId&&x.active)?.category??null)}}catch{if(generation===requestGeneration.current)setLoadFailed(true)}finally{if(generation===requestGeneration.current){setLoading(false);setSvcLoaded(true)}}})();
  },[bookingId]);
  useEffect(()=>{loadBooking();return()=>{requestGeneration.current++;slotGeneration.current++}},[loadBooking]);
  const loadSlots=useCallback(()=>{const generation=++slotGeneration.current;setSlots([]);setPendingSlot(null);setSlotsError(null);if(!booking||!svcCategory){setSlotsLoading(false);return;}
    setSlotsLoading(true);void getAvailability(booking.serviceId,booking.studioId,todayIST(),14,extraServiceIdsOf(booking),booking.id).then(rows=>{if(generation===slotGeneration.current)setSlots(rows.filter(s=>Number.isFinite(Date.parse(s.startAt))&&Date.parse(s.startAt)>Date.now()))}).catch(()=>{if(generation===slotGeneration.current)setSlotsError("Available times could not load. Try again.")}).finally(()=>{if(generation===slotGeneration.current)setSlotsLoading(false)});
  },[booking,svcCategory]);
  useEffect(()=>{loadSlots();return()=>{slotGeneration.current++}},[loadSlots]);
  if(loading)return <Loading label="Opening your booking"/>;
  if(loadFailed||!booking)return <Screen header={<ObjectHeader object="bookings" title="Change the time" />}><Notice title="Booking not found" body="Check your connection and try again." action={<Button kind="quiet" label="Retry" onPress={loadBooking}/>}/></Screen>;
  if(!svcLoaded)return <Loading label="Opening service terms"/>;
  if(!svcCategory)return <Screen header={<ObjectHeader object="bookings" title="Change the time" />}><Notice title="Service terms unavailable" body="This service's current reschedule terms could not be verified. Refresh before choosing a new time." action={<Button kind="quiet" label="Retry" onPress={loadBooking}/>}/></Screen>;

  // Premium (pay-at-studio) bookings use the request-and-approve flow (item 6,
  // PREVIEW): the customer sends a request and the studio confirms. The callable
  // enforces the one-request and >=24h rules authoritatively.
  const entry = rescheduleEntry(booking, svcCategory);
  const keptOne = entry.mode === "new-time";
  const isPremiumRequest = entry.mode !== "today" && !keptOne && isBiggerService(svcCategory);
  const unsupportedVisit = Boolean(booking.visitId) || (booking.lines?.length ?? 0) > 1;
  const rule = rescheduleRule(svcCategory);
  const hoursUntil = (new Date(booking.scheduledAt).getTime() - Date.now()) / 3600000;
  // Later today: the visit's own day until closing, for every service. Other days follow the ordinary rules.
  const today = entry.mode === "today" ? entry.date : null;
  const shown = today ? slots.filter((s) => s.date === today && Date.parse(s.startAt) > Date.parse(booking.scheduledAt)) : slots;
  const eligible = !!today || keptOne ||
    booking.status === "CONFIRMED" && !unsupportedVisit &&
    (isPremiumRequest
      ? entry.mode === "request" && hoursUntil >= PREMIUM_REQUEST_CUTOFF_HOURS
      : (booking.rescheduleCount < rule.maxCount && hoursUntil >= rule.cutoffHours));

  if (!eligible) {
    return (
      <Screen header={<ObjectHeader object="bookings" title="Change the time" />}>
        <Notice
          title={entry.mode === "request-pending" ? `You asked for ${formatStudioLocal(entry.requestedDate,entry.requestedTime)}` : entry.mode === "request-used" ? "You already asked once" : unsupportedVisit ? "We move this visit for you" : "We change this one for you"}
          body={entry.mode === "request-pending" ? "Your booking stays as it is until the studio says yes." : unsupportedVisit ? "Call or write to us, so all its services stay together. Nothing has changed yet." : "Call or write to us for a new time. Nothing has changed yet."}
          action={entry.mode === "request-pending" ? undefined : <Button kind="quiet" label="Message us" onPress={() => router.navigate("/(tabs)/messages")} />}
        />
      </Screen>
    );
  }

  const currentScheduledAt = new Date(booking.scheduledAt);
  const formatSlot = (d: Date) =>
    d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  const currentDisplay = formatSlot(currentScheduledAt);

  async function handleConfirm() {
    if (!booking || !pendingSlot || submitting||submitLock.current||routeRef.current!==bookingId) return;
    const scope=bookingId,generation=requestGeneration.current;const current=()=>routeRef.current===scope&&requestGeneration.current===generation;submitLock.current=true;
    const newDisplay = formatSlot(new Date(pendingSlot.startAt));
    setSubmitting(true);
    setActionError(null);
    try {
      submitKeyRef.current = intentKey(submitKeyRef.current, pendingSlot.startAt, generateIdempotencyKey);
      const submitKey = submitKeyRef.current.key;
      if (isPremiumRequest) {
        await requestBookingReschedule(booking.id, pendingSlot.date, pendingSlot.startTime, submitKey);
        if(current())setDoneLabel(`REQUESTED:${newDisplay}`);
      } else {
        await rescheduleBooking(booking.id, pendingSlot.date, pendingSlot.startTime, submitKey);
        if(current())setDoneLabel(newDisplay);
      }
      if(current())submitKeyRef.current = null;
    } catch (err) {
      if(!current())return;
      loadBooking();
      setActionError("Your time change was not confirmed. Refresh the booking before trying again.");
    } finally {
      if(current()){submitLock.current=false;setSubmitting(false);}
    }
  }

  if (doneLabel) {
    const requested = doneLabel.startsWith("REQUESTED:");
    const when = requested ? doneLabel.slice("REQUESTED:".length) : doneLabel;
    return (
      <Screen header={<ObjectHeader object="bookings" title="Change the time" />}>
        <Notice
          title={requested ? "Reschedule request sent" : "Booking rescheduled"}
          facts={requested
            ? [{label:'Requested time',text:when},{label:'Current booking',text:'Stays at its current time until the studio confirms.'},{label:'Request limit',text:'One request per booking.'}]
            : [{label:'New booking time',text:when}]}
          action={<Button label="Done" onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/bookings")} />}
        />
      </Screen>
    );
  }

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/bookings"));
  return (
    <Screen header={<ObjectHeader object="bookings" title={today ? "Later today" : "Pick a new time"} sub={keptOne ? `Was ${currentDisplay}` : `Now ${currentDisplay}`} />} bottomClearance={DOCK_ROOM}
      dock={<Dock price={null} sub={pendingSlot ? formatSlot(new Date(pendingSlot.startAt)) : today ? "Pick a time" : "Pick a day and a time"} other={{ label: "Keep it", onPress: leave, disabled: submitting }} main={{ label: isPremiumRequest ? "Send request" : "Confirm new time", busy: submitting, disabled: !pendingSlot, onPress: () => void handleConfirm() }} />}>
      {actionError ? <Notice title="Not changed" body={actionError} /> : null}
      {slotsLoading ? <Loading label="Checking the studio's calendar" />
        : slotsError ? <Notice title="Times could not load" body={slotsError} action={<Button label="Try again" kind="quiet" onPress={loadSlots} />} />
        : !shown.length ? <Notice title="No free times" body={today ? "Nothing free later today. Come in before closing, or call us." : "Nothing in the next 14 days. Try tomorrow, or call the studio."} />
        : <ServiceTimePicker titled slots={shown} picked={pendingSlot} onDayChange={() => setPendingSlot(null)} onPick={(slot) => { if (!submitting) setPendingSlot(slot); }} />}
      {pendingSlot ? <Facts rows={[{ label: "Price", value: isPremiumRequest ? "Price and advance stay the same" : "Stays the same" }, isPremiumRequest ? { label: "Until we confirm", value: "Your booking stays as it is" } : null]} /> : null}
    </Screen>
  );
}
