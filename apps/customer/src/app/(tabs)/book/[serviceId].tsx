import { ObjectHeader } from "../../../ui/ObjectHeader";
import { Choice, Choices } from "../../../ui/choices";
import { kindOf, kindWords } from "../../../lib/services-area";
import { Dock, STEP_ROOM } from "../../../ui/Dock";
import { Ghost, Panel, PanelRow, Section } from "../../../ui/floor";
import{bookingExtras}from'../../../lib/booking-selection';
import{pricedByRequest,serviceOnlineBookingIssue,stayDays}from'@autodeck/core';
import{useCataloguePublication}from'../../../hooks/useCataloguePublication';
import {ServiceTimePicker} from '../../../ui/ServiceTimePicker';
import { customerOfferingVisible } from '../../../lib/customer-offering-visibility';
import { CarThumb } from "../../../ui/CarThumb";
import {useVehiclePreference} from "../../../lib/active-vehicle";
import { useState, useEffect, useRef } from "react";
import { View } from "react-native";
import { Redirect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { collapseStaleBookEntries } from "../../../lib/back-nav";
import { pickDay, comboFor } from "../../../lib/booking-ideas";
import { useAuth } from "../../../hooks/useAuth";
import { listenToMyVehicles } from "../../../lib/vehicle-service";
import { listOwnerKey } from "../../../lib/owner-key";
import { getAvailability, peekAvailability, todayIST, type AvailableSlot } from "../../../lib/booking-service";
import type { Service, Vehicle, VehicleCategory } from "@autodeck/core";
// V1 is explicitly single-studio-per-tenant (seeded once) - FIRST_STUDIO_ID
// is the correct, intentional value here, unlike tenantId which must always
// come from the authenticated user's own claims (see Phase 3G HANDOFF).
import { FIRST_STUDIO_ID, normalizeSegment } from "@autodeck/core";
import { calculateServicePrice, getServiceCatalogue, supplyFor } from "../../../lib/catalogue-service";
import { Button, Loading, Notice, Screen, T, formatPlate, rupees } from "../../../ui/kit";

export default function BookServiceScreen() {
  const { serviceId, day, vehicleId: requestedVehicleId,extras,notes } = useLocalSearchParams<{ serviceId: string; day?: string; vehicleId?: string;extras?:string;notes?:string }>();
  const visitNote = typeof notes === "string" ? notes.trim().slice(0, 500) : "";
  const extraIds=bookingExtras(extras),extrasKey=extraIds?.join(",")??"invalid";
  const [choosingVehicle,setChoosingVehicle]=useState(false);
  const [vehiclesLoaded,setVehiclesLoaded]=useState(false);
  const [dayMissed, setDayMissed] = useState(false);
  // A real date opens the week that starts there (next visit, care wash). Anything else opens this week.
  const later = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && day > todayIST() ? day : null;
  const [sooner, setSooner] = useState(false);
  const from = later && !sooner ? later : todayIST();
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
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [verifiedSelection, setVerifiedSelection] = useState<string | null>(null);
  const [slotsError, setSlotsError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [vehiclesError,setVehiclesError] = useState(false);
  const [loadError, setLoadError] = useState(false);
    const [total, setTotal] = useState<number | null>(null);

  // More services in the same visit: same bay type only, so one slot fits them all. The server checks again.
  const [catalogue, setCatalogue] = useState<Service[]>([]);
  // A combo is one fixed bundle: no options, no default selections, nothing added to price or time.
  const publicationRevision=useCataloguePublication();
  const combo = comboFor(catalogue, serviceId);
  // Use the same catalogue response for the primary service and the extras.

  useEffect(() => {
    setTotal(null);
    if (!extraIds || !serviceId || !selectedCategory || !service || service.priceOnRequest===true || serviceOnlineBookingIssue(service) || !customerOfferingVisible(service)) return;
    let current=true;
    void calculateServicePrice(serviceId, selectedCategory,extraIds).then(({ breakdown }) => {if(current)setTotal(breakdown.total);}).catch(() => {if(current)setTotal(null);});
    return ()=>{current=false;};
  }, [serviceId, selectedCategory, service,extrasKey]);

  const ownerKey=listOwnerKey(auth);const owner=auth.status==='ready'&&ownerKey?`${auth.claims.tenantId}:${auth.user.uid}:${ownerKey.key}`:null;
  useEffect(()=>{let alive=true;setService(null);setSlots([]);setPickedSlot(null);setLoadError(false);setLoading(true);if(!serviceId||auth.status!=='ready'){setLoading(false);return;}
    void getServiceCatalogue().then(list=>{if(alive){setCatalogue(list);setService(list.find(s=>s.id===serviceId && s.active === true && customerOfferingVisible(s))??null)}}).catch(()=>{if(alive)setLoadError(true)}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false};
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

  const selection = JSON.stringify([owner, serviceId, extrasKey, from, retryTick, publicationRevision]);
  useEffect(() => {
    setVerifiedSelection(null);
    if (!extraIds || !serviceId || !service || service.id !== serviceId || service.priceOnRequest===true || serviceOnlineBookingIssue(service)) return;
    const ids=extraIds;
    const warm = peekAvailability(serviceId, FIRST_STUDIO_ID, from, 7, ids);
    const preview = warm?.filter(s => Date.parse(s.startAt) > Date.now()) ?? [];
    setSlots(preview);
    setSlotsLoading(!preview.length);
    setSlotsError(false);
    setPickedSlot(null);
    let alive = true;
    void getAvailability(serviceId, FIRST_STUDIO_ID, from, 7, ids)
      .then((r) => {
        if (!alive) return;
        const available = r.filter(s => Date.parse(s.startAt) > Date.now());
        setSlots(available);
        setPickedSlot(prev => prev ? available.find(s => s.startAt === prev.startAt && s.estimatedEndAt === prev.estimatedEndAt) ?? null : null);
        setVerifiedSelection(selection);
      })
      .catch(() => {
        if (!alive) return;
        setSlots([]);
        setPickedSlot(null);
        setSlotsError(true);
      })
      .finally(() => { if (alive) setSlotsLoading(false); });
    return () => { alive = false; };
  }, [serviceId, service, selection]);

  useEffect(()=>{
    const want = day && !later ? pickDay([...new Set(slots.map(s=>s.date))], day, todayIST()) : null;
    setDayMissed(!!day && !later && slots.length>0 && !want);
    setSelectedDate(cur=>want ?? (slots.some(s=>s.date===cur)?cur:slots[0]?.date??null));
  },[slots,day]);

  // Resolve by value, even if the picker returns a copy. Only the current
  // server row supplies duration, end time and overnight stay to confirmation.
  const verifiedSlot = pickedSlot && verifiedSelection === selection
    ? slots.find(s => s.startAt === pickedSlot.startAt && s.date === pickedSlot.date &&
        s.startTime === pickedSlot.startTime && (!pickedSlot.estimatedEndAt || s.estimatedEndAt === pickedSlot.estimatedEndAt))
    : undefined;

  async function handleSelectSlot(slot: AvailableSlot) {
    if (!selectedVehicle || !serviceId || sizeSaving || !extraIds || total===null || slot !== verifiedSlot) return;
    if (!(Date.parse(slot.startAt) > Date.now())) {
      setPickedSlot(null);
      setSizeError("That time has passed. Choose another time.");
      return;
    }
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

  // Film and ceramic: the days the car stays, never the hours it spends in the bay.
  const stays = stayDays([service, ...catalogue.filter((s) => extraIds.includes(s.id))]);
  if(serviceOnlineBookingIssue(service))return <Screen appBar="Service information"><T role="title">{service.customerMenu?.bookingMode==='walk_in'?'Walk in for a first look':'Confirm timing with the studio'}</T><T>{service.customerMenu?.bookingMode==='walk_in'?'This initial check is free and walk-in only. Further diagnosis is separate.':'This service needs specialist coordination. No online slot is reserved here.'}</T><Button label="View service details" onPress={()=>router.replace({pathname:"/(tabs)/catalogue/[id]",params:{id:service.id}})}/></Screen>;
  if(pricedByRequest(service))return <Screen><Notice title="This one needs a price first" body="Answer two quick questions and we send your price." action={<Button label="Ask for a price" onPress={()=>router.replace({pathname:"/(tabs)/quote-request",params:{serviceId:service.id}})}/>}/></Screen>;
  if(service.priceOnRequest===true||service.customerMenu?.priceMode==="inspection")return <Screen appBar="Studio inspection"><T role="title">Bring your car for inspection</T><T>Agree the work and final price at the studio before service.</T><Button label="Studio details" onPress={()=>router.navigate("/(tabs)/help")}/></Screen>;
  // None on the shelf: it is ordered first, and the time is picked once it is here.
  if ([service.id, ...extraIds].some((x) => supplyFor(x) === "order")) return <Redirect href={{ pathname: "/(tabs)/book/order", params: { serviceId: service.id, ...(extraIds.length ? { extras: extraIds.join(",") } : {}), ...(requestedVehicleId ? { vehicleId: requestedVehicleId } : {}), ...(visitNote ? { notes: visitNote } : {}) } }} />;
  const names = [service.name, ...extraIds.map((id) => catalogue.find((s) => s.id === id)?.name ?? "Service unavailable")];
  const open = slots.filter((slot) => Date.parse(slot.startAt) > Date.now());
  const sameDay = open.length > 0 && open.every((slot) => slot.estimatedEndDate === slot.date);
  const ready = !!verifiedSlot && open.includes(verifiedSlot) && !!selectedVehicle && !vehiclesError && !sizeSaving && total !== null;
  return (
    <Screen bottomClearance={STEP_ROOM} header={<ObjectHeader object="bookings" title="When suits you?" sub={stays ? `Your car stays ${stays} days` : sameDay ? "Ready the same day" : null} />}
      dock={<Dock step testID="book-total" price={total !== null ? rupees(total) : null} sub={names.length > 1 ? `${names.length} services, one visit` : total !== null ? "Everything included" : "Getting your price"}
        main={{ label: pickedSlot ? verifiedSelection === selection ? "Continue" : "Checking time" : "Pick a time", disabled: !ready, busy: sizeSaving, onPress: () => { if (verifiedSlot) void handleSelectSlot(verifiedSlot); } }} />}>
      <Panel testID="book-summary">
        <PanelRow key="work" object={kindWords(kindOf(service)).object} title={names[0] ?? service.name} sub={names.length > 1 ? `With ${names.slice(1).join(", ")}` : combo ? combo.parts.join(", ") : null} />
        {selectedVehicle && !choosingVehicle ? <PanelRow key="car" {...(selectedVehicle.photoUrl ? { mark: <CarThumb car={selectedVehicle} height={34} width={44} radius={8} /> } : { object: "garage" as const })} title={`${selectedVehicle.make} ${selectedVehicle.model}`} sub={formatPlate(selectedVehicle.registrationNumber)}
          {...(vehicles.length > 1 ? { word: "Change", label: "Change car", onPress: () => setChoosingVehicle(true) } : {})} /> : null}
      </Panel>

      {vehiclesError ? <Notice title="Can't load your cars" body="Try again before choosing a time." action={<Button icon="refresh" label="Retry" onPress={()=>setRetryTick(n=>n+1)}/>}/> : !vehiclesLoaded ? <Ghost height={72} /> : vehicles.length === 0 ? (
        <Notice title="Add your car first" body="We price and plan the work around it." action={<Button label="Add a car" onPress={() => router.push("/(tabs)/garage/add")} />} />
      ) : selectedVehicle && !choosingVehicle ? null : (
        <Section name="Which car?">
          <Choices label="Which car?">{vehicles.map((v) => <Choice key={v.id} title={`${v.make} ${v.model}`} sub={formatPlate(v.registrationNumber)} on={selectedVehicle?.id === v.id} onPress={() => {
            if (sizeSaving) return;
            setSelectedVehicle(v);
            setSelectedCategory(v.category ?? null);
            setChoosingVehicle(false);
          }} />)}</Choices>
        </Section>
      )}
      {vehiclesLoaded&&!vehiclesError&&!selectedVehicle&&vehicles.length>0?<Notice title="Choose a car before choosing a time" body={requestedVehicleId?"The car from this suggestion is no longer available. Choose one of your current saved cars to continue.":"Select the car for this booking."}/>:null}
      {selectedVehicle && !selectedVehicle.category ? <Notice title="Your car's size is missing" body="Add it once and every price fits your car." action={<Button label="Add car type" kind="quiet" onPress={() => router.push(`/(tabs)/garage/${selectedVehicle.id}`)} />} /> : null}

      {later && !sooner && open.length > 0 ? <Button kind="quiet" label="See this week" style={{ alignSelf: "flex-end" }} onPress={() => setSooner(true)} /> : null}
      {dayMissed ? <T role="caption" tone="secondary">No free time {day === "weekend" ? "this weekend" : day} for this service. Showing the earliest day instead.</T> : null}
      {slotsError ? <Notice title="Can't load times" body="Check your connection and try again." action={<Button icon="refresh" label="Retry" onPress={()=>setRetryTick(n=>n+1)}/>} /> : null}
      {slotsLoading ? (
        <View style={{ gap: 16 }}><Ghost height={20} width={60} /><Ghost height={66} /><Ghost height={20} width={110} /><Ghost height={96} /></View>
      ) : slotsError ? null : open.length === 0 ? (
        <Notice title={from === todayIST() ? "Fully booked this week" : "No free times that week"} {...(from === todayIST() ? { body: "No free times in the next 7 days. Try again tomorrow or call the studio." } : { action: <Button kind="quiet" label="See this week" onPress={() => setSooner(true)} /> })} />
      ) : (
        <ServiceTimePicker key={selectedDate??'available'} slots={open} picked={pickedSlot} titled initialDate={selectedDate} onDayChange={date=>{setSelectedDate(date);setPickedSlot(null)}} onPick={slot=>{setPickedSlot(slot);setSizeError(null)}}/>
      )}
      {sizeError ? <T role="caption" tone="danger">{sizeError}</T> : null}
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
