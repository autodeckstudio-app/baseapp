import { ObjectHeader } from "../../../ui/ObjectHeader";
import { WorldHour } from "../../../ui/use-world";
import { Choice, Choices, Facts, type Fact } from "../../../ui/choices";
import { Dock, STEP_ROOM } from "../../../ui/Dock";
import { Panel, PanelRow, Section, panelBox } from "../../../ui/floor";
import{serviceSelection,selectionOwnerKey}from'../../../lib/booking-selection';
import{bookingExtras}from'../../../lib/booking-selection';
import{serviceOnlineBookingIssue,advanceAllowed}from'@autodeck/core';
import {PickupLocation} from '../../../ui/PickupLocation';
import{BookingTerms}from'../../../ui/BookingTerms';
import { CombinedPaymentSheet } from "../../../ui/CombinedPaymentSheet";
import{COMBINED_CHECKOUT_ENABLED,COMBINED_GIFT_CHECKOUT_ENABLED,COMBINED_WASH_CHECKOUT_ENABLED,COMBINED_PICKUP_BENEFIT_ENABLED,washCombinedServicePreview,giftCombinedServicePreview,combinedCheckoutReview}from'../../../lib/combined-checkout';
import{CombinedPaymentOptions}from'../../../ui/CombinedPaymentOptions';
import type{CombinedPaymentChoice}from'@autodeck/core';
import{reviewedPickupEntitlement}from"../../../lib/pickup-entitlement";
import type{Membership}from"@autodeck/core";
import{pickupDraftScope,currentPickupQuote}from'../../../lib/pickup-draft';
import{usePickupDraft}from'../../../lib/use-pickup-draft';
import { listOwnerKey } from "../../../lib/owner-key";
import { useState, useEffect, useRef } from "react";
import { Platform, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../../lib/firebase";
import { GIFT_LIVE, takePendingGiftCode } from "../../../lib/gift";
import { ADVANCE_SPLIT_ENABLED, ADVANCE_SPLIT_LINE, advancePreviewFromParts, needsBookingAdvance } from "../../../lib/advance-booking";
import { createBooking, generateIdempotencyKey, getStudioInfo } from "../../../lib/booking-service";
import { calculateServicePrice, getServiceCatalogue } from "../../../lib/catalogue-service";
import type { Service, Vehicle, VehicleCategory, PriceBreakdown as PriceBreakdownData } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { FIRST_STUDIO_ID, bookingPayment, bookingVisitCharge, chargeLine } from "@autodeck/core";
import { RULES_CHANGED_COPY, rulesChanged, useBookingRules } from "../../../hooks/useBookingRules";
import { getJobIdForBooking } from "../../../lib/job-service";
import { initiatePayment, requestAdvancePayment } from "../../../lib/payment-service";
import { payOnline, payWithPaymentLink } from "../../../lib/razorpay-checkout";
import { bookingPayOutcomeMessage } from "../../../lib/native-pay-core";
import { AdvancePaymentSheet } from "../../../ui/AdvancePaymentSheet";
import { MEMBERSHIP_WASH_LIVE, pickWash, todayInIndia, type WashDecision } from "../../../lib/membership-wash";
import { getMyMemberships, getMembershipPlans } from "../../../lib/membership-service";
import { memberSaving } from "../../../lib/member-save";
import { Button, Field, Loading, Notice, Screen, T, formatPlate, rupees } from "../../../ui/kit";
import { describePickupQuote, getDeviceLocation, getPickupQuote, requestPickupDrop } from "../../../lib/pickup-service";
import {PickupTimeField} from "../../../ui/PickupTimeField";
import { formatDateShort } from "@autodeck/ui";
import { clockTime } from "../../../lib/clock";
import { pickupDayHoursFor, pickupSlotOptions, validPickupSlot, type PickupDayHours } from "../../../lib/pickup-slots";
import { PickupOptions } from "../../../ui/PickupOptions";
import { useAuth } from "../../../hooks/useAuth";

export default function BookingConfirmScreen() {
  const params = useLocalSearchParams<{
    serviceId: string;
    extras?:string;
    vehicleId: string;
    vehicleCategory: VehicleCategory;
    scheduledDate: string;
    scheduledTime: string;
    startAt: string;
    estimatedEndAt: string;
    estimatedEndDate: string;
    endTime: string;
    stayDays?: string;
    goesHome?: string;
    notes?: string;
  }>();
  const extraIds=bookingExtras(params.extras),extrasKey=extraIds?.join(",")??"invalid";
  const router = useRouter();
  const auth = useAuth();
  const [giftCode] = useState(() => (GIFT_LIVE ? takePendingGiftCode(params.serviceId) : null));

  const [service, setService] = useState<Service | null>(null);
  const [extraNames, setExtraNames] = useState<string[]>([]);
  const [extraServices, setExtraServices] = useState<Service[]>([]);
  // Washes and detailing are paid in full; the server enforces the same rule.
  const [advanceOk, setAdvanceOk] = useState(false);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [breakdown, setBreakdown] = useState<PriceBreakdownData | null>(null);
  const [loading, setLoading] = useState(true);
  const [retryTick,setRetryTick] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [booking, setBooking] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);
  const [washId, setWashId] = useState<string | null>(null);
  const [wash, setWash] = useState<WashDecision | null>(null);
  // The member says each time: a wash from the plan, or pay and keep it. Nothing is picked for them.
  const [useWash, setUseWash] = useState<boolean | null>(null);
  const [payAtStudio, setPayAtStudio] = useState(false);
  const [combinedChoice,setCombinedChoice]=useState<CombinedPaymentChoice|null>(null);
  // Optional pickup/drop chosen here and sent with "Confirm booking" (round 8):
  // nothing is selected by default, and tapping the chosen chip again clears
  // the whole selection so nothing pickup-related is sent.
  const transportScope=pickupDraftScope(auth.status==='ready'?{uid:auth.user.uid,customerId:auth.customerDocId??null,tenantId:auth.claims?.tenantId??null}:null,params.serviceId);
  const {draft:transportDraft,update:transportUpdate}=usePickupDraft(transportScope);
  const {kind:pickupKind,address:pickupAddress,where:pickupWhere,quote:pickupQuote}=transportDraft;
  const setPickupKind=(kind:typeof pickupKind)=>transportUpdate({kind});
  const setPickupAddress=(address:string)=>{actionGeneration.current++;setLocating(false);transportUpdate({address,quote:null,where:null})};
  const setPickupWhere=(where:typeof pickupWhere)=>transportUpdate({where});
  const setPickupQuote=(quote:typeof pickupQuote)=>transportUpdate({quote});
  const [pickupSlot,setPickupSlot]=useState("");
  const [pickupQuoteError, setPickupQuoteError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  // Pay online holds the slot for 15 minutes. The booking exists (pending) while the customer pays or retries.
  const [held, setHeld] = useState<{ bookingId: string; paymentJobId: string | null; expiresAt: number; pickupSent: boolean; advance?: boolean; expectedAdvancePaise?: number } | null>(null);
  const [advanceSheet, setAdvanceSheet] = useState(false);
  const [combinedSheetKey,setCombinedSheetKey]=useState<string|null>(null);
  const [now, setNow] = useState(() => Date.now());
  const heldOver = held !== null && now >= held.expiresAt;
  const payBusy = useRef(false);
  useEffect(() => {
    if (!held) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [held]);
  // Optional selected extras carry exact IDs. Server verifies scope, price and slot again.
  const scopeKey=JSON.stringify([auth.status,auth.status==='ready'?auth.user.uid:null,auth.status==='ready'?auth.customerDocId:null,params.serviceId,extrasKey,params.vehicleId,params.vehicleCategory,params.scheduledDate,params.scheduledTime]);
  const scopeRef=useRef(scopeKey);scopeRef.current=scopeKey;const actionGeneration=useRef(0),confirmBusy=useRef(false);
  const idempotencyKey=useRef(generateIdempotencyKey());
  const [pickupPlans,setPickupPlans]=useState<{scope:string;status:'ready'|'error';list:Membership[]}|null>(null);
  useEffect(()=>{if(!COMBINED_CHECKOUT_ENABLED||!COMBINED_PICKUP_BENEFIT_ENABLED)return;let alive=true;setPickupPlans(null);void getMyMemberships().then(list=>{if(alive)setPickupPlans({scope:scopeKey,status:'ready',list})}).catch(()=>{if(alive)setPickupPlans({scope:scopeKey,status:'error',list:[]})});return()=>{alive=false}},[scopeKey]);
  useEffect(()=>{actionGeneration.current++;confirmBusy.current=false;payBusy.current=false;idempotencyKey.current=generateIdempotencyKey();setBooking(false);setHeld(null);setUseWash(null);setWash(null);setPayAtStudio(false);setCombinedChoice(null);setPickupSlot('');setPickupQuoteError(null);setLocating(false);setAdvanceSheet(false);return()=>{actionGeneration.current++}},[scopeKey]);

  useEffect(() => {
    let alive=true;setService(null);setVehicle(null);setBreakdown(null);setBookError(null);setHeld(null);if (!extraIds || giftCode&&extraIds.length || !params.serviceId || !params.vehicleId || !params.vehicleCategory) {setLoading(false);setLoadError(true);return;}
    setLoading(true);setLoadError(false);
    void (async () => {
      try {
        // Services come from the customer catalogue (staff-only fields left out on the server), not the services collection.
        const [catalogue, vehicleSnap] = await Promise.all([
          getServiceCatalogue(),
          getDoc(doc(db, COLLECTIONS.vehicles(), params.vehicleId)),
        ]);
        const byId=new Map(catalogue.map(s=>[s.id,s]));
        const found=byId.get(params.serviceId);
        if(!alive)return;if (!found || !vehicleSnap.exists()) throw new Error("Booking details unavailable");
        const currentService=found;
        if(serviceOnlineBookingIssue(currentService))throw new Error('This service is not available for online booking. Open its service details.');
        const [priceResult,extraSnaps]=await Promise.all([calculateServicePrice(params.serviceId,params.vehicleCategory,extraIds),extraIds.map(id=>byId.get(id))]);
        if(!alive)return;
        const canReserve=advanceAllowed([currentService,...extraSnaps.filter((x):x is Service=>!!x)],{quoteBooking:false});
        setAdvanceOk(canReserve);
        // Paid-in-full services have one way to pay: choose it for the customer so Pay now is ready.
        if(!canReserve)setCombinedChoice(c=>c??"full");
        setService(currentService);
        setExtraNames(extraIds.map((id) => byId.get(id)?.name ?? "Service unavailable"));
        setExtraServices(extraSnaps.filter((x):x is Service=>!!x));
        setVehicle(vehicleSnap.data() as Vehicle);
        setBreakdown(priceResult.breakdown);
      } catch {
        if(alive)setLoadError(true);
      } finally {
        if(alive)setLoading(false);
      }
    })();return()=>{alive=false};
  }, [params.serviceId, params.vehicleId, params.vehicleCategory, retryTick,extrasKey,scopeKey]);

  // One included wash per booking, offered only when every rule passes (see lib/membership-wash.ts). Dark until the server can record it.
  useEffect(() => {
    // With other services the rest is paid on this page, so the wash is offered only where that payment works.
    if (!MEMBERSHIP_WASH_LIVE || !service || extraServices.length && (!COMBINED_CHECKOUT_ENABLED || service.priceOnRequest)) return;
    let alive = true;
    const day = COMBINED_CHECKOUT_ENABLED ? params.scheduledDate ?? todayInIndia() : todayInIndia();
    void getMyMemberships().then((list) => {
      if (!alive) return;
      const found = [service, ...extraServices].map((s) => ({ id: s.id, wash: pickWash(list, s, day) })), use = found.find((x) => x.wash.ok) ?? found[0]!;
      setWashId(use.id); setWash(use.wash);
    }).catch(() => { if (alive) setWash(null); });
    return () => { alive = false; };
  }, [service,extraServices,params.scheduledDate]);
  // "Members save" line: only for people with no plan yet, from real plan data, hidden when it is not above zero.
  const [plans, setPlans] = useState<Awaited<ReturnType<typeof getMembershipPlans>> | null>(null);
  useEffect(() => {
    let alive = true;
    void getMembershipPlans().then((p) => { if (alive) setPlans(p); }).catch(() => { if (alive) setPlans(null); });
    return () => { alive = false; };
  }, []);
  const washOffer = MEMBERSHIP_WASH_LIVE && !giftCode && wash && wash.ok ? wash : null;
  const saving = !giftCode && wash && !wash.ok && wash.reason === "no_membership" ? memberSaving({ service, total: breakdown?.total, plans }) : null;
  const washOn = useWash === true && washOffer !== null;
  const washAsk = washOffer !== null && useWash === null && !held && !booking;
  // The plan pays for the wash alone. Everything else in the visit keeps its price.
  const washMixed = washOn && extraServices.length > 0;
  const washPaise = !breakdown ? 0 : washId === service?.id || !extraServices.length ? breakdown.basePrice + breakdown.scopeAdjustment : (breakdown.addOns ?? []).find((x) => x.id === washId)?.price ?? 0;

  const payHow = service && breakdown ? bookingPayment(service, breakdown.total) : { online: false, studioChoice: false };

  const payNow = !giftCode && payHow.online && !payAtStudio && !washOn;
  const advancePreview = ADVANCE_SPLIT_ENABLED && breakdown ? advancePreviewFromParts(breakdown, []) : null;
  const studioAdvanceAvailable = advanceOk && needsBookingAdvance({ enabled: ADVANCE_SPLIT_ENABLED, studioSelected: true,
    onlineAvailable: payHow.online, giftCovered: Boolean(giftCode), membershipCovered: washOn,
    priceOnRequest: service?.priceOnRequest === true, advancePaise: advancePreview?.advancePaise ?? null });
  const advanceDue = studioAdvanceAvailable && (payAtStudio || !payHow.online);
  const holdLeft = held ? Math.max(0, Math.ceil((held.expiresAt - now) / 1000)) : 0;

  // Pickup-time options come only from grounded hours: the booking day's
  // opening time is read from the live studio record - the same hours the
  // booking engine used to offer this slot. While that record loads, after a
  // failed fetch, or on a closed day there is no list and no invented
  // default; the booking and the pickup request stand either way.
  const { rules, rulesVersion, reload: reloadRules } = useBookingRules();
  const [studioHours, setStudioHours] = useState<PickupDayHours>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    setStudioHours({ status: "loading" });
    void getStudioInfo(FIRST_STUDIO_ID)
      .then((info) => { if (alive) setStudioHours(pickupDayHoursFor(info, params.scheduledDate)); })
      .catch(() => { if (alive) setStudioHours({ status: "unavailable" }); });
    return () => { alive = false; };
  }, [params.scheduledDate]);
  const pickupSlots = pickupSlotOptions(params.scheduledTime, studioHours);
  // A stale choice can never survive: the shown and sent preference is always
  // one of the current options, or nothing.
  const chosenSlot = validPickupSlot(pickupSlot, pickupSlots);
  const pickupOptionsKey = JSON.stringify(pickupSlots);
  useEffect(() => { setPickupSlot(current => validPickupSlot(current, pickupSlots)); }, [pickupOptionsKey]);
  const pickupQuoteInfo = currentPickupQuote(transportDraft,now);

  const combinedMode=COMBINED_CHECKOUT_ENABLED&&(!giftCode||COMBINED_GIFT_CHECKOUT_ENABLED)&&(!washOn||washMixed||COMBINED_WASH_CHECKOUT_ENABLED)&&service?.priceOnRequest!==true;
  let freePickupMembership:string|null=null,pickupBenefitError:string|null=null;
  if(combinedMode&&COMBINED_PICKUP_BENEFIT_ENABLED&&pickupKind&&pickupQuoteInfo&&pickupQuoteInfo.feePaise>0){
    if(!pickupPlans||pickupPlans.scope!==scopeKey||pickupPlans.status!=="ready")pickupBenefitError="Check your transport benefits before confirming. Reload this review if needed.";
    else if(auth.status!=="ready"||!auth.customerDocId||!auth.claims?.tenantId)pickupBenefitError="Your customer profile needs review.";
    else try{freePickupMembership=reviewedPickupEntitlement(pickupPlans.list,{tenantId:auth.claims.tenantId,customerId:auth.customerDocId,visitDate:params.scheduledDate,today:new Date().toISOString().slice(0,10)})}catch(e){pickupBenefitError=e instanceof Error?e.message:"Review transport benefits."}
  }
  function reviewedCombined(choice:CombinedPaymentChoice){
    if(pickupBenefitError)throw Error(pickupBenefitError);
    if(!breakdown)throw Error("Price unavailable. Reload this review.");
    if(pickupKind&&(!pickupQuoteInfo||!pickupWhere))throw Error(locating?"Checking pickup/drop distance...":pickupQuote&&!pickupQuoteInfo?"Your pickup/drop quote expired. Check distance again.":"Check pickup/drop distance to calculate your total.");
    return combinedCheckoutReview(giftCode?giftCombinedServicePreview(breakdown):washOn?washMixed?washCombinedServicePreview(breakdown,washPaise):washCombinedServicePreview(breakdown):breakdown,choice,pickupKind&&pickupQuoteInfo&&pickupWhere?{quoteId:pickupQuoteInfo.quoteId,kind:pickupKind,lat:pickupWhere.lat,lng:pickupWhere.lng,address:pickupAddress,legs:pickupQuoteInfo.legs,...(pickupKind!=="drop"&&chosenSlot?{requestedPickupTime:chosenSlot}:{})}:undefined,freePickupMembership!==null);
  }
  let combinedReview:ReturnType<typeof reviewedCombined>|null=null,combinedReviewError:string|null=null;
  if(combinedMode&&breakdown){try{combinedReview=reviewedCombined(combinedChoice??(advanceOk?"advance20":"full"))}catch(e){combinedReviewError=e instanceof Error?e.message:"Review the price again."}}
  let combinedAdvance:ReturnType<typeof reviewedCombined>|null=null;
  if(combinedMode&&breakdown){try{combinedAdvance=reviewedCombined("advance20")}catch{ /* selection/action remains unavailable until the quote is complete */ }}

  const combinedNoPayment=combinedMode&&combinedReview?.payment.totalPaise===0;
  const combinedReviewKey=!washAsk&&combinedMode&&combinedChoice&&combinedReview?JSON.stringify([scopeKey,giftCode,washOn?washOffer?.membershipId:null,freePickupMembership,combinedReview.review,combinedReview.payment]):null;
  useEffect(()=>{setCombinedSheetKey(null)},[combinedReviewKey]);
  const combinedKeyRef=useRef(combinedReviewKey);combinedKeyRef.current=combinedReviewKey;
  const combinedSheetRef=useRef(combinedSheetKey);combinedSheetRef.current=combinedSheetKey;
  // A problem is explained on the page, so the payment sheet never stays on top of it.
  useEffect(()=>{if(bookError)setCombinedSheetKey(null)},[bookError]);
  const combinedSheetVisible=combinedSheetKey!==null&&combinedSheetKey===combinedReviewKey;
  function openCombinedReview(){if(pickupKind&&pickupAddress.trim().length<8){setBookError("Enter the full pickup/drop address before continuing.");return;}if(held||combinedNoPayment){void handleConfirm();return;}if(combinedReviewKey)setCombinedSheetKey(combinedReviewKey);}
  function payCombinedReview(){
    if(!combinedSheetVisible||booking||confirmBusy.current||!combinedReviewKey||combinedKeyRef.current!==combinedReviewKey||combinedSheetRef.current!==combinedReviewKey)return;
    if(pickupKind&&!currentPickupQuote(transportDraft,Date.now())){setCombinedSheetKey(null);setBookError("Recheck pickup/drop before paying. The quote expired.");return;}
    void handleConfirm();
  }


  function choosePickupKind(k: "pickup" | "drop" | "both") {
    actionGeneration.current++;
    setLocating(false);
    setPickupQuote(null);
    setPickupQuoteError(null);
    setPickupWhere(null);
    if (pickupKind === k) {
      setPickupKind(null);
      setPickupAddress("");
      setPickupSlot("");
    } else {
      setPickupKind(k);
    }
  }

  async function locatePickup(selected?:{lat:number;lng:number}) {
    if (!pickupKind) return;
    const scope=scopeKey,gen=actionGeneration.current,kind=pickupKind;
    setLocating(true);
    setPickupQuote(null);
    setPickupQuoteError(null);
    const p = selected??await getDeviceLocation();
    if(scopeRef.current!==scope||actionGeneration.current!==gen)return;
    if (!p) {
      setPickupWhere(null);
      setPickupQuoteError("Location access is unavailable. Choose on map, or continue without pickup/drop.");
      setLocating(false);
      return;
    }
    try {
      const q = await getPickupQuote({ kind: pickupKind, lat: p.lat, lng: p.lng });
      if(scopeRef.current!==scope||actionGeneration.current!==gen)return;
      setPickupWhere(p);
      setPickupQuote(q);
    } catch {
      if(scopeRef.current!==scope||actionGeneration.current!==gen)return;
      // Approved failure behaviour: no estimate is ever shown or charged. The customer can retry or continue
      // without pickup; no other fallback is offered from this failure.
      setPickupWhere(null);
      setPickupQuoteError("We could not check the road distance right now. You can try again, or continue without pickup.");
    }
    setLocating(false);
  }

  // Sends the pickup/drop request right after the booking is created, as
  // specified. The server accepts requests on any open booking (PENDING
  // included) and its existing expiry sweep closes the request if an unpaid
  // hold lapses, so no orphan request can linger. True when there is nothing
  // to send or the request went through; false only when the request itself
  // failed - the booking always stands either way. Drop-off timing is agreed
  // after the service, so a requested drop time is never sent.
  async function sendPickupRequest(bookingId: string): Promise<boolean> {
    if (!pickupKind) return true;
    const address = pickupAddress.trim();
    if (address.length < 8) return true;
    try {
      await requestPickupDrop({
        bookingId,
        kind: pickupKind,
        address,
        ...(pickupWhere && pickupQuoteInfo ? { lat: pickupWhere.lat, lng: pickupWhere.lng, quoteId: pickupQuoteInfo.quoteId } : {}),
        ...(pickupKind !== "drop" && chosenSlot ? { requestedPickupTime: chosenSlot } : {}),
      });
      return true;
    } catch {
      return false;
    }
  }

  /** Opens checkout for the held booking. Success goes to the booking; a failure or close stays here with the slot held. */
  async function payHeld(h: { bookingId: string; paymentJobId: string | null; expiresAt: number; pickupSent: boolean; advance?: boolean; expectedAdvancePaise?: number }) {
    if (payBusy.current || !service) return;
    const scope=scopeKey,gen=actionGeneration.current;const current=()=>scopeRef.current===scope&&actionGeneration.current===gen;
    payBusy.current = true;
    setBooking(true);
    setBookError(null);
    try {
      if (h.advance) {
        const adv = await requestAdvancePayment(h.bookingId, h.expectedAdvancePaise);
        if(!current())return;
        if (adv.status === "manual_review" || !adv.paymentUrl) {
          setBookError("We're confirming your advance payment link. Please try again in a few minutes.");
          return;
        }
        if (Platform.OS === "web") {
          // Keep Back/reload on the existing booking before leaving AutoDeck.
          // The detail opens this exact hosted link in the same tab, not an
          // asynchronous popup or a second booking/payment initiation.
          transportUpdate({kind:null,address:'',where:null,quote:null});
          router.replace({ pathname: "/(tabs)/bookings/[id]", params: { id: h.bookingId, placed: "1", pay: "ready", ...(h.pickupSent ? {} : { pickup: "failed" }) } });
          return;
        }
        const out = await payWithPaymentLink(adv.paymentId, adv.paymentUrl);
        if(!current())return;
        const message = bookingPayOutcomeMessage(out);
        if (message) { setBookError(message); return; }
        transportUpdate({kind:null,address:'',where:null,quote:null});
      router.replace({ pathname: "/(tabs)/bookings/[id]", params: { id: h.bookingId, placed: "1", ...(h.pickupSent ? {} : { pickup: "failed" }) } });
        return;
      }
      if (!h.paymentJobId) throw new Error("no checkout");
      const pay = await initiatePayment(h.paymentJobId, "razorpay_payment_link");
      if(!current())return;
      const out = pay.paymentId ? await payOnline({ paymentId: pay.paymentId, paymentUrl: pay.paymentUrl, name: "AutoDeck Studio", description: service.name }) : "failed";
      if(!current())return;
      if (out === "paid") {
        transportUpdate({kind:null,address:'',where:null,quote:null});
      router.replace({ pathname: "/(tabs)/bookings/[id]", params: { id: h.bookingId, placed: "1", pay: "paid", ...(h.pickupSent ? {} : { pickup: "failed" }) } });
        return;
      }
      setBookError(bookingPayOutcomeMessage(out));
    } catch (err) {
      if(current())setBookError((err as { details?: { reason?: string } })?.details?.reason === "advance_amount_changed" ? "The advance amount changed. Check this booking in your bookings before paying. No payment was opened." : "We could not open the payment. Please retry.");
    } finally {
      if(current()){payBusy.current = false;setBooking(false);}
    }
  }

  async function handleConfirm() {
    if(booking || !extraIds || !service || !vehicle || !breakdown || serviceOnlineBookingIssue(service)) return;
    if(confirmBusy.current||washAsk)return;
    // A selected pickup/drop needs its real address on EVERY path (booking create,
    // review sheet, payment open) - never a silent skip after the fact.
    if (pickupKind && pickupAddress.trim().length < 8) { setBookError("Enter the full pickup/drop address before continuing."); return; }
    if (combinedMode&&(!combinedReview||!combinedNoPayment&&!combinedChoice)) {setBookError(combinedReviewError??"Choose 20% advance or full payment before continuing.");return;}
    if (!combinedMode&&ADVANCE_SPLIT_ENABLED && !payNow && !giftCode && !washOn && !service.priceOnRequest && !advancePreview) { setBookError("We could not verify the advance amount. Reload this booking review before continuing."); return; }
    if (held) { if (!heldOver) await payHeld(held); return; }
    if (!params.serviceId || !params.vehicleId || !params.vehicleCategory || !params.scheduledDate || !params.scheduledTime) return;
    const scope=scopeKey,gen=actionGeneration.current;const current=()=>scopeRef.current===scope&&actionGeneration.current===gen;confirmBusy.current=true;
    setBooking(true);
    setBookError(null);
    let created = false;
    try {
      const result = await createBooking({
        // The covered wash leads the booking: the server gives the plan's wash to the main service only.
        serviceId: washMixed?washId!:params.serviceId,
        ...(extraIds.length?{extraServiceIds:washMixed?[params.serviceId,...extraIds].filter(id=>id!==washId):extraIds}:{}),
        vehicleId: params.vehicleId,
        vehicleCategory: params.vehicleCategory,
        studioId: FIRST_STUDIO_ID,
        scheduledDate: params.scheduledDate,
        scheduledTime: params.scheduledTime,
        idempotencyKey:idempotencyKey.current,
        ...(typeof params.notes==="string"&&params.notes.trim()?{notes:params.notes.trim().slice(0,500)}:{}),
        payMode: combinedMode?combinedNoPayment?"online":combinedChoice==="full"?"online":"studio":payNow ? "online" : "studio",
        ...(combinedMode&&combinedReview?{combinedReview:(combinedNoPayment?reviewedCombined("full"):combinedReview).review}:ADVANCE_SPLIT_ENABLED ? { advanceFlowVersion: 1 as const } : {}),
        ...(washOn && washOffer ? { membershipId: washOffer.membershipId } : {}),
        ...(giftCode ? { giftCode } : {}),
        rulesVersion,
      });
      if(!current())return;
      created = true;
      const cartOwner=listOwnerKey(auth);serviceSelection.consume(selectionOwnerKey(auth.status==='ready'&&cartOwner?{uid:auth.user.uid,tenantId:auth.claims.tenantId,customerId:cartOwner.key}:null),[params.serviceId,...extraIds]);
      // Create the booking exactly as before, then request pickup/drop with
      // the new booking id (round 8). The request's failure never fails the
      // booking - the booking page shows a call-the-studio note instead.
      const pickupSent = combinedMode?true:await sendPickupRequest(result.id);
      if(!current())return;
      // Retain the created booking before requesting its link: every retry uses
      // this same booking/payment, never creates a second held booking.
      if(combinedNoPayment){
        if(result.status!=="CONFIRMED"||result.totalAmount!==0||result.combinedPayment?.totalPaise!==0||result.combinedPayment?.payNowPaise!==0||result.holdExpiresAt)throw Error("Zero-payment confirmation needs review.");
        transportUpdate({kind:null,address:'',where:null,quote:null});
        router.replace({pathname:"/(tabs)/bookings/[id]",params:{id:result.id,placed:"1"}});
        return;
      }
      if ((combinedMode&&combinedChoice==="advance20"||!combinedMode&&advanceDue) && (result.status === "CONFIRMED" || result.status === "PENDING")) {
        const h = { bookingId: result.id, paymentJobId: null,
          expiresAt: Date.parse(result.holdExpiresAt ?? "") || Date.now() + 15 * 60_000,
          pickupSent, advance: true, ...(combinedMode&&combinedReview?{expectedAdvancePaise:combinedReview.payment.payNowPaise}:advancePreview ? { expectedAdvancePaise: advancePreview.advancePaise } : {}) };
        setHeld(h);
        await payHeld(h);
        return;
      }
      if (result.status === "PENDING" && auth.status === "ready") {
        // Held for 15 minutes until paid. Pay now; if it fails the customer retries on this page.
        const jobOwnerKey = listOwnerKey(auth); const jobId = jobOwnerKey ? await getJobIdForBooking(result.id, auth.claims.tenantId, jobOwnerKey.key).catch(() => null) : null;
        if(!current())return;
        const h = { bookingId: result.id, paymentJobId: jobId, expiresAt: Date.parse(result.holdExpiresAt ?? "") || Date.now() + 15 * 60_000, pickupSent };
        setHeld(h);
        setBooking(false);
        await payHeld(h);
        return;
      }
      transportUpdate({kind:null,address:'',where:null,quote:null});
      router.replace({ pathname: "/(tabs)/bookings/[id]", params: { id: result.id, placed: "1", ...(pickupSent ? {} : { pickup: "failed" }) } });
    } catch (err) {
      const dup=(err as {details?:{code?:string;bookingId?:string}}).details;
      if(dup?.code==="quote_already_requested"&&dup.bookingId){
        // Already asked for this car and service: show that request and its status, never a second one.
        if(current()){transportUpdate({kind:null,address:'',where:null,quote:null});router.replace({pathname:"/(tabs)/bookings/[id]",params:{id:dup.bookingId,already:"1"}});}
        return;
      }
      // Someone took the last one while this page was open: it is ordered instead, and nothing was booked or paid.
      if ((dup as { code?: string } | undefined)?.code === "must_order") {
        await getServiceCatalogue(undefined, { fresh: true }).catch(() => undefined);
        if (current()) router.replace({ pathname: "/(tabs)/book/order", params: { serviceId: params.serviceId, vehicleId: params.vehicleId, ...(extraIds.length ? { extras: extraIds.join(",") } : {}), ...(params.notes ? { notes: params.notes } : {}) } });
        return;
      }
      if (rulesChanged(err)) { reloadRules(); if (current()) setBookError(RULES_CHANGED_COPY); return; }
      console.warn("create booking failed", err);
      if(current())setBookError(created ? combinedNoPayment?"We could not verify this booking. Check your bookings before trying again.":"We could not open the payment. Please retry." : "We could not send your request. Check your bookings first - if it reached the studio, it appears there.");
    } finally {
      if(current()){confirmBusy.current=false;if (!payBusy.current) setBooking(false);}
    }
  }

  if (loading) return <Loading label="Getting your price" />;
  if (loadError) return <Screen><Notice title="Can't load details" body="Check your connection and try again." action={<Button icon="refresh" label="Retry" onPress={()=>setRetryTick(n=>n+1)}/>} /></Screen>;

  const displayDate =
    params.scheduledDate &&
    new Date(`${params.scheduledDate}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  // A car that stays to dry goes home on a day. The hours of work in the bay are ours, not a pick-up time.
  const stays = Number(params.stayDays) > 0 && params.goesHome ? Number(params.stayDays) : 0;
  const endDate = stays ? params.goesHome : params.estimatedEndDate;
  const isMultiDay = !!endDate && endDate !== params.scheduledDate;
  const displayEndDate =
    endDate &&
    new Date(`${endDate}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  const durationLabel = `${stays} days`;
  // Pickup/drop fee rides inside the shown total once the server quote exists; the fee
  // itself is still paid at the studio (PICKUP_POLICY), never added to the online charge.
  const pickupFeePaise = pickupQuoteInfo ? pickupQuoteInfo.feePaise : null;
  // What a late change of this very visit would cost, said before it is booked. A price that is not known yet, a gift or a Club wash costs nothing.
  const visitTerms = bookingVisitCharge({ rules, breakdown: breakdown && !service?.priceOnRequest && !giftCode ? breakdown : null, serviceId: params.serviceId, services: [service, ...extraServices].flatMap((s) => (s ? [{ id: s.id, name: s.name, category: s.category, durationMinutes: s.estimatedDurationMinutes }] : [])) });
  const terms = chargeLine(visitTerms.freeHours, visitTerms.chargePaise);
  const visitTotal = combinedMode?combinedReview?.breakdown.total??null:breakdown ? breakdown.total + (pickupFeePaise ?? 0) : null;
  const shownBreakdown=combinedMode&&combinedReview?combinedReview.breakdown:breakdown;

  const covered = giftCode || washOn;
  // The money, line by line. With one plain price there is nothing to break down: the bar below already says it.
  const priced = service?.priceOnRequest !== true && !!breakdown && !(covered && !combinedMode);
  const lines: (Fact | null)[] = priced ? [
    combinedMode && giftCode ? { label: "Gifted service", value: "Included" } : combinedMode && washOn && !washMixed ? { label: "Membership wash", value: "Included" } : { label: extraNames.length ? service?.name ?? "Service" : "Service", value: rupees(breakdown.basePrice) },
    !(combinedMode && covered && !washMixed) && breakdown.scopeAdjustment > 0 ? { label: "For your car's size", value: `+${rupees(breakdown.scopeAdjustment)}` } : null,
    ...(breakdown.addOns ?? []).map((line) => ({ label: line.name, value: rupees(line.price) })),
    washMixed ? { label: "Wash from your plan", value: `-${rupees(washPaise)}` } : null,
    breakdown.membershipDiscount !== null && breakdown.membershipDiscount > 0 ? { label: "Club discount", value: `-${rupees(breakdown.membershipDiscount)}` } : null,
    (shownBreakdown?.tax??0) > 0 ? { label: shownBreakdown?.taxDescription ?? breakdown.taxDescription, value: rupees(shownBreakdown?.tax ?? 0) } : null,
    pickupKind ? { label: "Pickup/drop", value: freePickupMembership ? "Included with your plan" : pickupFeePaise === null ? "After location check" : pickupFeePaise === 0 ? "Free" : combinedMode ? rupees(pickupFeePaise) : `${rupees(pickupFeePaise)}, paid at the studio` } : null,
    combinedMode && combinedReview?.breakdown.roundOffPaise ? { label: "Round off", value: rupees(combinedReview.breakdown.roundOffPaise) } : null,
  ] : [];
  const totals: (Fact | null)[] = priced ? [
    { label: combinedMode && pickupKind && !combinedReview ? "Service subtotal" : "Total", value: rupees(visitTotal ?? breakdown.total), strong: true },
    combinedMode && pickupKind && !combinedReview ? { label: "Combined total", value: "Awaiting distance check" } : null,
    combinedMode && combinedReview && combinedChoice === "advance20" ? { label: "Pay now", value: rupees(combinedReview.payment.payNowPaise) } : null,
    combinedMode && combinedReview && combinedChoice === "advance20" ? { label: "Balance at the studio", value: rupees(combinedReview.payment.balancePaise) } : null,
    !combinedMode && payNow && pickupFeePaise ? { label: "Pay online now", value: rupees(breakdown.total) } : null,
    !combinedMode && advanceDue && advancePreview ? { label: "Pay now (20% advance)", value: rupees(advancePreview.advancePaise) } : null,
    !combinedMode && advanceDue && advancePreview ? { label: pickupKind ? "Pay at the studio (before pickup/drop fees)" : "Pay at the studio", value: rupees(advancePreview.dueAtStudioPaise) } : null,
  ] : [];
  const money = [...lines, ...totals].filter((x): x is Fact => x !== null);
  const mainLabel = combinedNoPayment?"Confirm booking":combinedMode?combinedChoice&&combinedReview?`Pay ${rupees(combinedReview.payment.payNowPaise)} now`:"Pay now":service?.priceOnRequest === true ? "Request quote" : (payNow || held) && breakdown ? `Pay ${rupees(held?.advance && typeof held.expectedAdvancePaise === "number" ? held.expectedAdvancePaise : breakdown.total)} now` : advanceDue && advancePreview ? `Pay ${rupees(advancePreview.advancePaise)} now` : "Confirm booking";
  const dockPrice = service?.priceOnRequest === true ? "Price first" : covered && !combinedMode ? "Included" : breakdown ? rupees(visitTotal ?? breakdown.total) : null;
  const dockSub = held && !heldOver ? `Slot held for ${Math.floor(holdLeft / 60)}:${String(holdLeft % 60).padStart(2, "0")}` : service?.priceOnRequest === true ? "You approve it before work starts" : washAsk ? "Choose for your wash first" : giftCode && !combinedMode ? "Covered by your gift" : washOn && !combinedMode ? "Wash from your plan" : combinedMode && combinedReviewError ? "Without pickup/drop" : combinedMode && combinedReview && combinedReview.payment.balancePaise > 0 && combinedChoice === "advance20" ? `${rupees(combinedReview.payment.balancePaise)} at the studio` : "For the whole visit";

  return (
    <Screen bottomClearance={STEP_ROOM} header={<ObjectHeader object="bookings" title="Check and book" />}
      dock={<Dock step testID="confirm-dock" price={dockPrice} sub={dockSub}
        note={bookError || heldOver || held ? <>
          {bookError ? <Notice title={held ? "Payment pending" : "Could not confirm the request"} body={bookError} /> : null}
          {heldOver ? <Notice title="Time ran out" body="Payment was not completed in 15 minutes, so the slot was released. Pick a time again." /> : held && !bookError ? <T role="caption" tone="tertiary">Your booking is pending until the payment goes through.</T> : null}
        </> : null}
        main={heldOver ? { label: "Pick a time", onPress: () => router.back() } : { label: mainLabel, busy: booking, doing: service?.priceOnRequest === true ? "Sending" : "Booking", disabled: booking||washAsk||combinedMode&&(!combinedReview||!combinedNoPayment&&!combinedChoice), onPress: () => { if(combinedMode){openCombinedReview();return;} if (!combinedMode&&advanceDue && !held) { setAdvanceSheet(true); return; } void handleConfirm(); } }} />}>
      <WorldHour time={params.scheduledTime} />
      <Facts testID="visit-facts" rows={[
        { label: extraNames.length ? "Services" : "Service", value: [service?.name ?? "-", ...extraNames] },
        { label: "Car", value: vehicle ? [`${vehicle.make} ${vehicle.model}`, formatPlate(vehicle.registrationNumber)] : "-" },
        { label: "Drop it off", value: [displayDate, params.scheduledTime && clockTime(params.scheduledTime).replace(" ", "\u00A0")].filter(Boolean).join(", ") || "-" },
        stays ? { label: "Stays with us", value: durationLabel } : null,
        { label: stays ? "Goes home" : "Expected ready", value: displayEndDate ? (isMultiDay ? `${displayEndDate}${!stays && params.endTime ? `, ${clockTime(params.endTime)}` : ""}` : `Same day${params.endTime ? `, ${clockTime(params.endTime)}` : ""}`) : "-" },
      ]} />

      {giftCode ? <Notice title="Covered by your gift" body="You will not pay for this service. The studio confirms the price is covered." /> : null}

      {washOffer ? <Section name="Your Club wash" testID="plan-wash">
        <Choices label="Your Club wash">
          <Choice title="Use a Club wash" sub={`${washOffer.washesLeft} left in your plan`} value="Free" on={washOn} disabled={booking || !!held} onPress={() => setUseWash(true)} />
          <Choice title="Pay and save it" sub={washOffer.expiresOn ? `Your wash stays till ${formatDateShort(washOffer.expiresOn)}` : "Your wash stays for another day"} value={washPaise > 0 ? rupees(washPaise) : null} on={useWash === false} disabled={booking || !!held} onPress={() => setUseWash(false)} />
        </Choices>
      </Section> : null}

      <Section name="How does the car come?" testID="car-travel">
        <PickupOptions value={pickupKind} price={pickupFeePaise === null ? null : freePickupMembership || pickupFeePaise === 0 ? "Free" : rupees(pickupFeePaise)} onChange={(k) => { if (k !== pickupKind) choosePickupKind(k ?? pickupKind!); }} />
        {pickupKind ? (
          <View style={{ ...panelBox, padding: 16, gap: 16 }}>
            <Field
              label="Address"
              value={pickupAddress}
              onChangeText={setPickupAddress}
              placeholder="e.g. 12, Sunrise Apartments, CG Road"
              multiline
              error={pickupAddress.trim().length === 0 ? (pickupQuoteInfo ? "Enter the pickup/drop address" : undefined) : pickupAddress.trim().length < 8 ? "Enter the full address" : undefined}
            />
            <Button label={pickupQuoteInfo ? "Check distance again" : "Use current location"} kind="quiet" busy={locating} onPress={() => void locatePickup()} />
            <PickupLocation key={scopeKey} value={pickupWhere} disabled={locating||booking||!!held} onSelect={p=>{actionGeneration.current++;void locatePickup(p)}}/>
            <T role="caption" tone="secondary">{pickupQuoteInfo ? describePickupQuote(pickupQuoteInfo) : pickupQuoteError ?? "The fee depends on the distance. Use your location or choose the address on the map."}</T>
            {pickupQuoteInfo ? <T role="caption" tone="secondary">Check that the address matches the place on the map.</T> : null}
            {pickupKind !== "drop" && studioHours.status === "loading" ? (
              <T role="caption" tone="secondary">Checking the studio's hours for pickup times...</T>
            ) : null}
            {pickupKind !== "drop" && pickupSlots.length > 0 ? (
              <>
                <PickupTimeField context={scopeKey + pickupOptionsKey}
                  label={pickupKind === "both" ? "Preferred pickup time (optional)" : "Preferred time (optional)"}
                  value={chosenSlot}
                  onChange={setPickupSlot}
                  options={[{ value: "", label: "No preference" }, ...pickupSlots.map((s) => ({ value: s, label: clockTime(s) }))]}
                />
                <T role="caption" tone="secondary">This is your preference, not a confirmed slot. The studio agrees the exact time with you by phone call.</T>
              </>
            ) : null}
          </View>
        ) : null}
        {freePickupMembership ? <T role="caption" tone="secondary">One free pickup/drop request will be reserved with this booking.</T> : null}
      </Section>

      {!washAsk && combinedMode && (combinedReviewError || combinedAdvance) ? <Section name={combinedNoPayment ? undefined : "Pay"}>
        {combinedReviewError ? <T role="caption" tone="secondary">{combinedReviewError}</T> : null}
        <CombinedPaymentOptions terms={terms} advanceAllowed={advanceOk} transportIncluded={freePickupMembership!==null} coveredService={giftCode?"gift":washOn&&!washMixed?"membership":undefined} choice={combinedChoice} total={combinedReviewError ? null : combinedAdvance?.payment ?? null} disabled={!!combinedReviewError||booking||held!==null} onChange={setCombinedChoice}/>
      </Section> : null}

      {combinedMode||service?.priceOnRequest === true || washAsk || washOn || giftCode ? null : <Section name="Pay">
        <Choices label="Pay">
          {payHow.online ? <Choice title="Pay online" sub="UPI or card. The slot is held for 15 minutes while you pay." on={!payAtStudio} onPress={() => { if (!held) setPayAtStudio(false); }} /> : null}
          <Choice title="Pay at studio" sub={studioAdvanceAvailable ? "Pay 20% advance online to confirm. Slot held for 15 minutes; the rest at the studio." : "Confirm your slot below. Pay when you collect your car."} on={payAtStudio || !payHow.online} onPress={() => { if (!held) { setPayAtStudio(true); if (studioAdvanceAvailable) setAdvanceSheet(true); } }} />
        </Choices>
      </Section>}

      {money.length > 2 || (covered && money.length > 0) ? <Section name="Price"><Facts testID="price-lines" rows={money} /></Section> : null}

      {saving !== null ? <Panel testID="club-saving"><PanelRow object="club" title={`Members save ${rupees(saving)} on this wash`} word="See Club" label="Join Club" onPress={() => router.navigate("/(tabs)/membership")} /></Panel> : null}

      <BookingTerms key={scopeKey} rules={rules} visit={visitTerms} combinedMode={combinedMode} paymentLine={!combinedMode && advanceDue ? ADVANCE_SPLIT_LINE : undefined} onHelp={()=>router.navigate("/(tabs)/help")}/>
      {combinedMode&&combinedChoice&&combinedReview&&!combinedNoPayment?<CombinedPaymentSheet visible={combinedSheetVisible} serviceName={service?.name??"Service"} summary={washMixed?"Your wash is included. This total is for the rest of your visit.":giftCode||washOn?"Your service is included. Any selected payable pickup/drop is in this total.":freePickupMembership?"Your pickup/drop benefit is included. This total is for your service.":"Includes your service and selected pickup/drop."} choice={combinedChoice} totalPaise={combinedReview.payment.totalPaise} payNowPaise={combinedReview.payment.payNowPaise} balancePaise={combinedReview.payment.balancePaise} busy={booking} onPay={payCombinedReview} onGoBack={()=>setCombinedSheetKey(null)}/>:null}
      {!combinedMode&&ADVANCE_SPLIT_ENABLED && advancePreview ? (
        <AdvancePaymentSheet
          visible={advanceSheet}
          serviceName={service?.name ?? "Service"}
          visitLabel={[displayDate, params.scheduledTime && clockTime(params.scheduledTime).replace(" ", "\u00A0")].filter(Boolean).join(", ")}
          serviceTotalPaise={advancePreview.serviceTotalPaise}
          advancePaise={advancePreview.advancePaise}
          balancePaise={advancePreview.serviceTotalPaise - advancePreview.advancePaise}
          pickupFees={Boolean(pickupKind)}
          terms={terms}
          busy={booking}
          onPayAdvance={() => { setAdvanceSheet(false); void handleConfirm(); }}
          onGoBack={() => setAdvanceSheet(false)}
        />
      ) : null}
    </Screen>
  );
}
