// New car: the plate, whose it is, what it is here for, then "Car is here" (Team design, Dec 2026).
// One page. A car or person already on file is one tap. Nothing is saved until the black button.
import { useEffect, useMemo, useRef, useState } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { randomUUID } from "expo-crypto";
import type { Customer, PriceBreakdown, ProtectionCosmeticKind, Service, ServiceJob, StudioConfig, Vehicle, VehicleCategory, VisitIntakeRead } from "@autodeck/core";
import { PROTECTION_LEVELS, brandsOf, orderPayment, rulesInForce, levelOfService, VISIT_SERVICES_MAX, visitClash, alignedCustomerPriceLabel, jobHoldsBay, normalizeSegment, segmentLabel, servicePlacement } from "@autodeck/core";
import { Button, LoadingState, TextInput, formatPaise } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { Choice, NewCarFields, QUARTER, SizeChoices, THIRD } from "../../components/NewCarFields";
import { Dock, FloorPage, Hall, HallCar, HallWords, ListRow, Panel, Quiet, Section, TopBar, WIDE } from "../../components/floor-kit";
import { Sheet } from "../../components/Sheet";
import { useAuth } from "../../hooks/useAuth";
import { usePublishedServices } from "../../hooks/usePublishedServices";
import { pickFreeBay } from "../../lib/floor-summary";
import { carFace } from "../../lib/job-people";
import { filterDirectory, loadCustomerDirectory, type CustomerDirectory } from "../../lib/lookup-service";
import { NO_CAR, NO_PERSON, WORK_AREAS, carInput, carProblem, draftSize, personInput, personProblem, plateOk, platesLike, samePlate, type CarDraft, type PersonDraft, type WorkArea } from "../../lib/new-car";
import { createWalkinJob, getStudioConfig, listenToJobsByDate } from "../../lib/studio-service";
import { prepareVisitIntake } from "../../lib/visit-intake-service";
import { createVehicleForCustomer, getVehiclesForCustomer, issueClaimCode, orderForWalkin, previewServicePrice, registerWalkinCustomer, saveCarSize } from "../../lib/walkin-service";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const said = (err: unknown) => (err instanceof Error && err.message ? err.message : "Please try again.");
const inArea = (s: Service, area: WorkArea) => {
  const place = servicePlacement(s);
  return area === "unsure" ? s.category === "inspection" || place?.family === "Inspection" : place?.home === area;
};

