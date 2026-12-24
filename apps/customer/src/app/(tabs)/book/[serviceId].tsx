import { cardBox } from "../../../lib/metrics";
import { ObjectHeader } from "../../../ui/PageScene";
import { JourneySteps } from "../../../ui/JourneySteps";
import{bookingExtras}from'../../../lib/booking-selection';
import{pricedByRequest,serviceOnlineBookingIssue,stayDays}from'@autodeck/core';
import{useCataloguePublication}from'../../../hooks/useCataloguePublication';
import {ServiceTimePicker} from '../../../ui/ServiceTimePicker';
import { customerOfferingVisible } from '../../../lib/customer-offering-visibility';
import { CarThumb } from "../../../ui/CarThumb";
import {useVehiclePreference} from "../../../lib/active-vehicle";
import { useState, useEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { collapseStaleBookEntries } from "../../../lib/back-nav";
import { doc, getDoc} from "firebase/firestore";
import { db } from "../../../lib/firebase";
import { pickDay, comboFor } from "../../../lib/booking-ideas";
import { formatDuration } from "../../../lib/duration";
import { useAuth } from "../../../hooks/useAuth";
import { listenToMyVehicles, updateVehicle } from "../../../lib/vehicle-service";
import { listOwnerKey } from "../../../lib/owner-key";
import { getAvailability, peekAvailability, todayIST, type AvailableSlot } from "../../../lib/booking-service";
import type { Service, Vehicle, VehicleCategory } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
// V1 is explicitly single-studio-per-tenant (seeded once) - FIRST_STUDIO_ID
// is the correct, intentional value here, unlike tenantId which must always
// come from the authenticated user's own claims (see Phase 3G HANDOFF).
import { CAR_SEGMENTS, FIRST_STUDIO_ID, normalizeSegment, segmentLabel } from "@autodeck/core";
import { space } from "@autodeck/ui/theme";
import { calculateServicePrice, getServiceCatalogue } from "../../../lib/catalogue-service";
import { ServicePhoto } from "../../../ui/ServicePhoto";
import { SectionTitle } from "../../../ui/service-detail-sections";
import { useExperienceTheme } from "@autodeck/ui/native";
import { Button, Chip, Kicker, Loading, Notice, Pane, Plate, Row, Screen, Skeleton, T, rupees } from "../../../ui/kit";

const VEHICLE_CATEGORIES = CAR_SEGMENTS;

const durationText = formatDuration;

export default function BookServiceScreen() {
  const { serviceId, day, vehicleId: requestedVehicleId,extras,notes } = useLocalSearchParams<{ serviceId: string; day?: string; vehicleId?: string;extras?:string;notes?:string }>();
  const visitNote = typeof notes === "string" ? notes.trim().slice(0, 500) : "";
  const extraIds=bookingExtras(extras),extrasKey=extraIds?.join(",")??"invalid";
  const { colors } = useExperienceTheme();
  const [choosingVehicle,setChoosingVehicle]=useState(false);
  const [vehiclesLoaded,setVehiclesLoaded]=useState(false);
  const [dayMissed, setDayMissed] = useState(false);
  const router = useRouter();
  const navigation = useNavigation();
  useEffect(() => { const reset = collapseStaleBookEntries(navigation.getState() as never); if (reset) navigation.dispatch({ type: "RESET", payload: reset } as never); }, []);
  const auth = useAuth();

  const [service, setService] = useState<Service | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<VehicleCategory|null>(null);
  const [dateError,setDateError]=useState<string|null>(null);
  const [sizeSaving,setSizeSaving]=useState(false);
  const [pickedSlot,setPickedSlot]=useState<AvailableSlot|null>(null);
  const [sizeError,setSizeError]=useState<string|null>(null);
  const [selectedDate,setSelectedDate] = useState<string|null>(null);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [vehiclesError,setVehiclesError] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const[selectionMinutes,setSelectionMinutes]=useState<number|null>(null);
  const [total, setTotal] = useState<number | null>(null);

  // More services in the same visit: same bay type only, so one slot fits them all. The server checks again.
  const [catalogue, setCatalogue] = useState<Service[]>([]);
  // A combo is one fixed bundle: no options, no default selections, nothing added to price or time.
  const publicationRevision=useCataloguePublication();
  const combo = comboFor(catalogue, serviceId);
  useEffect(() => { let alive = true; void getServiceCatalogue().then((c) => { if (alive) setCatalogue(c); }).catch(() => undefined); return () => { alive = false; }; }, [publicationRevision]);

  useEffect(() => {
    setTotal(null);setSelectionMinutes(null);
    if (!extraIds || !serviceId || !selectedCategory || !service || service.priceOnRequest===true || serviceOnlineBookingIssue(service) || !customerOfferingVisible(service)) return;
    let current=true;
    void calculateServicePrice(serviceId, selectedCategory,extraIds).then(({ breakdown,durationMinutes }) => {if(current){setTotal(breakdown.total);setSelectionMinutes(durationMinutes??null);}}).catch(() => {if(current)setTotal(null);});
    return ()=>{current=false;};
  }, [serviceId, selectedCategory, service,extrasKey]);

  const ownerKey=listOwnerKey(auth);const owner=auth.status==='ready'&&ownerKey?`${auth.claims.tenantId}:${auth.user.uid}:${ownerKey.key}`:null;
  useEffect(()=>{let alive=true;setService(null);setSlots([]);setPickedSlot(null);setLoadError(false);setLoading(true);if(!serviceId||auth.status!=='ready'){setLoading(false);return;}
    void getServiceCatalogue().then(list=>{if(alive)setService(list.find(s=>s.id===serviceId && s.active === true && customerOfferingVisible(s))??null)}).catch(()=>{if(alive)setLoadError(true)}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false};
  },[serviceId,owner,retryTick,publicationRevision]);
  const preferredVehicle=useVehiclePreference(ownerKey?.key??null,auth.status==='ready'?auth.claims.tenantId:null);const preferredRef=useRef(preferredVehicle);preferredRef.current=preferredVehicle;
  useEffect(()=>{setVehicles([]);setSelectedVehicle(null);setVehiclesLoaded(false);setChoosingVehicle(false);setVehiclesError(false);if(auth.status!=='ready'||!ownerKey)return;let alive=true,initialized=false;
    const stop=listenToMyVehicles(ownerKey.key,auth.claims.tenantId,list=>{if(!alive)return;setVehicles(list);setVehiclesLoaded(true);const first=!initialized;initialized=true;setSelectedVehicle(cur=>{
      if(!first)return cur?list.find(v=>v.id===cur.id)??null:null;
      // A named suggestion must never silently become a different customer's/car's booking.
      return requestedVehicleId?list.find(v=>v.id===requestedVehicleId)??null:list.find(v=>v.id===preferredRef.current)??list[0]??null;
    })},()=>{if(alive){setVehiclesError(true);setVehiclesLoaded(false);setSelectedVehicle(null)}});return()=>{alive=false;stop()};
  },[owner,requestedVehicleId,retryTick]);


  useEffect(()=>{setSelectedCategory(normalizeSegment(selectedVehicle?.category));setSizeError(null);},[selectedVehicle?.id,selectedVehicle?.category]);

  useEffect(() => {
    if (!extraIds || !serviceId || !service || service.priceOnRequest===true || serviceOnlineBookingIssue(service)) return;
    const ids=extraIds;
    const warm = peekAvailability(serviceId, FIRST_STUDIO_ID, todayIST(), 7, ids);
    if (warm) setSlots(warm.filter(s=>Date.parse(s.startAt)>Date.now()));
    setSlotsLoading(!warm);
    setSlotsError(false);
    setPickedSlot(null);
    let alive = true;
    void getAvailability(serviceId, FIRST_STUDIO_ID, todayIST(), 7, ids)
      .then((r) => { if (alive) setSlots(r.filter(s=>Date.parse(s.startAt)>Date.now())); })
      .catch(() => { if (alive) setSlotsError(true); })
      .finally(() => { if (alive) setSlotsLoading(false); });
    return () => { alive = false; };
  }, [serviceId, service, retryTick,extrasKey]);

  useEffect(()=>{
    const want = day ? pickDay([...new Set(slots.map(s=>s.date))], day, todayIST()) : null;
    setDayMissed(!!day && slots.length>0 && !want);
    setSelectedDate(cur=>want ?? (slots.some(s=>s.date===cur)?cur:slots[0]?.date??null));
  },[slots,day]);

  async function handleSelectSlot(slot: AvailableSlot) {
    if (!selectedVehicle || !serviceId || sizeSaving || !extraIds || total===null) return;
    if (!selectedCategory || !selectedVehicle.category) { setSizeError("Add your car type to book. It is saved once with the car."); return; }
    const vehicleId=selectedVehicle.id;
    router.push({
      pathname: "/(tabs)/book/confirm",
      params: {
        serviceId,
        ...(extraIds.length?{extras:extraIds.join(",")}:{}),
        vehicleId: selectedVehicle.id,
        vehicleCategory: selectedCategory,
        scheduledDate: slot.date,
        scheduledTime: slot.startTime,
        startAt: slot.startAt,
        estimatedEndAt: slot.estimatedEndAt,
        estimatedEndDate: slot.estimatedEndDate,
        endTime: slot.endTime,
        ...(slot.stay ? { stayDays: String(slot.stay.days), goesHome: slot.stay.until } : {}),
        ...(visitNote ? { notes: visitNote } : {}),
      },
    });
  }


  if(!extraIds)return <Screen><Notice title="Review your service selection" body="The service list is invalid or has changed. Choose the services again."/></Screen>;
  if (loading) return <Loading label="Finding times" />;
  if (loadError) return <Screen><Notice title="Can't open booking" body="Check your connection and try again." action={<Button icon="refresh" label="Retry" onPress={()=>setRetryTick(n=>n+1)}/>} /></Screen>;
  // Booking needs a verified customer record. Mirrors the quote-request
  // terminal account states: while auth resolves show a loading state (never a
  // false "Service not found"); a signed-out or claims-less session gets a
  // sign-in notice; staff/admin sign-ins (and a customer sign-in whose record
  // is not verified yet) get the honest gate, never the misleading
  // "Service not found" below - the service may exist; the account simply
  // cannot book.
  if (auth.status === "loading") return <Loading label="Checking your account" />;
  if (auth.status !== "ready") return <Screen><Notice title="Sign in to book" body="Your account session could not be verified." action={<Button label="Sign in" onPress={() => router.push("/login")} />} /></Screen>;
  if (!ownerKey) {
    // Resolution error is truthful unknown (retry), never an account denial.
    if (auth.customerDocResolution === "error") return <Screen><Notice title="Couldn't confirm your profile" body="Try again in a moment." action={<Button icon="refresh" label="Try again" onPress={() => setRetryTick((n) => n + 1)} />} /></Screen>;
    return <BookingRoleGate staff={auth.claims.role !== "customer"} onAccount={() => router.navigate("/(tabs)/profile")} onBrowse={() => router.navigate("/(tabs)/catalogue")} />;
  }
  if (!service || service.active === false) return <Screen><Notice title="Service not found" body="It may have been taken off the menu." /></Screen>;

  const slotsByDate = slots.reduce<Record<string, AvailableSlot[]>>((acc, slot) => {
    (acc[slot.date] ??= []).push(slot);
    return acc;
  }, {});

  // Film and ceramic: the days the car stays, never the hours it spends in the bay.
  const stays = stayDays([service, ...catalogue.filter((s) => extraIds.includes(s.id))]);
  if(serviceOnlineBookingIssue(service))return <Screen appBar="Service information"><T role="title">{service.customerMenu?.bookingMode==='walk_in'?'Walk in for a first look':'Confirm timing with the studio'}</T><T>{service.customerMenu?.bookingMode==='walk_in'?'This initial check is free and walk-in only. Further diagnosis is separate.':'This service needs specialist coordination. No online slot is reserved here.'}</T><Button label="View service details" onPress={()=>router.replace({pathname:"/(tabs)/catalogue/[id]",params:{id:service.id}})}/></Screen>;
  if(pricedByRequest(service))return <Screen><Notice title="This one needs a price first" body="Answer two quick questions and we send your price." action={<Button label="Ask for a price" onPress={()=>router.replace({pathname:"/(tabs)/quote-request",params:{serviceId:service.id}})}/>}/></Screen>;
  if(service.priceOnRequest===true||service.customerMenu?.priceMode==="inspection")return <Screen appBar="Studio inspection"><T role="title">Bring your car for inspection</T><T>Agree the work and final price at the studio before service.</T><Button label="Studio details" onPress={()=>router.navigate("/(tabs)/help")}/></Screen>;
  return (
    <Screen header={<ObjectHeader object="bookings" title="Book your visit" />}>
      <JourneySteps labels={["Car & time", "Review"]} current={0} />
      <View testID="book-summary" style={{ flexDirection: "row", alignItems: "center", gap: 12, ...cardBox(colors), padding: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <T role="bodyStrong">{extraIds.length?"Your service selection":service.name}</T>
          <T role="caption" tone="secondary">{[extraIds.length?[serviceId,...extraIds].map(id=>catalogue.find(s=>s.id===id)?.name??"Service unavailable").join(" + "):null,stays?`Stays ${stays} days`:durationText(selectionMinutes??service.estimatedDurationMinutes),selectedVehicle?selectedVehicle.model:null].filter(Boolean).join(" · ")}</T>
        </View>
        {total !== null ? <T role="bodyStrong" tone="accent">{rupees(total)}</T> : null}
      </View>
      <View style={{ gap: 12 }}>
        <SectionTitle title="Your car" />
        {selectedVehicle ? <View style={{...cardBox(colors),paddingLeft:8,paddingRight:12,paddingVertical:8,flexDirection:"row",alignItems:"center",gap:12}}><View style={{flex:1,minWidth:0,flexDirection:"row",alignItems:"center",gap:12}}>{selectedVehicle.photoUrl?<CarThumb car={selectedVehicle} height={44} width={64} radius={12}/>:null}<View style={{flex:1,minWidth:0,gap:2}}><T role="bodyStrong" numberOfLines={1}>{selectedVehicle.make} {selectedVehicle.model}</T><Plate value={selectedVehicle.registrationNumber}/>{selectedVehicle.category?<T role="caption" tone="secondary">{segmentLabel(selectedVehicle.category)} pricing</T>:null}</View></View>{vehicles.length>1&&!choosingVehicle?<Pressable accessibilityRole="button" accessibilityLabel="Change car" onPress={()=>setChoosingVehicle(true)} style={{minHeight:44,justifyContent:"center"}}><T role="caption" tone="secondary" style={{textDecorationLine:"underline"}}>Change car</T></Pressable>:null}</View> : null}
        {vehiclesError ? <Notice title="Can't load your cars" body="Try again before choosing a time." action={<Button icon="refresh" label="Retry" onPress={()=>setRetryTick(n=>n+1)}/>}/> : vehicles.length === 0 ? (
          <Notice title="Add your car first" body="We price and plan the work around it." action={<Button label="Add a car" onPress={() => router.push("/(tabs)/garage/add")} />} />
        ) : selectedVehicle && !choosingVehicle ? null : (
          <Pane pad="gap">
            {vehicles.map((v, i) => {
              const selected = selectedVehicle?.id === v.id;
              return (
                <Row
                  key={v.id}
                  title={`${v.make} ${v.model}`}
                  detail={<Plate value={v.registrationNumber} />}
                  trailing={selected ? <Chip label="Selected" tone="accent" /> : null}
                  onPress={() => {
                    if(sizeSaving)return;
                    setSelectedVehicle(v);
                    setSelectedCategory(v.category??null);
                    setChoosingVehicle(false);
                  }}
                  last={i === vehicles.length - 1}
                />
              );
            })}
          </Pane>
        )}
      </View>

      {vehiclesLoaded&&!vehiclesError&&!selectedVehicle&&vehicles.length>0?<Notice title="Choose a car before choosing a time" body={requestedVehicleId?"The car from this suggestion is no longer available. Choose one of your current saved cars to continue.":"Select the car for this booking."}/>:null}
      {selectedVehicle && !selectedVehicle.category ? <View style={{gap:space.line}}>
        <Kicker>Car type needed</Kicker>
        <T role="caption" tone="secondary">This car has no type saved yet. Add it once in your garage, then book.</T>
        <Button label="Add car type" kind="quiet" onPress={() => router.push(`/(tabs)/garage/${selectedVehicle.id}`)} />
      </View>:null}

      {combo ? (
        <View style={{ gap: space.hair }}>
          <Kicker>Included</Kicker>
          <T role="body" tone="secondary">{combo.parts.join(" + ")}</T>
        </View>
      ) : null}


      <View style={{ gap: 18 }}>
        {dayMissed ? <T role="caption" tone="secondary">No free time {day === "weekend" ? "this weekend" : day} for this service. Showing the earliest day instead.</T> : null}
        {slotsError ? <Notice title="Can't load times" body="Check your connection and try again." action={<Button icon="refresh" label="Retry" onPress={()=>setRetryTick(n=>n+1)}/>} /> : null}
        {slotsLoading ? (
          <View style={{ gap: space.line }}><View style={{ flexDirection: "row", gap: 8 }}><Skeleton height={40} width={110} /><Skeleton height={40} width={110} /></View><Skeleton height={150} /></View>
        ) : !slotsError && Object.keys(slotsByDate).length === 0 ? (
          <Notice title="Fully booked this week" body="No free times in the next 7 days. Try again tomorrow or call the studio." />
        ) : (
          <ServiceTimePicker key={selectedDate??'available'} slots={slots.filter(slot=>Date.parse(slot.startAt)>Date.now())} picked={pickedSlot} titled initialDate={selectedDate} onDayChange={date=>{setSelectedDate(date);setPickedSlot(null)}} onPick={slot=>{setPickedSlot(slot);setSizeError(null)}}/>
        )}
        {sizeError ? <T role="caption" tone="danger">{sizeError}</T> : null}
        <View testID="book-total" style={{ borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: 16, marginTop: 8, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
          <T role="body" tone="secondary">Total</T>
          <T role="title" style={{ fontWeight: "700", letterSpacing: -0.8 }}>{total !== null ? rupees(total) : "..."}</T>
        </View>
        <Button style={{alignSelf:"stretch",width:"100%",marginTop:4,marginBottom:4}} label={pickedSlot ? `Continue with ${pickedSlot.startTime}` : "Pick a time to continue"} disabled={!pickedSlot || !selectedVehicle || vehiclesError || sizeSaving || total===null} busy={sizeSaving} onPress={() => { if (pickedSlot) void handleSelectSlot(pickedSlot); }} />
        <T role="caption" tone="secondary" style={{ textAlign: "center" }}>Next, you check everything and choose how your car gets here.</T>
      </View>
    </Screen>
  );
}

/** Honest terminal state for accounts that cannot book (see gate above). */
export function BookingRoleGate({ staff, onAccount, onBrowse }: { staff: boolean; onAccount: () => void; onBrowse: () => void }) {
  return (
    <Screen>
      <Notice
        title={staff ? "Booking uses a customer account" : "Customer profile could not be verified"}
        body={staff
          ? "You are signed in with a staff or admin account. You can browse services, but bookings need a customer account. Your staff access has not changed."
          : "We could not verify the customer profile linked to this sign-in. Your bookings have not been changed. Return to your account and try signing in again, or contact the studio."}
        action={<Button label="Go to your account" onPress={onAccount} />}
      />
      <Button label="Browse services" onPress={onBrowse} />
    </Screen>
  );
}
