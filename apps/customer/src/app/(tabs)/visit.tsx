// Book a visit: one or more services, a day and a time window. Garage work priced by quote is a free inspection.
// No slot, bay or payment is made here. The studio sees the car on its Expected list.
import { CarPicker } from "../../ui/CarPicker";
import { WorldHour } from "../../ui/use-world";
import { useCallback, useEffect, useRef, useState } from "react";
import { customerErrorCopy } from "../../lib/server-error";
import { View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  FIRST_STUDIO_ID,
  VISIT_PROBLEM_MAX,
  VISIT_STATUS_LABEL,
  VISIT_WINDOW_ISSUE_TEXT,
  VISIT_WINDOW_LABEL,
  canPlanVisit,
  visitClash,
  type Service,
  type VisitRequestRead,
  type VisitWindow,
} from "@autodeck/core";
import { useAuth } from "../../hooks/useAuth";
import { usePricingVehicle } from "../../lib/vehicle-size";
import { getServiceCatalogue } from "../../lib/catalogue-service";
import { previewSelectionPrice } from "../../lib/selection-price-preview";
import { cancelVisitRequest, getMyVisitRequests, getVisitWindows, requestVisit, sendVisitPhoto, visitOperationId, type VisitWindowDay } from "../../lib/visit-requests";
import { FileUploader } from "../../ui/inputs";
import { CheckInCode } from "../../ui/check-in-code";
import { Choice, Choices } from "../../ui/choices";
import { DayStrip } from "../../ui/DayStrip";
import { Dock, STEP_ROOM } from "../../ui/Dock";
import { Panel, PanelRow, Section } from "../../ui/floor";
import { ObjectHeader } from "../../ui/ObjectHeader";
import { kindOf, kindWords } from "../../lib/services-area";
import { Button, Field, Notice, Screen, Skeleton, formatPlate, rupees } from "../../ui/kit";

const ID = /^[A-Za-z0-9_-]{1,120}$/;
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

