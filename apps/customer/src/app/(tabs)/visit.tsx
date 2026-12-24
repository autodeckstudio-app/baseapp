// Book a visit: one or more services, a day and a time window. Garage work priced by quote is a free inspection.
// No slot, bay or payment is made here. The studio sees the car on its Expected list.
import { CarPicker } from "../../ui/CarPicker";
import { useCallback, useEffect, useRef, useState } from "react";
import { customerErrorCopy } from "../../lib/server-error";
import { Pressable, ScrollView, View } from "react-native";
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
import { useExperienceTheme } from "@autodeck/ui/native";
import { useAuth } from "../../hooks/useAuth";
import { usePricingVehicle } from "../../lib/vehicle-size";
import { getServiceCatalogue } from "../../lib/catalogue-service";
import { previewSelectionPrice } from "../../lib/selection-price-preview";
import { cancelVisitRequest, getMyVisitRequests, getVisitWindows, requestVisit, sendVisitPhoto, visitOperationId, type VisitWindowDay } from "../../lib/visit-requests";
import { FileUploader } from "../../ui/inputs";
import { CheckInCode } from "../../ui/check-in-code";
import { Button, Field, Kicker, Notice, Pane, PageHeader, Screen, Skeleton, T, rupees } from "../../ui/kit";

const ID = /^[A-Za-z0-9_-]{1,120}$/;
const dayLabel = (day: string, today: string) => {
  if (day === today) return { top: "Today", bottom: "" };
  const d = new Date(`${day}T12:00:00Z`);
  return {
    top: d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }),
    bottom: d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }),
  };
};
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

