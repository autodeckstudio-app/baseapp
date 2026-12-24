import { L } from "../../lib/language";
import{usePublishedServices}from'../../hooks/usePublishedServices';
import {randomUUID} from 'expo-crypto';
import {prepareVisitIntake} from '../../lib/visit-intake-service';
import type {VisitIntakeRead} from '@autodeck/core';
import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform } from "react-native";
import { nightGroundStyle, nightSurfaceStyle } from "@autodeck/ui/theme";
import { useState, useEffect, useMemo, useRef } from "react";
import { View, Text, ScrollView, TouchableOpacity, Pressable, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  listenToJobsByDate,
  getStudioConfig,
  createWalkinJob as createWalkinJobCall,
} from "../../lib/studio-service";
import {
  findCustomersBySearch,
  registerWalkinCustomer,
  issueClaimCode,
  getVehiclesForCustomer,
  createVehicleForCustomer,
  previewServicePrice,
} from "../../lib/walkin-service";
import { loadCustomerDirectory, filterDirectory, type CustomerDirectory } from "../../lib/lookup-service";

import { PickRow } from "@autodeck/ui/native";
import { coloursFor, STAFF_SEGMENTS, findCarMake, findCarModel, suggestCarMakes, suggestCarModels, segmentKey, normalizeSegment, segmentLabel, jobHoldsBay, SERVICE_HOMES, servicePlacement, alignedCustomerPriceLabel } from "@autodeck/core";
import type { Customer, Vehicle, Service, ServiceJob, StudioConfig, VehicleCategory, PriceBreakdown } from "@autodeck/core";
import { colors, spacing, radius, typography, Button, TextInput, StatusBadge, LoadingState, ErrorState } from "@autodeck/ui";
import { useAuth } from "../../hooks/useAuth";
import { BackButton } from "../../components/BackButton";
import { pickFreeBay } from "../../lib/floor-summary";

const VEHICLE_CATEGORIES = STAFF_SEGMENTS;