export default function BookVisit() {
  const router = useRouter();
  const auth = useAuth();
  const car = usePricingVehicle();
  const [carPicker, setCarPicker] = useState(false);
  const params = useLocalSearchParams<{ services?: string }>();
  const raw = typeof params.services === "string" && params.services ? params.services.split(",") : [];
  const ids = raw.length <= 10 && new Set(raw).size === raw.length && raw.every((x) => ID.test(x)) ? raw : [];
  const [catalogue, setCatalogue] = useState<Service[] | null>(null);
  const [days, setDays] = useState<VisitWindowDay[]>([]);
  const [rows, setRows] = useState<VisitRequestRead[]>([]);
  const [day, setDay] = useState<string | null>(null);
  const [window, setWindow] = useState<VisitWindow | null>(null);
  const [problem, setProblem] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoFor, setPhotoFor] = useState<{ row: VisitRequestRead; photo: Blob } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<VisitRequestRead | null>(null);
  const operation = useRef(visitOperationId());
  const signedIn = auth.status === "ready";

  const load = useCallback(async () => {
    if (!signedIn) return;
    setError("");
    try {
      const [services, windows, mine] = await Promise.all([getServiceCatalogue(undefined, { fresh: true }), getVisitWindows(FIRST_STUDIO_ID), getMyVisitRequests()]);
      setCatalogue(services);
      setDays(windows.days);
      setRows(mine);
      setDay((old) => old ?? windows.days.find((x) => x.windows.some((w) => !w.issue))?.day ?? null);
    } catch {
      setError("Visit times could not load. Check your connection and refresh.");
    }
  }, [signedIn]);
  useFocusEffect(
    useCallback(() => {
      setDone(null);
      void load();
    }, [load]),
  );

  const chosen = ids.map((x) => catalogue?.find((s) => s.id === x)).filter((s): s is Service => !!s && canPlanVisit(s));
  const clash = visitClash(chosen);
  const inspection = chosen.some((s) => s.priceOnRequest === true);
  // The fixed work has its price today; the repair gets one after the free check.
  const fixed = chosen.filter((s) => s.priceOnRequest !== true);
  const category = car.category;
  const priceKey = category && fixed.length ? JSON.stringify([category, fixed]) : null;
  const [price, setPrice] = useState<{ key: string; total: number } | null>(null);
  useEffect(() => {
    if (!priceKey || !category) return undefined;
    let alive = true;
    void previewSelectionPrice(fixed, category).then((r) => { if (alive) setPrice({ key: priceKey, total: r.total }); }, () => undefined);
    return () => { alive = false; };
  }, [priceKey]);
  const priceNow = price && price.key === priceKey ? rupees(price.total) : null;
  const openForCar = rows.find((r) => r.status === "expected" && r.vehicleId === car.vehicle?.id) ?? null;
  const selectedDay = days.find((x) => x.day === day) ?? null;
  const windowOk = !!selectedDay?.windows.find((w) => w.window === window && !w.issue);
  const ready = !!car.vehicle && chosen.length > 0 && chosen.length === ids.length && !clash && windowOk && !busy && !openForCar;

  async function submit() {
    if (!ready || !car.vehicle || !day || !window) return;
    setBusy(true);
    setError("");
    try {
      const row = await requestVisit({
        operationId: operation.current,
        studioId: FIRST_STUDIO_ID,
        vehicleId: car.vehicle.id,
        serviceIds: chosen.map((s) => s.id),
        day,
        window,
        ...(problem.trim() ? { problem: problem.trim() } : {}),
      });
      operation.current = visitOperationId();
      setDone(row);
      setRows((old) => [row, ...old.filter((r) => r.id !== row.id)]);
      if (photo) { setPhoto(null); void addPhoto(row, photo); }
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setError(customerErrorCopy(message, "Booking was not confirmed. Try again; the same request will not be sent twice."));
      void load();
    } finally {
      setBusy(false);
    }
  }
  async function addPhoto(row: VisitRequestRead, blob: Blob) {
    setPhotoFor(null);
    try {
      const next = await sendVisitPhoto(row.id, blob);
      setRows((old) => old.map((r) => (r.id === next.id ? next : r)));
    } catch {
      setPhotoFor({ row, photo: blob });
    }
  }
  async function cancel(row: VisitRequestRead) {
    setBusy(true);
    setError("");
    try {
      const next = await cancelVisitRequest(row);
      setRows((old) => old.map((r) => (r.id === next.id ? next : r)));
      if (done?.id === next.id) setDone(null);
      void load();
    } catch {
      setError("Cancelling was not confirmed. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = inspection && !fixed.length ? "Free inspection" : "Book a visit";
  const header = <ObjectHeader object={inspection && !fixed.length ? "tools" : "bookings"} title={title} sub={inspection ? "You see the price before any repair starts" : "Pick a day to bring your car"} />;
  if (!signedIn) return <Screen header={header}><Skeleton height={64} /><Skeleton height={180} /></Screen>;

  const clock = (w: VisitWindow) => VISIT_WINDOW_LABEL[w].split(", ")[1] ?? VISIT_WINDOW_LABEL[w];
  const planning = !done && ids.length > 0 && !openForCar;
  const dock = planning
    ? <Dock step price={priceNow} sub={priceNow ? (inspection ? "Plus the repair, once you say yes" : "Tax included") : inspection ? "The check is free" : windowOk && day ? `${longDay(day)}, ${clock(window!)}` : "Pick a day and a time"}
        main={{ label: inspection && !fixed.length ? "Book free inspection" : "Book visit", busy, disabled: !ready, onPress: () => void submit() }} />
    : null;
  const pickCar = () => (car.vehicles.length ? setCarPicker(true) : router.push("/(tabs)/garage/add"));

  return (
    <Screen header={header} dock={dock} {...(dock ? { bottomClearance: STEP_ROOM } : {})}>
      <WorldHour time={window ? { morning: "10:00", afternoon: "14:00", evening: "18:00" }[window] : null} />
      {error ? <Notice title="Needs a check" body={error} /> : null}
      {photoFor ? <Notice title="Photo not sent" body="Your visit is booked. Only the photo did not go through." action={<Button kind="quiet" label="Send again" onPress={() => void addPhoto(photoFor.row, photoFor.photo)} />} /> : null}
      {done ? <Notice title="Visit booked" body={`${longDay(done.day)}, ${clock(done.window)}. Bring the car any time in between.`} /> : null}
      {!done && !ids.length ? <Panel><PanelRow object="services" title="What does your car need?" sub="Pick the work first" word="Services" onPress={() => router.navigate("/(tabs)/catalogue")} /></Panel> : null}
      {!done && ids.length ? (
        <>
          <Section name="Your visit">
            <Panel>
              <PanelRow object="garage" title={car.vehicle ? [car.vehicle.make, car.vehicle.model].filter(Boolean).join(" ") : "Which car?"} sub={car.vehicle?.registrationNumber ? formatPlate(car.vehicle.registrationNumber) : null} word={car.vehicle ? "Change" : "Choose"} label={car.vehicle ? "Change car" : "Choose a car"} onPress={pickCar} />
              {catalogue === null ? <Skeleton height={40} /> : chosen.map((s) => <PanelRow key={s.id} object={kindWords(kindOf(s)).object} title={s.name} sub={s.priceOnRequest ? "Free check first, then a price" : null} />)}
            </Panel>
            <CarPicker visible={carPicker} cars={car.vehicles} selectedId={car.vehicle?.id ?? null} onPick={car.choose} onAdd={() => router.push("/(tabs)/garage/add")} onClose={() => setCarPicker(false)} />
          </Section>
          {clash ? <Notice title="Same work twice" body={clash} /> : null}
          {catalogue !== null && chosen.length !== ids.length ? <Notice title="A service is no longer offered" body="Go back to Services and pick again." action={<Button kind="quiet" label="Services" onPress={() => router.navigate("/(tabs)/catalogue")} />} /> : null}
          {openForCar ? <Notice title="This car already has a visit" body={`${longDay(openForCar.day)}, ${clock(openForCar.window)}. Cancel it below to pick another time.`} /> : (
            <>
              <Section name="Which day?">
                {days.length ? <DayStrip dates={days.map((x) => x.day)} full={days.filter((x) => x.windows.every((w) => !!w.issue)).map((x) => x.day)} picked={day} onPick={(d) => { setDay(d); setWindow(null); }} /> : <Skeleton height={62} />}
              </Section>
              {selectedDay ? <Section name="When will you bring it?">
                <Choices label="Time">
                  {selectedDay.windows.map((w) => <Choice key={w.window} title={VISIT_WINDOW_LABEL[w.window]} sub={w.issue ? VISIT_WINDOW_ISSUE_TEXT[w.issue] : null} on={window === w.window} disabled={!!w.issue} onPress={() => setWindow(w.window)} />)}
                </Choices>
              </Section> : null}
              {inspection ? <Section name="What feels wrong?" gap={16}>
                <Field label="Tell us (optional)" value={problem} onChangeText={setProblem} placeholder="A noise from the front when I brake" multiline maxLength={VISIT_PROBLEM_MAX} />
                <FileUploader label="Add a photo" files={photo ? [{ blob: photo, type: photo.type }] : []} onChange={(files) => setPhoto(files[0]?.blob ?? null)} />
              </Section> : null}
            </>
          )}
        </>
      ) : null}
      {rows.length ? <Section name="Your visits" gap={16}>
        {rows.map((row) => { const open = row.status === "expected"; return (
          <View key={row.id} style={{ gap: 8 }}>
            <Panel>
              <PanelRow object="bookings" title={longDay(row.day)} sub={`${row.vehicleLabel}, ${clock(row.window)}`} value={VISIT_STATUS_LABEL[row.status]} />
              {row.lines.map((l) => <PanelRow key={l.serviceId} title={l.name} sub={l.inspection ? "Free check first" : null} />)}
              {row.photo ? <PanelRow title="Your photo" value="Sent" /> : null}
            </Panel>
            {open ? <CheckInCode id={row.id} /> : null}
            {open ? <Button kind="quiet" hold label="Hold to cancel visit" disabled={busy} onPress={() => void cancel(row)} /> : null}
          </View>
        ); })}
      </Section> : null}
    </Screen>
  );
}