export default function NewCarScreen() {
  // Look at the bays again every minute: a no-show frees its bay when the slot ends.
  const [, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60000); return () => clearInterval(t); }, []);
  const auth = useAuth();
  const router = useRouter();
  const wide = useWindowDimensions().width >= WIDE;
  const params = useLocalSearchParams<{ bayId?: string; customerId?: string; vehicleId?: string; services?: string }>();
  const ready = auth.status === "ready";
  const tenantId = ready ? auth.claims.tenantId : null;
  const studioId = ready ? auth.claims.studioId : null;

  const [directory, setDirectory] = useState<CustomerDirectory | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CarDraft>(NO_CAR);
  const [person, setPerson] = useState<PersonDraft>(NO_PERSON);
  // No default size: the saved one is used, and when there is none the staff must pick it.
  const [size, setSize] = useState<VehicleCategory | null>(null);
  const [chipKey, setChipKey] = useState<string | null>(null);

  const catalogue = usePublishedServices(ready ? `${auth.user.uid}|${auth.claims.role}|${auth.claims.studioId}` : null, tenantId, ready);
  const services = catalogue.services;
  const [area, setArea] = useState<WorkArea | null>(null);
  const [level, setLevel] = useState<ProtectionCosmeticKind | null>(null);
  const [brand, setBrand] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [notes, setNotes] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [price, setPrice] = useState<PriceBreakdown | null>(null);
  const [pricing, setPricing] = useState(false);
  const [config, setConfig] = useState<StudioConfig | null>(null);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [bayId, setBayId] = useState<string | null>(params.bayId ?? null);
  const [bayOpen, setBayOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [estimate, setEstimate] = useState<VisitIntakeRead | null>(null);
  // None on the shelf when the car was saved, although the list said so a moment ago.
  const [gone, setGone] = useState<string | null>(null);
  const [halfPaid, setHalfPaid] = useState<number | null>(null);
  const operation = useRef<string | null>(null);
  // What to tell a person who is new with us: shown once, before the next page opens.
  const [tell, setTell] = useState<{ email: string; code: string | null } | null>(null);
  const [nextJob, setNextJob] = useState<string | null>(null);

  const loadDirectory = () => { if (tenantId) void loadCustomerDirectory(tenantId).then(setDirectory).catch(() => setDirectory({ customers: [], plates: new Map() })); };
  useEffect(loadDirectory, [tenantId]);
  useEffect(() => { if (retry) catalogue.refresh(); }, [retry]);
  // A change to the service list on the office side clears the choice, so an old price is never used.
  useEffect(() => {
    setPicked([]); setAdding(false); setPrice(null); setEstimate(null); operation.current = null;
  }, [catalogue.revision, catalogue.loading, catalogue.error]);
  useEffect(() => { if (studioId) void getStudioConfig(studioId).then((c) => { setConfig(c); setFeedError(null); }).catch(() => setFeedError("The bays did not load.")); }, [studioId, retry]);
  useEffect(() => {
    if (!tenantId || !studioId) return undefined;
    return listenToJobsByDate(tenantId, studioId, today(), setJobs, () => setFeedError("Could not check which bays are free."));
  }, [tenantId, studioId, retry]);

  const vehicle = vehicles.find((v) => v.id === vehicleId) ?? null;
  const chosen = picked.map((id) => services.find((s) => s.id === id)).filter((s) => s !== undefined);
  const first = chosen[0] ?? null;
  const multi = picked.length > 1;
  const clash = visitClash(chosen);
  // Work priced after a look: the car waits in the free area, and gets a bay once the customer says yes.
  const lookFirst = !multi && first?.priceOnRequest === true;
  // A product we must order: half is paid today, the car goes home, and the bay waits until the product is here.
  const toOrder = chosen.filter((s) => catalogue.supply[s.id] === "order" || s.id === gone), ordering = toOrder.length > 0;
  const savedSize = normalizeSegment(vehicle?.category ?? null);
  const carSize = vehicle ? savedSize ?? size : draftSize(draft);

  const staffKey = ready ? JSON.stringify([auth.user.uid, auth.claims]) : null;
  const scope = JSON.stringify([staffKey, catalogue.revision, picked, notes]);
  const live = useRef(scope); live.current = scope;
  const lock = useRef(false);
  const lastStaff = useRef(staffKey);
  useEffect(() => { if (lastStaff.current !== staffKey) { lastStaff.current = staffKey; startOver(); } }, [staffKey]);

  useEffect(() => {
    let on = true;
    setPrice(null);
    if (!first || (multi && !ordering) || chosen.some((s) => s.priceOnRequest) || !carSize || catalogue.loading || catalogue.error) { setPricing(false); return undefined; }
    setPricing(true);
    void previewServicePrice(first.id, carSize, picked.slice(1)).then(({ breakdown }) => { if (on) setPrice(breakdown); }).catch(() => { if (on) setPrice(null); }).finally(() => { if (on) setPricing(false); });
    return () => { on = false; };
  }, [picked.join(), ordering, lookFirst, carSize, catalogue.revision, catalogue.loading, catalogue.error]);

  // Free bays of the right kind. The server checks again when the car is saved.
  const taken = new Set(jobs.filter((j) => jobHoldsBay(j) || (j.status === "CANCELLED" && j.heldAfterCancel === true)).map((j) => j.bayId));
  const free = (config?.bays ?? []).filter((b) => b.active && first && b.bayType === first.requiredBayType && !taken.has(b.id));
  const freeKey = free.map((b) => b.id).join(",");
  const needsBay = first !== null && !multi && !lookFirst && !ordering;
  useEffect(() => {
    if (!needsBay || (bayId && free.some((b) => b.id === bayId))) return;
    setBayId(pickFreeBay(free.map((b) => b.id), params.bayId));
  }, [needsBay, freeKey, bayId]);

  function startOver() {
    setBusy(false); setCustomer(null); setVehicles([]); setVehicleId(null); setDraft(NO_CAR); setPerson(NO_PERSON); setSize(null); setChipKey(null);
    setArea(null); setPicked([]); setAdding(false); setNotes(""); setNoteOpen(false); setPrice(null); setBayId(null); setBayOpen(false);
    setError(null); setEstimate(null); operation.current = null; setTell(null); setNextJob(null); setGone(null); setHalfPaid(null);
    loadDirectory();
  }
  function leave() {
    // Leaving clears the page, so it never opens on the last customer.
    startOver();
    if (router.canGoBack()) router.back(); else router.replace("/(tabs)");
  }

  /** Someone on file: take their cars along. The car is picked when the plate says which, or when they have only one. */
  async function choosePerson(found: Customer, plate?: string) {
    if (!tenantId || busy) return;
    setError(null); setCustomer(found); setVehicles([]); setVehicleId(null); setSize(null); setChipKey(null);
    try {
      const list = await getVehiclesForCustomer(tenantId, found.id);
      setVehicles(list);
      const one = plate ? list.find((v) => samePlate(v, plate)) : list.length === 1 && !draft.plate.trim() ? list[0] : undefined;
      if (one) setVehicleId(one.id);
    } catch (err) { setError(`Their cars did not load. ${said(err)}`); }
  }

  // "Car is here" on a planned visit opens this page with the customer, car and work filled in.
  const filled = useRef<string | null>(null);
  useEffect(() => {
    const plan = params.customerId && params.vehicleId ? `${params.customerId}|${params.vehicleId}|${params.services ?? ""}` : null;
    if (!plan || filled.current === plan || !directory || catalogue.loading || !ready) return;
    const found = directory.customers.find((c) => c.id === params.customerId);
    if (!found) return;
    filled.current = plan;
    const wanted = (params.services ?? "").split(",").filter((id) => services.some((s) => s.id === id));
    void choosePerson(found).then(() => { setVehicleId(params.vehicleId!); setPicked(wanted); });
  }, [params.customerId, params.vehicleId, params.services, directory, catalogue.loading, services, ready]);

  function pickService(s: Service) {
    setPicked((old) => (adding && !old.includes(s.id) ? [...old, s.id] : adding ? old : [s.id]));
    setAdding(false); setBayId(null); setBayOpen(false); operation.current = null;
  }

  const rules = config && ordering ? rulesInForce(config) : null, half = rules && price && price.total > 0 ? orderPayment(price.total, rules) : null;
  const problem = catalogue.error ?? (catalogue.loading ? null : feedError);
  const missing = (!vehicle ? carProblem(draft) : null) ?? (!customer ? personProblem(person) : null) ?? (!first ? "Choose what it is here for." : null) ?? clash
    ?? (!carSize ? "Choose the size of the car." : null) ?? (needsBay && !bayId ? "No bay is free for this work right now." : null)
    ?? (ordering && chosen.some((s) => s.priceOnRequest) ? "Order the product on its own. The other work needs a look first." : null) ?? (ordering && !half ? "The price is still loading." : null);

  async function carIsHere() {
    if (lock.current || busy || !studioId || !tenantId) return;
    if (missing) { setError(missing); return; }
    if (!first || !carSize || problem || catalogue.loading || !catalogue.isCurrent()) return;
    lock.current = true; setBusy(true); setError(null);
    const began = scope;
    try {
      let owner = customer;
      if (!owner) {
        const made = await registerWalkinCustomer(personInput(person));
        owner = made.customer;
        setCustomer(owner);
        // The code can wait for the office; it never stops a car from coming in.
        if (made.created && owner.email) setTell({ email: owner.email, code: await issueClaimCode(owner.id).then((c) => c.code, () => null) });
      }
      let car = vehicle;
      if (!car) {
        const own = carsOf(vehicles, owner) ?? (await getVehiclesForCustomer(tenantId, owner.id));
        car = own.find((v) => samePlate(v, draft.plate)) ?? (await createVehicleForCustomer(carInput(draft, owner.id, carSize)));
        const saved = car;
        setVehicles([...own.filter((v) => v.id !== saved.id), saved]); setVehicleId(saved.id);
      }
      if (live.current !== began) return;
      if (multi || ordering) {
        if (!normalizeSegment(car.category ?? null)) {
          await saveCarSize(car.id, carSize);
          const sized = { ...car, category: carSize };
          setVehicles((old) => old.map((v) => (v.id === sized.id ? sized : v)));
        }
        operation.current ??= randomUUID();
        if (ordering && half && rules) {
          await orderForWalkin({
            serviceId: first.id, ...(multi ? { extraServiceIds: picked.slice(1) } : {}), vehicleId: car.id, vehicleCategory: normalizeSegment(car.category ?? null) ?? carSize, studioId, idempotencyKey: operation.current, ...(notes.trim() ? { notes: notes.trim() } : {}),
            expectedTotalPaise: half.totalPaise, expectedPayNowPaise: half.payNowPaise, rulesVersion: rules.version, counter: { customerId: owner.id, method: "cash" },
          });
          if (live.current === began) setHalfPaid(half.payNowPaise);
          return;
        }
        const saved = await prepareVisitIntake({ operationId: operation.current, studioId, customerId: owner.id, vehicleId: car.id, serviceIds: picked, ...(notes.trim() ? { notes: notes.trim() } : {}) });
        if (live.current === began) setEstimate(saved);
        return;
      }
      const result = await createWalkinJob({ serviceId: first.id, vehicleId: car.id, vehicleCategory: normalizeSegment(car.category ?? null) ?? carSize, customerId: owner.id, studioId, ...(lookFirst ? { waitingArea: true as const } : { bayId: bayId! }), ...(notes.trim() ? { notes: notes.trim() } : {}) });
      setNextJob(result.job.id);
    } catch (err) {
      if (live.current !== began) return;
      const m = said(err), details = (err as { details?: { code?: string; serviceId?: string } } | null)?.details, code = details?.code;
      if (code === "must_order") { setGone(details?.serviceId ?? first.id); setError("The last one was just taken. We order it for this car."); return; }
      if (code === "in_stock" || code === "price_changed" || code === "booking_rules_changed") { setPicked([]); setGone(null); operation.current = null; setRetry((n) => n + 1); setError("This just changed. Pick the work once more."); return; }
      // Someone else took the bay in the meantime: another free one is picked for the next try.
      if (m.toLowerCase().includes("occupied")) { setBayId(null); setBayOpen(true); setError("That bay was just taken. Look at the new bay and tap again."); }
      else setError(m);
    } finally { lock.current = false; setBusy(false); }
  }
  // Open the car once it is saved, after the new customer has been told how to see it.
  useEffect(() => {
    if (busy || tell || !nextJob) return;
    startOver();
    router.replace(`/(tabs)/jobs/arrive/${nextJob}`);
  }, [busy, tell, nextJob]);

  const seenPlates = useMemo(() => (customer ? [] : platesLike(directory, draft.plate)), [customer, directory, draft.plate]);
  const asked = person.phone.replace(/\D/g, "").length >= 4 ? person.phone : person.name.trim().length >= 2 ? person.name : "";
  const seenPeople = useMemo(() => (customer || !directory || !asked ? [] : filterDirectory(directory, asked).slice(0, 5)), [customer, directory, asked]);
  if (!ready) return <LoadingState />;

  const face = vehicle ? carFace(vehicle) : null;
  const bookable = services.filter((s) => !s.customerMenu?.bookingMode);
  const list = area ? bookable.filter((s) => inArea(s, area) && (area !== "paint" || (levelOfService(s)?.key ?? null) === level)) : [];
  // Protection goes kind, brand, product. A kind with one brand goes straight to its products.
  const brands = area === "paint" && level ? brandsOf(list) : [], askBrand = brands.length > 1;
  const shown = area === "unsure" && !list.length ? bookable : askBrand ? brands.find((b) => (b.name ?? "Other") === brand)?.products ?? [] : list;
  const bay = free.find((b) => b.id === bayId);
  const go = ordering ? half ? `${formatPaise(half.payNowPaise)} paid in cash` : "Take half now" : multi ? "Ask the customer" : "Car is here";
  const button = <Button label={go} fullWidth loading={busy} disabled={busy || Boolean(problem) || catalogue.loading} onPress={() => void carIsHere()} />;
  const alert = error ? <Text accessibilityRole="alert" style={{ fontSize: 13, lineHeight: 20, fontWeight: "600", color: floor.late }}>{error}</Text> : null;

  const hall = (
    <Hall low={!face}>
      <TopBar onBack={leave} />
      {face ? <HallCar look={face.look} name={face.name} /> : null}
      <HallWords title={face?.name ?? "New car"} sub={face ? [face.plate, customer?.name].filter(Boolean).join(", ") : "Type the plate first"}>
        {wide && !estimate ? <View style={{ marginTop: 16, gap: 10 }}>{alert}{button}</View> : null}
      </HallWords>
    </Hall>
  );

  if (estimate) {
    return (
      <View style={{ flex: 1 }}>
        <FloorPage label="New car" hall={hall} docked>
          <Section title={estimate.status === "draft" ? "The office writes the price" : "Waiting for the customer's yes"}>
            <Panel>
              {estimate.lines.map((l) => <ListRow key={l.id} title={l.name} end={l.totalAmount === null ? "Price later" : formatPaise(l.totalAmount)} tone="ink" />)}
              {estimate.totalAmount !== null ? <ListRow title="Total" end={formatPaise(estimate.totalAmount)} tone="ink" /> : null}
            </Panel>
            <Quiet>No work started and no bay kept yet.</Quiet>
          </Section>
          <Button label="Next car" onPress={startOver} />
        </FloorPage>
        <TellSheet tell={tell} onClose={() => setTell(null)} />
      </View>
    );
  }

  if (halfPaid !== null) {
    return (
      <View style={{ flex: 1 }}>
        <FloorPage label="New car" hall={hall} docked>
          <Section title="On the list to order">
            <Panel>
              {toOrder.map((s) => <ListRow key={s.id} title={s.name} sub="The Office orders it" />)}
              <ListRow title="Paid in cash" end={formatPaise(halfPaid)} tone="ink" />
            </Panel>
            <Quiet>The car can go home. The customer hears when it is here and picks a time.</Quiet>
          </Section>
          <Button label="Next car" onPress={startOver} />
        </FloorPage>
        <TellSheet tell={tell} onClose={() => setTell(null)} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <FloorPage label="New car" hall={hall} docked>
        {problem ? <Panel><ListRow title="Something did not load" sub={problem} end="Try again" onPress={() => { setFeedError(null); setRetry((n) => n + 1); }} /></Panel> : null}

        {vehicle ? <Panel><ListRow title="Another car?" sub="This one is already with us" end="Change" onPress={busy ? undefined : () => { setVehicleId(null); setSize(null); setChipKey(null); }} /></Panel> : (
          <>
            {customer && vehicles.length ? <Section title="Which car?"><Panel>{vehicles.map((v) => { const f = carFace(v); return <ListRow key={v.id} look={f.look} title={f.name} sub={f.plate} end="This one" onPress={() => { setVehicleId(v.id); setError(null); }} />; })}</Panel></Section> : null}
            <View style={{ gap: 12 }}>
              <TextInput label={customer && vehicles.length ? "Or a new plate" : "Number plate"} placeholder="GJ 01 AB 1234" autoCapitalize="characters" autoCorrect={false} value={draft.plate} onChangeText={(plate) => { setDraft((d) => ({ ...d, plate })); setError(null); }} />
              {seenPlates.length ? <Panel label="Cars already with us">{seenPlates.map((m) => <ListRow key={`${m.customer.id}${m.plate}`} title={m.plate} sub={m.customer.name} end="This one" onPress={() => void choosePerson(m.customer, m.plate)} />)}</Panel> : null}
            </View>
            {plateOk(draft.plate) || draft.make ? <NewCarFields car={draft} chipKey={chipKey} onChange={(part) => { setDraft((d) => ({ ...d, ...part })); setError(null); }} onSize={(value, key) => { setDraft((d) => ({ ...d, size: value })); setChipKey(key); }} /> : null}
          </>
        )}

        <Section title="Whose car?">
          {customer ? <Panel><ListRow title={customer.name} sub={customer.phone || customer.email || "No phone on file"} end="Change" onPress={busy ? undefined : () => { setCustomer(null); setVehicles([]); setVehicleId(null); setPerson(NO_PERSON); }} /></Panel> : (
            <View style={{ gap: 8 }}>
              <TextInput label="Mobile" keyboardType="phone-pad" placeholder="98250 11223" value={person.phone} onChangeText={(phone) => { setPerson((p) => ({ ...p, phone })); setError(null); }} />
              <TextInput label="Name" value={person.name} onChangeText={(name) => { setPerson((p) => ({ ...p, name })); setError(null); }} />
              {seenPeople.length ? <Panel label="Already a customer">{seenPeople.map((c) => <ListRow key={c.id} title={c.name} sub={c.phone || c.email || "No phone on file"} end="This one" onPress={() => void choosePerson(c)} />)}</Panel> : null}
              {asked ? <TextInput label="Email, to see the visit in the app" keyboardType="email-address" autoCapitalize="none" value={person.email} onChangeText={(email) => { setPerson((p) => ({ ...p, email })); setError(null); }} /> : null}
            </View>
          )}
        </Section>

        {chosen.length && !adding ? (
          <Section title="What is it here for?">
            <Panel>
              {chosen.map((s) => <ListRow key={s.id} title={s.name} sub={toOrder.includes(s) ? "We must order this" : multi ? undefined : catalogue.supply[s.id] === "stock" ? "Product is on the shelf" : lookFirst ? "We look first, then write the price" : price ? "GST included" : pricing ? "Checking the price" : carSize ? "Price did not load" : "Price after the size"} end={multi ? "Remove" : lookFirst ? "Free look" : price ? formatPaise(price.total) : "Change"} tone={multi || (!lookFirst && !price) ? "link" : "ink"}
                onPress={busy ? undefined : () => { operation.current = null; setPicked((old) => (multi ? old.filter((id) => id !== s.id) : [])); }} />)}
              <ListRow title="Something else too?" end="Add" onPress={busy || picked.length >= VISIT_SERVICES_MAX ? undefined : () => { setAdding(true); setArea(null); }} />
              {needsBay ? bay ? <ListRow title={bay.name} sub="Free now" end="Change" onPress={() => setBayOpen(true)} /> : <ListRow title="No bay is free" sub="For this work, right now" end="Look again" onPress={() => setRetry((n) => n + 1)} /> : lookFirst ? <ListRow title="Waits in the free area" sub="A bay comes after the customer's yes" /> : null}
              {noteOpen ? null : <ListRow title="Add a note" sub={notes || undefined} end="Write" onPress={() => setNoteOpen(true)} />}
            </Panel>
            {clash ? <Text accessibilityRole="alert" style={{ fontSize: 13, lineHeight: 20, fontWeight: "600", color: floor.late }}>{clash}</Text> : null}
            {ordering && half ? <Panel><ListRow title="Total" end={formatPaise(half.totalPaise)} tone="ink" /><ListRow title="Take now" sub="Pays for the product" end={formatPaise(half.payNowPaise)} tone="ink" /><ListRow title="Before the car is taken" end={formatPaise(half.balancePaise)} tone="ink" /></Panel> : null}
            {ordering ? <Quiet>Once ordered, this half is not refunded if they cancel. Tell them first. For UPI, ask the Office.</Quiet> : multi ? <Quiet>The customer sees one price for all of it and says yes first.</Quiet> : null}
            {noteOpen ? <TextInput label="Note" multiline value={notes} onChangeText={setNotes} /> : null}
          </Section>
        ) : (
          <Section title={adding ? "What else?" : "What is it here for?"}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {WORK_AREAS.map((a) => <Choice key={a.id} label={a.label} width={THIRD} on={area === a.id} onPress={() => { setArea(a.id); setLevel(null); setBrand(null); setError(null); }} />)}
            </View>
            {area === "paint" ? <View accessibilityLabel="Which protection" style={{ flexDirection: "row", gap: 8 }}>{PROTECTION_LEVELS.map((l) => <Choice key={l.key} label={l.name} spoken={l.long} width={QUARTER} on={level === l.key} onPress={() => { setLevel(l.key); setBrand(null); }} />)}</View> : null}
            {askBrand ? <View accessibilityLabel="Which brand" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{brands.map((b) => { const name = b.name ?? "Other"; return <Choice key={name} label={name} width={THIRD} on={brand === name} onPress={() => setBrand(name)} />; })}</View> : null}
            {area && catalogue.loading ? <Quiet>Loading</Quiet> : null}
            {area && !catalogue.loading && (area !== "paint" || level || shown.length) && (!askBrand || brand) ? shown.length ? <Panel>{shown.map((s) => <ListRow key={s.id} title={s.name} end={alignedCustomerPriceLabel(s)} tone="ink" onPress={() => pickService(s)} />)}</Panel> : <Quiet>Nothing here yet.</Quiet> : null}
            {adding ? <Panel><ListRow title="Nothing else" end="Back" onPress={() => setAdding(false)} /></Panel> : null}
          </Section>
        )}

        {vehicle && !savedSize && first ? <Section title="How big is it?"><SizeChoices value={size} chipKey={chipKey} onPick={(value, key) => { setSize(value); setChipKey(key); }} /></Section> : null}
        {vehicle && savedSize && first && price ? <Quiet>{`Price for ${segmentLabel(savedSize)}`}</Quiet> : null}
      </FloorPage>
      {wide ? null : <Dock>{alert ? <View style={{ paddingBottom: 10 }}>{alert}</View> : null}{button}</Dock>}
      <Sheet open={bayOpen && needsBay} title="Which bay?" onClose={() => setBayOpen(false)}>
        {free.length ? <Panel>{free.map((b) => <ListRow key={b.id} title={b.name} end={b.id === bayId ? "Picked" : "This one"} tone={b.id === bayId ? "ink" : "link"} onPress={() => { setBayId(b.id); setBayOpen(false); }} />)}</Panel> : <Quiet>No bay is free for this work right now.</Quiet>}
      </Sheet>
      <TellSheet tell={busy ? null : tell} onClose={() => setTell(null)} />
    </View>
  );
}

/** The cars already read for this person, or null when they still have to be read. */
const carsOf = (vehicles: Vehicle[], owner: Customer): Vehicle[] | null => (vehicles.length && vehicles.every((v) => v.ownerId === owner.id) ? vehicles : null);

function TellSheet({ tell, onClose }: { tell: { email: string; code: string | null } | null; onClose: () => void }) {
  return (
    <Sheet open={tell !== null} title="Tell the customer" onClose={onClose}>
      {tell ? (
        <>
          <Quiet>{`Open the AutoDeck app and continue with Google using ${tell.email}. This visit is there.`}</Quiet>
          {tell.code ? <Panel><ListRow title={tell.code} sub="Their code. Shown once, good for 30 days." /></Panel> : null}
          <Button label="Done" onPress={onClose} />
        </>
      ) : null}
    </Sheet>
  );
}