function todayIST(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export default function WalkinScreen() {
  // Re-check bay occupancy every minute: a no-show frees its bay when the slot end passes.
  const [, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(t); }, []);
  const auth = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ bayId?: string; customerId?: string; vehicleId?: string; services?: string }>();

  const [actionError,setActionError] = useState<string|null>(null);
  function showActionError(title:string,message:string){setActionError(`${title}: ${message}`);}
  const [feedError,setFeedError] = useState<string|null>(null);
  const [retryTick,setRetryTick] = useState(0);
  const [phone, setPhone] = useState("");
  const [directory, setDirectory] = useState<CustomerDirectory | null>(null);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [allCust, setAllCust] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [newCust, setNewCust] = useState({ name: "", email: "", phone: "" });
  const [registering, setRegistering] = useState(false);
  const [justRegistered, setJustRegistered] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [claimCode, setClaimCode] = useState<{ code: string; expiresAt: string } | null>(null);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [newVehicle, setNewVehicle] = useState({ registrationNumber: "", make: "", model: "", year: "", color: "" });
  const [newVehicleType, setNewVehicleType] = useState<VehicleCategory | null>(null);
  const [newChipKey, setNewChipKey] = useState<string | null>(null);
  const [chipKey, setChipKey] = useState<string | null>(null);
  const [addingVehicle, setAddingVehicle] = useState(false);

  const catalogue=usePublishedServices(auth.status==='ready'?auth.user.uid+'|'+auth.claims.role+'|'+auth.claims.studioId:null,auth.status==='ready'?auth.claims.tenantId:null,auth.status==='ready');
  const services=catalogue.services;
  const [additionalServices,setAdditionalServices]=useState<string[]>([]);
  const [addingService,setAddingService]=useState(false);
  const [estimate,setEstimate]=useState<VisitIntakeRead|null>(null);
  const [estimateScope,setEstimateScope]=useState<string|null>(null);
  const [estimateOperation,setEstimateOperation]=useState<string|null>(null);
  const multi=additionalServices.length>0;
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  // No default size: the car's saved type is used, and when it has none the staff must pick one.
  const [vehicleCategory, setVehicleCategory] = useState<VehicleCategory | null>(null);

  const [priceBreakdown, setPriceBreakdown] = useState<PriceBreakdown | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);

  const [config, setConfig] = useState<StudioConfig | null>(null);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [selectedBayId, setSelectedBayId] = useState<string | null>(params.bayId ?? null);

  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const studioId = auth.status === "ready" ? auth.claims.studioId : null;

  useEffect(()=>{if(retryTick)catalogue.refresh()},[retryTick]);
  useEffect(()=>{
    setFeedError(catalogue.error??(catalogue.loading?'Checking the accepted service list…':null));
    setPriceBreakdown(null);setEstimate(null);setEstimateScope(null);setEstimateOperation(null);
    setSelectedServiceId(null);setAdditionalServices([]);setSelectedBayId(null);setStep(current=>current==='review'?'service':current);
  },[catalogue.revision,catalogue.loading,catalogue.error]);

  const dirTenant = auth.status === "ready" ? auth.claims.tenantId : null;
  const reloadDirectory = () => { if (dirTenant) void loadCustomerDirectory(dirTenant).then(setDirectory).catch(() => setDirectory({ customers: [], plates: new Map() })); };
  useEffect(() => { reloadDirectory(); }, [dirTenant]);

  useEffect(() => {
    if (!studioId) return;
    void getStudioConfig(studioId).then(setConfig).catch(()=>setFeedError("Could not load studio bays. Try again."));
  }, [studioId,retryTick]);

  useEffect(() => {
    if (auth.status !== "ready" || !studioId) return undefined;
    return listenToJobsByDate(auth.claims.tenantId, studioId, todayIST(), setJobs, ()=>setFeedError("Could not check bay occupancy. Try again."));
  }, [auth.status, studioId,retryTick]);

  const selectedService = services.find((s) => s.id === selectedServiceId) ?? null;
  // Garage inspection (owner flow, 3 Dec 2026): work priced by quote waits in the waiting area. No bay until the customer approves.
  const toWaitingArea = !multi && selectedService?.priceOnRequest === true;
  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) ?? null;
  const savedSize = normalizeSegment(selectedVehicle?.category ?? null);
  const intakeScope=auth.status==='ready'?JSON.stringify([auth.user.uid,auth.claims,catalogue.revision,customer?.id,selectedVehicleId,selectedServiceId,additionalServices,notes]):null;
  const intakeLive=useRef(intakeScope);intakeLive.current=intakeScope;const intakeLock=useRef(false);
  const staffKey=auth.status==='ready'?JSON.stringify([auth.user.uid,auth.claims]):null;
  const priorStaff=useRef(staffKey);
  useEffect(()=>{if(priorStaff.current!==staffKey){priorStaff.current=staffKey;startOver()}},[staffKey]);



  useEffect(() => {
    setVehicleCategory(selectedVehicle?.category ? normalizeSegment(selectedVehicle.category) : null); setChipKey(null);
  }, [selectedVehicleId]);

  useEffect(() => {
    let alive=true;
    setPriceBreakdown(null);
    if (!selectedServiceId || !vehicleCategory || catalogue.loading || catalogue.error) {setPriceLoading(false);return;}
    setPriceLoading(true);
    void previewServicePrice(selectedServiceId, vehicleCategory)
      .then(({ breakdown }) => {if(alive)setPriceBreakdown(breakdown)})
      .catch(() => {if(alive)setPriceBreakdown(null)})
      .finally(() => {if(alive)setPriceLoading(false)});
    return()=>{alive=false};
  }, [selectedServiceId, vehicleCategory,catalogue.revision,catalogue.loading,catalogue.error]);

  // Bays compatible with the selected service's required type and currently
  // free — the server re-validates this transactionally at submit time
  // regardless, so this is a helpful preview, not the authority.
  // A cancelled car still parked in its bay (held until staff release it) counts as occupying it too.
  const holders = jobs.filter((j) => jobHoldsBay(j) || (j.status === "CANCELLED" && j.heldAfterCancel === true));
  const occupiedBayIds = new Set(holders.map((j) => j.bayId));
  const compatibleBays =
    config?.bays.filter((b) => b.active && (!selectedService || b.bayType === selectedService.requiredBayType)) ?? [];
  const freeBays = compatibleBays.filter((b) => !occupiedBayIds.has(b.id));

  /** Picks an existing customer from the list and goes straight to their cars. */
  async function chooseCustomer(found: Customer) {
    if (auth.status !== "ready") return;
    setActionError(null); setJustRegistered(false); setShowNew(false);
    setCustomer(found); setVehicles([]); setSelectedVehicleId(null);
    try {
      const custVehicles = await getVehiclesForCustomer(auth.claims.tenantId, found.id);
      setVehicles(custVehicles);
      // One car on file: it is already picked, go straight to the work. Back shows the car list.
      if (custVehicles.length === 1 && custVehicles[0]) { setSelectedVehicleId(custVehicles[0].id); setStep("service"); }
      else { setShowAddVehicle(custVehicles.length === 0); setStep("vehicle"); }
    } catch (err) {
      showActionError("Could not load their cars", err instanceof Error ? err.message : "Please try again.");
    }
  }

  // "Car arrived" from the Expected list: open this screen with the planned customer, car and services filled in.
  const prefilled = useRef<string | null>(null);
  useEffect(() => {
    const plan = params.customerId && params.vehicleId ? `${params.customerId}|${params.vehicleId}|${params.services ?? ""}` : null;
    if (!plan || prefilled.current === plan || !directory || catalogue.loading || auth.status !== "ready") return;
    const found = directory.customers.find((c) => c.id === params.customerId);
    if (!found) return;
    prefilled.current = plan;
    const wanted = (params.services ?? "").split(",").filter((id) => services.some((s) => s.id === id));
    void (async () => {
      await chooseCustomer(found);
      setSelectedVehicleId(params.vehicleId!);
      if (!wanted.length) { setStep("service"); return; }
      setSelectedServiceId(wanted[0]!);
      setAdditionalServices(wanted.slice(1));
      setStep("review");
    })();
  }, [params.customerId, params.vehicleId, params.services, directory, catalogue.loading, services, auth.status]);

  async function handleRegister() {
    if(registering) return;
    const email = newCust.email.trim().toLowerCase();
    const phoneDigits = newCust.phone.replace(/[^\d+]/g, "");
    if (newCust.name.trim().length < 2) { showActionError("Missing details", "Enter the customer's name."); return; }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { showActionError("Check the email", "That email does not look right. Leave it empty if they have none."); return; }
    if (phoneDigits && !/^\+?[0-9]{10,13}$/.test(phoneDigits)) { showActionError("Check the phone", "Enter a 10 digit mobile number, or leave it empty."); return; }
    setActionError(null);setRegistering(true);
    try {
      const { customer: c, created } = await registerWalkinCustomer({ name: newCust.name.trim(), ...(email ? { email } : {}), ...(phoneDigits ? { phone: phoneDigits } : {}) });
      setCustomer(c);
      setJustRegistered(created);
      setNotice(created ? `${c.name} added.${!c.email && !c.phone ? " No contact, so no messages will be sent." : !c.email ? " No email, so no app sign-in yet." : ""}` : `${c.name} was already on file.`);
      // Fresh staged record: issue the one-time counter code NOW and show it
      // once. The customer claims the record with this code plus their own
      // Google sign-in; a reissue later (from the admin page) revokes it.
      if (created && c.email) {
        try {
          setClaimCode(await issueClaimCode(c.id));
        } catch {
          setClaimCode(null); // issuing can wait for the admin page; never block intake
        }
      } else {
        setClaimCode(null);
      }
      setShowNew(false);
      reloadDirectory();
      let list: Vehicle[] = [];
      if (auth.status === "ready") { list = await getVehiclesForCustomer(auth.claims.tenantId, c.id); setVehicles(list); }
      if (list.length === 1 && list[0]) { setSelectedVehicleId(list[0].id); setStep("service"); }
      else { setShowAddVehicle(list.length === 0); setStep("vehicle"); }
    } catch (err) {
      showActionError("Could not add customer", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setRegistering(false);
    }
  }

  // Indian plate, spaces and dashes ignored: two letters, two digits, one to three letters, four digits.
  const plateClean = newVehicle.registrationNumber.replace(/[^a-z0-9]/gi, "").toUpperCase();
  const plateProblem = plateClean && !/^[A-Z]{2}\d{2}[A-Z]{1,3}\d{4}$/.test(plateClean) ? "Use the format GJ 01 AB 1234. Spaces are fine." : null;

  // Same plate already on file (QA D18): warn, never block; the car may have changed hands.
  const plateOwners = plateClean.length >= 8 && directory ? directory.customers.filter((c) => (directory.plates.get(c.id) ?? []).some((pl) => pl.replace(/[^a-z0-9]/gi, "").toUpperCase() === plateClean)) : [];

  // The car list knows the size of a listed car, so the size is asked only for the rest.
  const listedCar = findCarModel(newVehicle.make, newVehicle.model);

  async function handleAddVehicle() {
    if (!customer || addingVehicle) return;
    const yearNum = parseInt(newVehicle.year, 10);
    const category = listedCar?.size ?? newVehicleType;
    if (!newVehicle.registrationNumber.trim() || !newVehicle.make.trim() || !newVehicle.model.trim() || isNaN(yearNum) || !category) {
      showActionError("Missing details", "Add the number plate, make, model, car type and year.");
      return;
    }
    if (plateProblem) { showActionError("Check the number plate", plateProblem); return; }
    setActionError(null);setAddingVehicle(true);
    try {
      const vehicle = await createVehicleForCustomer({
        ownerId: customer.id,
        registrationNumber: plateClean,
        make: newVehicle.make.trim(),
        model: newVehicle.model.trim(),
        year: yearNum,
        color: newVehicle.color.trim() || "Unspecified",
        category,
      });
      setVehicles((prev) => [...prev, vehicle]);
      setNotice(`${vehicle.registrationNumber} saved.`);
      setSelectedVehicleId(vehicle.id);
      setShowAddVehicle(false);
      setStep("service");
      setNewVehicle({ registrationNumber: "", make: "", model: "", year: "", color: "" });
      setNewVehicleType(null);
    } catch (err) {
      showActionError("Error", err instanceof Error ? err.message : "Failed to add vehicle.");
    } finally {
      setAddingVehicle(false);
    }
  }

  async function handleCreateJob() {
    if(!catalogue.isCurrent()||catalogue.loading||catalogue.error||!selectedServiceId||![selectedServiceId,...additionalServices].every(id=>services.some(s=>s.id===id)))return;
    if([selectedServiceId,...additionalServices].some(id=>services.find(s=>s.id===id)?.customerMenu?.bookingMode)){showActionError("Service needs separate handling","Initial checks do not create a scheduled job. Coordinated work needs its own agreed timing.");return;}

    if(multi){
      if(intakeLock.current||submitting||feedError||!studioId||!customer||!selectedVehicleId||!selectedServiceId||!selectedVehicle?.category)return;
      const scope=intakeScope;intakeLock.current=true;setActionError(null);setSubmitting(true);
      const operationId=estimateOperation??randomUUID();setEstimateOperation(operationId);
      try{const saved=await prepareVisitIntake({operationId,studioId,customerId:customer.id,vehicleId:selectedVehicleId,serviceIds:[selectedServiceId,...additionalServices],...(notes.trim()?{notes:notes.trim()}:{})});if(intakeLive.current===scope){setEstimateScope(scope);setEstimate(saved)}}catch(err){if(intakeLive.current===scope)showActionError("Estimate not confirmed",err instanceof Error?err.message:"Try again.")}finally{intakeLock.current=false;setSubmitting(false)}return;
    }
    if (submitting || feedError || !vehicleCategory || !studioId || !customer || !selectedVehicleId || !selectedServiceId || (!toWaitingArea && !selectedBayId)) return;
    setActionError(null);setSubmitting(true);
    try {
      const result = await createWalkinJobCall({
        serviceId: selectedServiceId,
        vehicleId: selectedVehicleId,
        vehicleCategory,
        ...(toWaitingArea ? { waitingArea: true as const } : { bayId: selectedBayId! }),
        customerId: customer.id,
        studioId,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      // Clear the flow first: this tab stays mounted, so the next walk-in must not open on the last customer.
      startOver();
      router.replace(`/(tabs)/jobs/arrive/${result.job.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create walk-in job.";
      // Race recovery: the bay was taken between preview and submit —
      // clear the stale selection so the studio can immediately pick another.
      if (message.toLowerCase().includes("occupied")) {
        setSelectedBayId(null);
        showActionError("Bay no longer available", "That bay was just taken. Please choose another bay below.");
      } else {
        showActionError("Couldn't create job", message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const shownCustomers = directory ? filterDirectory(directory, phone) : [];
  const canSubmit = Boolean(vehicleCategory && customer && selectedVehicleId && selectedServiceId && (multi?selectedVehicle?.category:toWaitingArea||selectedBayId) && !feedError);

  // Guided flow: one decision per screen, big tap targets, back always available.
  type Step = "customer" | "vehicle" | "service" | "review";
  const STEPS: Step[] = ["customer", "vehicle", "service", "review"];
  const [step, setStep] = useState<Step>("customer");
  const [catFilter, setCatFilter] = useState<string>("all");
  const stepIndex = STEPS.indexOf(step);
  // Preselect a free bay for a single-service walk-in: the bay it was opened from when still free, else the first free one.
  const freeKey = freeBays.map((b) => b.id).join(",");
  useEffect(() => {
    if (step !== "review" || multi || !selectedServiceId || toWaitingArea) return;
    if (selectedBayId && freeBays.some((b) => b.id === selectedBayId)) return;
    const pick = pickFreeBay(freeBays.map((b) => b.id), params.bayId);
    if (pick !== selectedBayId) setSelectedBayId(pick);
  }, [step, multi, selectedServiceId, freeKey, selectedBayId]);
  const { width } = useWindowDimensions();
  const wide = NightPlatform.OS === "web" && width >= 900;
  const night = NightPlatform.OS === "web" && nightMaterial;
  const panel = { backgroundColor: colors.surface, ...(night ? nightSurfaceStyle : {}), borderRadius: radius.lg, padding: spacing.md } as const;
  const tapRow = (selected: boolean) => ({
    minHeight: 56,
    justifyContent: "center" as const,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: selected ? colors.accent : colors.border,
    backgroundColor: selected ? colors.accentMuted : colors.surface,
  });

  const CATEGORY_LABELS:Record<string,string>=Object.fromEntries(SERVICE_HOMES.map(h=>[h.key,h.label]));
  const categoriesPresent=useMemo(()=>SERVICE_HOMES.filter(h=>services.some(s=>servicePlacement(s)?.home===h.key)).map(h=>h.key),[services]);
  const visibleServices = services.filter((s) => !s.customerMenu?.bookingMode).filter((s) => catFilter === "all" || servicePlacement(s)?.home === catFilter);

  // One Back for the whole walk-in: a step back, or out of the walk-in from the first step.
  function goBack() {
    setActionError(null);
    if (stepIndex > 0) { setStep(STEPS[stepIndex - 1]!); return; }
    // Leaving the walk-in clears it, so the tab never holds an old customer behind another screen.
    startOver();
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  }
  function startOver() {
    setSubmitting(false);setAdditionalServices([]);setAddingService(false);setEstimate(null);setEstimateScope(null);setEstimateOperation(null);setStep("customer"); setPhone(""); setSearched(false); setCustomer(null); setVehicles([]);
    setSelectedVehicleId(null); setSelectedServiceId(null); setSelectedBayId(null); setNotes(""); setJustRegistered(false); setNotice(null);
    setShowNew(false); setShowAddVehicle(false); setActionError(null); setVehicleCategory(null); setChipKey(null); setNewVehicleType(null); setNewChipKey(null); setCatFilter("all"); setPriceBreakdown(null);
    reloadDirectory();
  }
  const priceText = alignedCustomerPriceLabel;

  const titles: Record<Step, string> = {
    customer: "Who is this job for?",
    vehicle: "Which car?",
    service: "What work?",
    review: "Review and start",
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: "transparent" }}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 130, width: "100%", maxWidth: 640, alignSelf: "center" }}
    >
      <View style={{ alignSelf: "flex-start", marginBottom: spacing.sm }}><BackButton onPress={goBack} /></View>
      {/* progress */}
      <View style={{ flexDirection: "row", gap: 6, marginBottom: spacing.md }}>
        {STEPS.map((s, k) => (
          <View key={s} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: k <= stepIndex ? colors.textPrimary : colors.border }} />
        ))}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>New car · step {stepIndex + 1} of 4</Text>
          <Text style={{ ...typography.title, color: colors.textPrimary }}>{titles[step]}</Text>
        </View>
      </View>

      {customer && step !== "customer" ? (
        <View style={{ ...panel, marginBottom: spacing.md, paddingVertical: spacing.sm }}>
          <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{customer.name}</Text>
          {selectedVehicle && step !== "vehicle" ? (
            <Text style={{ ...typography.caption, color: colors.textMuted }}>{selectedVehicle.make} {selectedVehicle.model} · {selectedVehicle.registrationNumber}</Text>
          ) : (
            <Text style={{ ...typography.caption, color: colors.textMuted }}>{[customer.phone, customer.email].filter(Boolean).join("  |  ")}</Text>
          )}
        </View>
      ) : null}

      {notice ? (
        <View accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, marginBottom: spacing.sm }}>
          <Text style={{ ...typography.captionMedium, color: colors.success, flexShrink: 1 }}>{notice}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Hide" onPress={() => setNotice(null)} hitSlop={10}><Text style={{ ...typography.caption, color: colors.textMuted }}><L>Hide</L></Text></Pressable>
        </View>
      ) : null}
      {justRegistered && customer?.email ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ ...typography.caption, color: colors.success }}>Added. Tell them to open the AutoDeck app and continue with Google using {customer.email}. They will see this same record.</Text>
          {claimCode ? (
            <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>
              Counter code: {claimCode.code} - valid 30 days, one use. Shown once; a new code from the admin page replaces it.
            </Text>
          ) : null}
        </View>
      ) : null}
      {actionError ? <ErrorState title="Check walk-in details" message={actionError} fill={false} /> : null}
      {feedError ? <ErrorState title="Walk-in setup unavailable" message={feedError} fill={false} onRetry={() => setRetryTick((n) => n + 1)} /> : null}

      {step === "customer" && (
        <View style={{ gap: spacing.md }}>
          <View style={panel}>
            <TextInput label="Search customers" placeholder="Name, phone, email or plate" autoCapitalize="none" value={phone} onChangeText={setPhone} />
            <Button label="Add new customer" variant="secondary" onPress={() => { setShowNew((v) => !v); setNewCust((p) => ({ ...p, ...(phone.includes("@") ? { email: phone.trim() } : /^[\d\s+()-]{5,}$/.test(phone.trim()) ? { phone: phone.trim() } : phone.trim() ? { name: phone.trim() } : {}) })); }} />
          </View>
          {showNew && (
            <View style={panel}>
              <TextInput label="Name" value={newCust.name} onChangeText={(v) => setNewCust((p) => ({ ...p, name: v }))} />
              <TextInput label="Phone (optional)" keyboardType="phone-pad" value={newCust.phone} onChangeText={(v) => setNewCust((p) => ({ ...p, phone: v }))} />
              <TextInput label="Email (optional)" helperText="Their Google email lets them see this visit in the AutoDeck app. Without phone or email, no messages are sent." keyboardType="email-address" autoCapitalize="none" value={newCust.email} onChangeText={(v) => setNewCust((p) => ({ ...p, email: v }))} />
              <Button label="Save and continue" loading={registering} onPress={() => void handleRegister()} />
            </View>
          )}
          {directory === null ? <LoadingState fill={false} /> : (
            <View style={{ gap: spacing.sm }}>
              <Text style={{ ...typography.captionMedium, color: colors.textMuted }}>{phone.trim() ? `${shownCustomers.length} match${shownCustomers.length === 1 ? "" : "es"}` : `Existing customers (${directory.customers.length})`}</Text>
              {shownCustomers.slice(0, phone.trim() || allCust ? 40 : 4).map((c) => (
                <TouchableOpacity key={c.id} activeOpacity={0.8} accessibilityRole="button" onPress={() => void chooseCustomer(c)} style={{ ...tapRow(customer?.id === c.id), flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 48, paddingVertical: 10 }}>
                  <Text numberOfLines={1} style={{ ...typography.bodyMedium, color: colors.textPrimary, flexShrink: 1 }}>{c.name}</Text>
                  <Text numberOfLines={1} style={{ ...typography.caption, color: colors.textMuted, flexShrink: 0 }}>{c.phone || c.email || "No contact"}</Text>
                </TouchableOpacity>
              ))}
              {!phone.trim() && shownCustomers.length > 4 ? <TouchableOpacity accessibilityRole="button" onPress={() => setAllCust((v) => !v)} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ ...typography.bodyMedium, color: colors.textPrimary, textDecorationLine: "underline" } as never}>{allCust ? "Show fewer" : `Show all ${shownCustomers.length}`}</Text></TouchableOpacity> : null}
              {shownCustomers.length > 40 ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Showing the first 40. Type to narrow the list.</Text> : null}
              {shownCustomers.length === 0 ? <Text style={{ ...typography.body, color: colors.textMuted }}>{phone.trim() ? "No customer matches. Use Add new customer above." : "No customers yet. Use Add new customer above."}</Text> : null}
            </View>
          )}
        </View>
      )}

      {step === "vehicle" && customer && (
        <View style={{ gap: spacing.sm }}>
          {vehicles.map((v) => {
            const selected = selectedVehicleId === v.id;
            return (
              <TouchableOpacity key={v.id} activeOpacity={0.8} onPress={() => { setSelectedVehicleId(v.id); setStep("service"); }} style={tapRow(selected)}>
                <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{v.make} {v.model}</Text>
                <Text style={{ ...typography.caption, color: colors.textMuted }}>{v.registrationNumber}{v.color ? ` · ${v.color}` : ""}</Text>
              </TouchableOpacity>
            );
          })}
          {vehicles.length === 0 && !showAddVehicle && (
            <Text style={{ ...typography.body, color: colors.textMuted }}>No car on file for them yet. Add the one that came in.</Text>
          )}
          {!showAddVehicle ? (
            <Button label={vehicles.length ? "Add another car" : "Add a car"} variant="secondary" onPress={() => setShowAddVehicle(true)} />
          ) : (
            <View style={panel}>
              <TextInput label="Number plate" placeholder="GJ 01 AB 1234" autoCapitalize="characters" helperText="Spaces are fine" error={newVehicle.registrationNumber.trim().length >= 8 ? plateProblem : null} value={newVehicle.registrationNumber} onChangeText={(v) => setNewVehicle((p) => ({ ...p, registrationNumber: v }))} />
              {plateOwners.length ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.warning }}>This plate is already on file for {plateOwners.map((c) => c.name).join(", ")}. Check before saving it again.</Text> : null}
              <TextInput label="Make" value={newVehicle.make} onChangeText={(v) => setNewVehicle((p) => ({ ...p, make: v }))} />
              <PickRow wrap label="Car brands" options={(findCarMake(newVehicle.make) ? [] : suggestCarMakes(newVehicle.make, 9)).map((value) => ({ value }))} value="" onPick={(v) => setNewVehicle((p) => ({ ...p, make: v, model: "" }))} />
              <TextInput label="Model" value={newVehicle.model} onChangeText={(v) => setNewVehicle((p) => ({ ...p, model: v }))} />
              <PickRow wrap label="Car models" options={suggestCarModels(newVehicle.make, newVehicle.model, 9).filter((m) => m !== listedCar?.model).map((value) => ({ value }))} value="" onPick={(v) => setNewVehicle((p) => ({ ...p, model: v }))} />
              {listedCar ? <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 40 }}><Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{listedCar.sizeLabel}</Text><Text style={{ ...typography.caption, color: colors.textMuted }}>Size set for you</Text></View> : newVehicle.make.trim() && newVehicle.model.trim() ? <>
                <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}><L>Car type</L></Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginBottom: spacing.sm }}>
                  {VEHICLE_CATEGORIES.map(({ key, value, label }) => {
                    const on = segmentKey(newVehicleType, newChipKey) === key;
                    return (
                      <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPressIn={() => { setNewVehicleType(value); setNewChipKey(key); }} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.full, borderWidth: 1.5, borderColor: on ? colors.textPrimary : colors.border, backgroundColor: on ? colors.textPrimary : "transparent" }}>
                        <Text style={{ ...typography.captionMedium, color: on ? colors.surface : colors.textSecondary }}>{on ? `✓ ${label}` : label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </> : null}
              <TextInput label="Year" keyboardType="numeric" value={newVehicle.year} onChangeText={(v) => setNewVehicle((p) => ({ ...p, year: v }))} />
              <TextInput label="Colour (optional)" value={newVehicle.color} onChangeText={(v) => setNewVehicle((p) => ({ ...p, color: v }))} />
              <PickRow label="Car colours" options={coloursFor(listedCar).map((x) => ({ value: x.name, ...(x.hex ? { dot: x.hex } : {}) }))} value={newVehicle.color} onPick={(v) => setNewVehicle((p) => ({ ...p, color: v }))} />
              <Button label="Save car and continue" onPress={() => void handleAddVehicle()} loading={addingVehicle} />
            </View>
          )}
        </View>
      )}

      {step === "service" && (
        <View style={{ gap: spacing.sm }}>
          {services.some(s=>s.customerMenu?.bookingMode)?<Text style={{...typography.caption,color:colors.textSecondary}}>Initial checks and specialist coordination are not scheduled jobs. Agree any further work separately.</Text>:null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs, paddingBottom: spacing.xs }}>
            {["all", ...categoriesPresent].map((c) => {
              const on = catFilter === c;
              return (
                <TouchableOpacity key={c} onPress={() => setCatFilter(c)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.lg, borderRadius: radius.full, borderWidth: 1.5, borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentMuted : colors.surface }}>
                  <Text style={{ ...typography.bodyMedium, color: on ? colors.accentPressed : colors.textPrimary }}>{c === "all" ? "All" : CATEGORY_LABELS[c] ?? c}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          {visibleServices.map((s) => {
            const selected = selectedServiceId === s.id||additionalServices.includes(s.id);
            return (
              <TouchableOpacity key={s.id} activeOpacity={0.8} onPress={() => { if(addingService){if(s.id!==selectedServiceId&&!additionalServices.includes(s.id))setAdditionalServices(old=>[...old,s.id]);setVehicleCategory(selectedVehicle?.category?normalizeSegment(selectedVehicle.category):null);}else{setSelectedServiceId(s.id);setAdditionalServices(old=>old.filter(id=>id!==s.id));}setEstimateOperation(null);setAddingService(false);setSelectedBayId(null);setStep("review"); }} style={{ ...tapRow(selected), flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{s.name}</Text>
                  <Text style={{ ...typography.caption, color: colors.textMuted }}>{servicePlacement(s)?.family ?? CATEGORY_LABELS[String(s.category)] ?? String(s.category)}</Text>
                </View>
                <Text style={{ ...typography.captionMedium, color: colors.textSecondary }}>{priceText(s)}</Text>
              </TouchableOpacity>
            );
          })}
          {visibleServices.length === 0 && <Text style={{ ...typography.body, color: colors.textMuted }}>No services in this group.</Text>}
        </View>
      )}

      {step === "review" && selectedService && (!estimate||estimateScope!==intakeScope) && (
        <View style={{ gap: spacing.md }}>
          <View style={panel}>
            <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{selectedService.name}</Text>
            {additionalServices.map(id=><View key={id} style={{flexDirection:'row',alignItems:'center',gap:spacing.sm}}><Text style={{...typography.bodyMedium,color:colors.textPrimary,flex:1}}>{services.find(s=>s.id===id)?.name??'Service'}</Text><Button label="Remove" variant="ghost" onPress={()=>{setAdditionalServices(old=>old.filter(x=>x!==id));setEstimateOperation(null)}}/></View>)}
            <View style={{ marginVertical: spacing.sm }}><Button label="Add another service" variant="ghost" onPress={()=>{setAddingService(true);setStep('service')}}/></View>
            {multi?<Text style={{...typography.caption,color:colors.textMuted}}>One estimate · customer approval first</Text>:null}
            {savedSize ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{`Priced as ${segmentLabel(savedSize)} (saved size)`}</Text> : <>
            <Text style={{ ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm }}>{vehicleCategory ? "Vehicle type" : "This car has no type saved. Pick one to see the price."}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
              {VEHICLE_CATEGORIES.map(({ key, value, label }) => {
                const on = segmentKey(vehicleCategory, chipKey) === key;
                return (
                  <TouchableOpacity key={key} disabled={multi} onPress={() => { setVehicleCategory(value); setChipKey(key); }} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.full, borderWidth: 1.5, borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentMuted : "transparent" }}>
                    <Text style={{ ...typography.caption, color: on ? colors.accentPressed : colors.textSecondary }}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View></>}
            <View style={{ marginTop: spacing.md }}>
              {multi?<Text style={{...typography.caption,color:colors.textMuted}}>{selectedVehicle?.category?"Prices checked on estimate":"Save this car's type first"}</Text>:priceLoading ? (
                <LoadingState fill={false} />
              ) : priceBreakdown ? (
                <>
                  <Text style={{ ...typography.price, color: colors.textPrimary }}>₹{(priceBreakdown.total / 100).toLocaleString("en-IN")}</Text>
                  {priceBreakdown.tax > 0 ? <Text style={{ ...typography.caption, color: colors.textMuted }}>incl. {priceBreakdown.taxDescription}</Text> : null}
                </>
              ) : null}
            </View>
          </View>

          {toWaitingArea?<View style={panel}>
            <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}><L>Waiting area</L></Text>
            <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: 2 }}>Inspect the car and fill the quote. It moves into a garage bay once the customer approves.</Text>
          </View>:null}
          {!multi&&!toWaitingArea?<View style={panel}>
            <Text style={{ ...typography.bodyMedium, color: colors.textPrimary, marginBottom: spacing.sm }}><L>Pick a bay</L></Text>
            {freeBays.length === 0 ? (
              <View style={{ gap: spacing.sm }}>
                <Text style={{ ...typography.body, color: colors.error }}>No {selectedService.requiredBayType} bay is free right now.</Text>
                <Button label="Refresh" variant="secondary" onPress={() => setSelectedBayId(null)} />
              </View>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {compatibleBays.map((bay) => {
                  const on = selectedBayId === bay.id;
                  const busy = occupiedBayIds.has(bay.id);
                  return (
                    <TouchableOpacity key={bay.id} disabled={busy} accessibilityState={{ selected: on, disabled: busy }} accessibilityLabel={busy ? `${bay.name}, in use` : bay.name} onPress={() => setSelectedBayId(bay.id)} style={{ ...tapRow(on), minWidth: 96, alignItems: "center", opacity: busy ? 0.5 : 1 }}>
                      <Text style={{ ...typography.bodyMedium, color: on ? colors.accentPressed : colors.textPrimary }}>{bay.name}</Text>
                      {busy ? <Text style={{ ...typography.caption, color: colors.textMuted }}><L>In use</L></Text> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>:null}

          <View style={panel}>
            <TextInput label="Notes (optional)" placeholder="Anything the studio should know" value={notes} onChangeText={setNotes} multiline />
          </View>

          <Button label="Start over" variant="ghost" onPress={startOver} />
          {/* Pinned: the exact price and the main action stay in view while staff scroll the review. */}
          <View style={{ ...panel, ...(NightPlatform.OS === "web" ? ({ position: "sticky", bottom: wide ? spacing.md : 104, zIndex: 5, boxShadow: "0 12px 30px -14px rgba(0,0,0,.45)" } as object) : {}), flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              {multi ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Customer approves the estimate first</Text>
                : toWaitingArea ? <><Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}><L>Free inspection</L></Text><Text style={{ ...typography.caption, color: colors.textMuted }} numberOfLines={1}>Price comes from the quote</Text></>
                : priceBreakdown ? <><Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>₹{(priceBreakdown.total / 100).toLocaleString("en-IN")}</Text><Text style={{ ...typography.caption, color: colors.textMuted }} numberOfLines={1}>{[priceBreakdown.tax > 0 ? `incl. ${priceBreakdown.taxDescription}` : null, freeBays.find((b) => b.id === selectedBayId)?.name].filter(Boolean).join(" · ")}</Text></>
                : <Text style={{ ...typography.caption, color: colors.textMuted }}>{priceLoading ? "Checking price…" : vehicleCategory ? "Price unavailable" : "Pick the car type for the price"}</Text>}
            </View>
            <Button label={multi?"Prepare estimate":toWaitingArea?"Check in for inspection":"Start job"} onPress={() => void handleCreateJob()} loading={submitting} disabled={!canSubmit} />
          </View>
        </View>
      )}
      {step==='review'&&estimate&&estimateScope===intakeScope?<View style={{gap:spacing.md}}><View style={panel}><Text style={{...typography.bodyMedium,color:colors.textPrimary}}>{estimate.status==='draft'?'Office quote needed':'Awaiting customer approval'}</Text>{estimate.lines.map(l=><Text key={l.id} style={{...typography.body,color:colors.textPrimary}}>{l.name} · {l.totalAmount===null?'Quote needed':`₹${(l.totalAmount/100).toLocaleString('en-IN')}`}</Text>)}{estimate.totalAmount!==null?<Text style={{...typography.price,color:colors.textPrimary}}>₹{(estimate.totalAmount/100).toLocaleString('en-IN')}</Text>:null}<Text style={{...typography.caption,color:colors.textMuted}}>No work started · no bay reserved</Text></View><Button label="Next customer" onPress={startOver}/></View>:null}
    </ScrollView>
  );
}