export default function BookVisit() {
  const { colors } = useExperienceTheme();
  const router = useRouter();
  const auth = useAuth();
  const car = usePricingVehicle();
  const [carPicker, setCarPicker] = useState(false);
  const params = useLocalSearchParams<{ services?: string }>();
  const raw = typeof params.services === "string" && params.services ? params.services.split(",") : [];
  const ids = raw.length <= 10 && new Set(raw).size === raw.length && raw.every((x) => ID.test(x)) ? raw : [];
  const [catalogue, setCatalogue] = useState<Service[] | null>(null);
  const [days, setDays] = useState<VisitWindowDay[]>([]);
  const [today, setToday] = useState("");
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
      setToday(windows.today);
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

  if (!signedIn) return <Screen appBar="Book a visit"><Skeleton height={64} /><Skeleton height={180} /></Screen>;
  const tile = (on: boolean, off: boolean) => ({
    minWidth: 64,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center" as const,
    gap: 2,
    opacity: off ? 0.4 : 1,
    borderColor: on ? colors.accent : colors.borderSubtle,
    backgroundColor: on ? colors.accentHaze : colors.surface,
  });

  return (
    <Screen appBar="Book a visit" header={<PageHeader title={inspection ? (fixed.length ? "One visit for everything" : "Bring your car for a free inspection") : "Book a visit"} />}>
      <T tone="secondary">
        {inspection
          ? fixed.length ? "Pick a day and a time. We check the repair for free, then send you one total. Work starts only after you approve it." : "Pick a day and a time. We inspect the car for free, then send you one quote. Work starts only after you approve it."
          : "Pick a day and a time to bring your car in. The team confirms the price and timing when you arrive."}
      </T>
      {error ? <Notice title="Needs a check" body={error} /> : null}
      {photoFor ? <Notice title="Photo not sent" body="Your visit is booked. Only the photo did not go through." action={<Button kind="quiet" label="Send photo again" onPress={() => void addPhoto(photoFor.row, photoFor.photo)} />} /> : null}
      {done ? (
        <Notice
          title="Visit booked"
          body={`${longDay(done.day)}, ${VISIT_WINDOW_LABEL[done.window].split(", ")[1]}. Bring the car any time in that window. You can cancel below if plans change.`}
        />
      ) : ids.length ? (
        <>
          <Pane pad="inset">
            <View style={{ gap: 10 }}>
              <Kicker>Your car</Kicker>
              <T role="bodyStrong">{car.vehicle ? [car.vehicle.make, car.vehicle.model, car.vehicle.registrationNumber].filter(Boolean).join(" ") : "Add or choose a car first"}</T>
              <Button kind="quiet" label={car.vehicle ? "Change car" : "Choose a car"} onPress={() => car.vehicles.length ? setCarPicker(true) : router.push("/(tabs)/garage/add")} />
              <CarPicker visible={carPicker} cars={car.vehicles} selectedId={car.vehicle?.id ?? null} onPick={car.choose} onAdd={() => router.push("/(tabs)/garage/add")} onClose={() => setCarPicker(false)} />
              <Kicker>Services</Kicker>
              {catalogue === null ? <Skeleton height={40} /> : chosen.map((s) => <T key={s.id}>{s.name}{s.priceOnRequest ? " · free inspection, then quote" : ""}</T>)}
              {priceNow ? <T role="bodyStrong">{inspection ? `${priceNow} today, plus the repair price after the check` : priceNow}</T> : null}
              {clash ? <Notice title="Same work twice" body={clash} /> : null}
              {catalogue !== null && chosen.length !== ids.length ? <T tone="secondary">A service you picked is no longer available. Go back to Services and choose again.</T> : null}
            </View>
          </Pane>
          {openForCar ? (
            <Notice title="This car already has a visit planned" body={`${longDay(openForCar.day)}, ${VISIT_WINDOW_LABEL[openForCar.window]}. Cancel it below to choose another time.`} />
          ) : (
            <>
              <Kicker>Day</Kicker>
              {days.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {days.map((x) => {
                    const off = x.windows.every((w) => !!w.issue);
                    const l = dayLabel(x.day, today);
                    return (
                      <Pressable key={x.day} accessibilityRole="button" accessibilityState={{ selected: day === x.day, disabled: off }} disabled={off} onPress={() => { setDay(x.day); setWindow(null); }} style={tile(day === x.day, off)}>
                        <T role="label">{l.top}</T>
                        {l.bottom ? <T role="caption" tone="secondary">{l.bottom}</T> : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : (
                <Skeleton height={56} />
              )}
              {selectedDay ? (
                <>
                  <Kicker>Time</Kicker>
                  <View style={{ gap: 8 }}>
                    {selectedDay.windows.map((w) => (
                      <Pressable key={w.window} accessibilityRole="radio" accessibilityState={{ checked: window === w.window, disabled: !!w.issue }} disabled={!!w.issue} onPress={() => setWindow(w.window)} style={{ ...tile(window === w.window, !!w.issue), alignItems: "flex-start", paddingVertical: 14 }}>
                        <T role="bodyStrong">{VISIT_WINDOW_LABEL[w.window]}</T>
                        {w.issue ? <T role="caption" tone="secondary">{VISIT_WINDOW_ISSUE_TEXT[w.issue]}</T> : null}
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : null}
              {inspection ? (
                <Field label="What is the problem? (optional)" value={problem} onChangeText={setProblem} placeholder="For example: noise from the front when braking" multiline maxLength={VISIT_PROBLEM_MAX} />
              ) : null}
              {inspection ? (
                <FileUploader label="Add a photo (optional)" files={photo ? [{ blob: photo, type: photo.type }] : []} onChange={(files) => setPhoto(files[0]?.blob ?? null)} />
              ) : null}
              <Button label={inspection && !fixed.length ? "Book free inspection" : "Book visit"} busy={busy} disabled={!ready} onPress={() => void submit()} />
            </>
          )}
        </>
      ) : (
        <Button label="Choose services" onPress={() => router.navigate("/(tabs)/catalogue")} />
      )}
      <T role="heading">Your visits</T>
      {rows.length ? (
        rows.map((row) => (
          <Pane key={row.id}>
            <View style={{ gap: 6 }}>
              <Kicker tone={row.status === "expected" ? "accent" : "tertiary"}>{VISIT_STATUS_LABEL[row.status]}</Kicker>
              <T role="bodyStrong">{longDay(row.day)}</T>
              <T tone="secondary">{VISIT_WINDOW_LABEL[row.window]}</T>
              <T>{row.vehicleLabel}</T>
              {row.lines.map((l) => <T key={l.serviceId} tone="secondary">{l.name}{l.inspection ? " · free inspection" : ""}</T>)}
              {row.photo ? <T role="caption" tone="secondary">Photo sent to the studio</T> : null}
              {row.status === "expected" ? <CheckInCode id={row.id} /> : null}
              {row.status === "expected" ? <Button kind="quiet" hold label="Hold to cancel visit" disabled={busy} onPress={() => void cancel(row)} /> : null}
            </View>
          </Pane>
        ))
      ) : (
        <T tone="secondary">No visits booked yet.</T>
      )}
    </Screen>
  );
}
