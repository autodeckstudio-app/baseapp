import { StatePanel } from "../../../ui/StatePanel";
import {GarageDisclosure} from '../../../ui/GarageDisclosure';
// My cars (Customer design, Dec 2026): the chosen car in the studio, its story, how it is doing and its papers.
// Changing the car here changes it on every page. Papers, warranties, visits and details open the car's own page.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import type { Vehicle } from "@autodeck/core";
import { layout, space } from "@autodeck/ui/theme";
import { deleteVehiclePermanently, restoreVehicle, listenToMyArchivedVehicles, listenToMyVehicles } from "../../../lib/vehicle-service";
import { useAuth } from "../../../hooks/useAuth";
import { listOwnerKey } from "../../../lib/owner-key";
import { setActiveVehicle } from "../../../hooks/useCustomerHome";
import { CarThumb } from "../../../ui/CarThumb";
import { listenToMyJobs } from "../../../lib/job-service";
import { getServiceCatalogue } from "../../../lib/catalogue-service";
import type { ServiceJob } from "@autodeck/core";
import { ObjectHeader } from "../../../ui/ObjectHeader";
import { metrics } from "../../../lib/metrics";
import { Button, Loading, Notice, Plate, Screen, T, formatPlate } from "../../../ui/kit";
import { liveJobForCar } from "../../../lib/garage-live";
import { liveTrackTarget } from "../../../lib/bookings-view";
import { listenToMyMemberships } from "../../../lib/home-service";
import { carLook, isOutside, type Membership, type Warranty } from "@autodeck/core";
import { devGarage } from "../../../lib/dev-garage-loader";
import { listenToVehiclePapers, type MyPaper } from "../../../lib/paper-service";
import {customerErrorCopy} from '../../../lib/server-error';
import { MyCarsScene, MyCarsView, carSub } from "../../../ui/MyCarsView";
import { CarPicker } from "../../../ui/CarPicker";
import { ShowOff } from "../../../ui/ShowOff";
import { comingUp, paperRows } from "../../../lib/my-cars";
import { carLine } from "../../../lib/car-line";
import { careRings } from "../../../lib/home-care";
import { buildCarePlan } from "../../../lib/care-plan";
import { buildUpcoming } from "../../../lib/car-timeline";
import { eWarrantyCards, protectionMilestones } from "../../../lib/protection-plan";
import { listenToVehicleWarranties } from "../../../lib/warranty-service";
import { finishedAt } from "../../../lib/care-due";
import { homeCategoryTarget } from "../../../lib/home-service-navigation";
import { useVehiclePreference } from "../../../lib/active-vehicle";


export default function GarageScreen() {
  const auth = useAuth();
  const router = useRouter();
  const q = useLocalSearchParams<{ mock?: string; live?: string; empty?: string }>();
  const mock = devGarage && q.mock === "1" ? devGarage({ live: !!q.live, empty: !!q.empty }) : null; // dev preview only: loader itself is __DEV__-gated, never real data
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(mock ? mock.vehicles : null);
  const [archived,setArchived]=useState<Vehicle[]>([]);
  const [showArchived,setShowArchived]=useState(false);
  const [archiveActionError,setArchiveActionError]=useState<string|null>(null);
  const [archiveActionBusy,setArchiveActionBusy]=useState<string|null>(null);
  const [photoCleanupNote,setPhotoCleanupNote]=useState<string|null>(null);
  const [deleting, setDeleting] = useState<Vehicle | null>(null);
  const [papers, setPapers] = useState<Record<string, MyPaper[]>>({});
  const [jobs, setJobs] = useState<ServiceJob[]>(mock ? mock.jobs : []);
  const [svcMap, setSvcMap] = useState<Record<string, { id: string; name: string; category: string }>>(mock ? mock.svcMap : {});
  const [plan, setPlan] = useState<Membership | null>(mock ? mock.plan : null);
  const [error, setError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const owner = listOwnerKey(auth);
  const uid = owner?.key ?? null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  // Truthful owner states: no owner key is never reported as a connectivity
  // problem, and no cause is ruled out either. "error" = resolution failed,
  // state UNKNOWN (never show empty); "claim-required" = a claim really is
  // pending; "absent" for a customer = no profile found (setup/recovery
  // needed, nothing is linking in the background). Staff with a founded
  // absent resolution read their own legacy uid-keyed records instead.
  const ownerUnknown = auth.status === "ready" && !owner && auth.customerDocResolution === "error";
  const ownerLinking = auth.status === "ready" && !owner && auth.customerDocResolution === "claim-required";
  const ownerNoProfile = auth.status === "ready" && !owner && auth.customerDocResolution === "absent" && auth.claims.role === "customer";
  const ownerMissing = auth.status === "ready" && !owner;
  const ownerKey=JSON.stringify([uid,tenantId,auth.status==='ready'?auth.user.uid:null]);const ownerRef=useRef(ownerKey);ownerRef.current=ownerKey;const archiveLock=useRef(false),archiveGeneration=useRef(0);
  useEffect(()=>{archiveGeneration.current++;archiveLock.current=false;setArchiveActionBusy(null);return()=>{archiveGeneration.current++}},[ownerKey]);
  // Re-subscribes whenever the signed-in customer or tenant changes, and on manual retry.
  useEffect(() => {
    if(mock)return;setVehicles(null);setDeleting(null);setArchiveActionError(null);setPhotoCleanupNote(null);setError(false);if (!uid || !tenantId) return;let alive=true;
    const stop=listenToMyVehicles(uid, tenantId, (v) => {if(alive){setVehicles(v); setError(false)}}, () => {if(alive)setError(true)});return()=>{alive=false;stop()};
  }, [uid, tenantId, retryTick]);

  useEffect(() => { if(mock)return;setJobs([]);if (!uid || !tenantId) return;let alive=true;const stop=listenToMyJobs(tenantId, uid, v=>{if(alive)setJobs(v)}, () => undefined);return()=>{alive=false;stop()}; }, [uid, tenantId, retryTick]);
  // Papers for every car feed "Coming up". Deps are primitives so the listeners
  // only restart when the set of cars changes.
  const mockOn = !!mock;
  const carIds = (vehicles ?? []).map((v) => v.id).sort().join(",");
  useEffect(() => {
    setPapers({});
    if (mockOn || !uid || !tenantId || !carIds) return;
    let alive = true;
    const stops = carIds.split(",").slice(0, 6).map((vid) => listenToVehiclePapers(vid, tenantId, uid, (rows) => { if (alive) setPapers((p) => ({ ...p, [vid]: rows })); }, () => undefined));
    return () => { alive = false; stops.forEach((x) => x()); };
  }, [carIds, uid, tenantId, mockOn]);
  useEffect(() => { if(mock)return;setPlan(null);if (!uid || !tenantId) return;let alive=true;const stop=listenToMyMemberships(tenantId, uid, (ms) => {if(alive)setPlan(ms.find((m) => m.status === "active") ?? null)}, () => undefined);return()=>{alive=false;stop()}; }, [uid, tenantId, retryTick]);
  useEffect(() => { if (mock) return; void getServiceCatalogue().then((all) => { const m: Record<string, { id: string; name: string; category: string }> = {}; for (const x of all) m[x.id] = { id: x.id, name: x.name, category: x.category }; setSvcMap(m); }).catch(() => undefined); }, [retryTick]);
  useEffect(()=>{if(mock)return;setArchived([]);setShowArchived(false);if(!uid||!tenantId)return;let alive=true;const stop=listenToMyArchivedVehicles(uid,tenantId,v=>{if(alive)setArchived(v)},()=>{if(alive)setArchiveActionError("Could not load archived cars. Retry before restoring or deleting.")});return()=>{alive=false;stop()};},[uid,tenantId,retryTick]);
  async function restore(v:Vehicle){if(archiveLock.current)return;const scopeOwner=ownerKey,gen=archiveGeneration.current;const current=()=>ownerRef.current===scopeOwner&&archiveGeneration.current===gen;archiveLock.current=true;setArchiveActionBusy(v.id);setArchiveActionError(null);try{await restoreVehicle(v.id);}catch(e){if(current())setArchiveActionError(e instanceof Error?e.message:"The restore was not confirmed. Refresh before trying again.");}finally{if(current()){archiveLock.current=false;setArchiveActionBusy(null);}}}

  const { width } = useWindowDimensions(), gutter = width < 360 ? layout.screenInsetCompact : layout.screenInset;
  const [picking, setPicking] = useState(false);
  const [showing, setShowing] = useState(false);
  const preferred = useVehiclePreference(uid, tenantId);
  const list = [...(vehicles ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  // The car chosen anywhere in the app; a choice that is not one of these cars is ignored.
  const car = list.find((v) => v.id === preferred) ?? list[0] ?? null;
  const carId = car?.id ?? null;
  const [warranties, setWarranties] = useState<Warranty[]>([]);
  useEffect(() => {
    setWarranties([]);
    if (mockOn || !uid || !tenantId || !carId) return;
    let alive = true;
    const stop = listenToVehicleWarranties(carId, tenantId, uid, (rows) => { if (alive) setWarranties(rows); }, () => undefined);
    return () => { alive = false; stop(); };
  }, [carId, uid, tenantId, mockOn, retryTick]);

  // Watchdog: if the vehicles stream never delivers (no data, no error),
  // show the connection notice instead of spinning forever.
  useEffect(() => {
    if (auth.status !== "ready") return;
    if (!uid) return; // no owner key is an account state, never a connection failure
    if (vehicles !== null) return;
    const t = setTimeout(() => {
      setVehicles((v) => {
        if (v !== null) return v;
        setError(true);
        return v;
      });
    }, 8000);
    return () => clearTimeout(t);
  }, [auth.status, retryTick, vehicles]);

  if (!vehicles && !error && !ownerMissing) return <Loading label="Opening your cars" />;
  async function confirmDeletePermanently() {
    if (!deleting||archiveLock.current) return;
    const scopeOwner=ownerKey,gen=archiveGeneration.current;const current=()=>ownerRef.current===scopeOwner&&archiveGeneration.current===gen;archiveLock.current=true;
    setArchiveActionBusy(deleting.id);
    setArchiveActionError(null);
    try {
      const outcome = await deleteVehiclePermanently(deleting.id);
      if(!current())return;
      // Do not wait for the archived stream to catch up with the callable.
      setArchived((previous) => previous.filter((v) => v.id !== deleting.id));
      setDeleting(null);
      if (outcome.photoCleanupFailed) {
        // The car is deleted; only the cover-photo sweep failed. It retries
        // automatically, so say pending rather than claiming it is removed.
        setPhotoCleanupNote("Car deleted. Its cover photo could not be removed yet - we will keep trying to remove it. Documents, service history, bills and inspection photos are kept.");
      }
    } catch (e) {
      if(current())setArchiveActionError(customerErrorCopy(e instanceof Error ? e.message : "", "The delete was not confirmed. Refresh before trying again."));
    } finally {
      if(current()){archiveLock.current=false;setArchiveActionBusy(null);}
    }
  }
  const open = (tab: string) => { if (carId) router.push({ pathname: "/(tabs)/garage/[id]", params: { id: carId, tab } }); };
  const addCar = () => router.push("/(tabs)/garage/add");
  const name = car ? `${car.make ?? ""} ${car.model ?? ""}`.trim() || "Your car" : "";
  const own = jobs.filter((j) => j.vehicleId === carId);
  const live = carId ? liveJobForCar(jobs, carId) : null;
  const follow = () => { const t = live ? liveTrackTarget(live, null) : null; router.push(t ? `/(tabs)/bookings/${t}` : "/(tabs)/bookings"); };
  const cover = warranties.filter((w) => w.revokedAt === null);
  const covers = cover.map((w) => ({ ...w, category: svcMap[w.serviceId]?.category ?? "" }));
  const care = [
    ...buildUpcoming({ plan: { ...buildCarePlan({ jobs: own, services: svcMap, warranties: [] }), warranties: [] }, papers: [] }),
    ...protectionMilestones({ warranties: covers, declared: [] }),
  ];
  const carPapers = carId ? papers[carId] ?? [] : [];
  const dates = car ? comingUp({ cars: [{ id: car.id, name }], papers: carPapers, club: plan ? { name: plan.tier ?? "Club", endDate: plan.endDate } : null }) : [];
  return (
    <Screen tab appBar="My cars" {...(car ? { scene: (frame: { bar: ReactNode; gutter: number }) => <MyCarsScene look={carLook(car)} name={name} plate={formatPlate(car.registrationNumber)} gutter={frame.gutter} bar={frame.bar}
      main={live ? { label: "Follow the visit", icon: "watch", onPress: follow, testID: "car-follow" } : { label: "Show it off", icon: "share", onPress: () => setShowing(true), testID: "car-show-off" }}
      other={list.length > 1 ? { label: "Change car", icon: "swap", onPress: () => setPicking(true), testID: "car-change" } : { label: "Add a car", icon: "plus", onPress: addCar, testID: "garage-add" }} /> } : { header: <ObjectHeader object="garage" title="My cars" /> })}>
      <View style={{ gap: metrics.tabGap }}>
      {ownerUnknown ? <Notice title="Couldn't confirm your profile" body="Try again in a moment." action={<Button icon="refresh" label="Try again" onPress={() => { setError(false); setVehicles(null); setRetryTick((t) => t + 1); }} />} /> : null}
      {ownerLinking ? <Notice title="Your profile is waiting to be claimed" body="Claim it to see your cars, bookings and bills here." action={<Button label="Claim your profile" onPress={() => router.push("/(auth)/claim")} />} /> : null}
      {ownerNoProfile ? <Notice title="We couldn't find your profile" body="Try again in a moment." action={<Button icon="refresh" label="Try again" onPress={() => { setError(false); setVehicles(null); setRetryTick((t) => t + 1); }} />} /> : null}
      {error ? <Notice title="Can't load your cars" body="Check your connection and try again." action={<Button icon="refresh" label="Try again" onPress={() => { setError(false); setVehicles(null); setRetryTick((t) => t + 1); }} />} /> : null}
      {list.length === 0 && !error && !ownerUnknown && !ownerLinking && !ownerNoProfile ? (
        <StatePanel icon="garage" title="No cars yet" body="Add your car once. Bookings, bills and papers attach to it from then on." action={<Button label="Add a car" onPress={addCar} testID="garage-add" />} />
      ) : car ? (
        <MyCarsView sub={carSub(car)} car={[name, formatPlate(car.registrationNumber)].filter(Boolean).join(", ")} card={eWarrantyCards({ warranties: covers, declared: [] })[0] ?? null} gutter={gutter} visits={own.filter((j) => finishedAt(j)).length} papers={paperRows(carPapers)}
          line={carLine({ jobs: own, services: svcMap, live: live ? (isOutside(live) ? "Drying" : "At the studio") : null, care, dates })}
          care={careRings(own, svcMap, cover)} onFirst={() => router.navigate("/(tabs)/catalogue")}
          onCare={(k) => router.push(homeCategoryTarget(k === "shine" ? "washing" : k === "protection" ? "paint" : "garage") as never)} onTab={open} />
      ) : null}
      {archived.length > 0 ? (
        <View style={{ gap: space.line }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Archived cars" onPress={() => setShowArchived((v) => !v)} style={{ minHeight:48, alignSelf:"flex-start", justifyContent:"center" }}>
            <T role="caption" tone="secondary" style={{textDecorationLine:"underline"}}>Archived ({archived.length}){showArchived ? " - Hide" : ""}</T>
          </Pressable>
          {showArchived ? archived.map((v) => (
            <View key={v.id} style={{ gap: 6, paddingVertical: 6, borderTopWidth: 1, borderTopColor: "rgba(128,128,128,0.18)" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <CarThumb car={v} height={44} width={60} radius={8} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T role="heading">{`${v.make ?? ""} ${v.model ?? ""}`.trim() || "Car"}</T>
                  <Plate value={v.registrationNumber} />
                </View>
              </View>
              {deleting?.id === v.id ? (
                <View style={{ gap: 8 }}>
                  <GarageDisclosure kind="delete"/>
                  <View style={{ flexDirection: "row", flexWrap:"wrap", gap: 10 }}>
                    <Button label="Yes, delete forever" kind="danger" busy={archiveActionBusy === v.id} disabled={!!archiveActionBusy} onPress={() => void confirmDeletePermanently()} />
                    <Button label="Keep it" kind="quiet" disabled={!!archiveActionBusy} onPress={() => setDeleting(null)} />
                  </View>
                </View>
              ) : (
                <View style={{ flexDirection: "row", flexWrap:"wrap", gap: 10 }}>
                  <Button label="Restore" kind="quiet" busy={archiveActionBusy === v.id} disabled={!!archiveActionBusy} onPress={() => void restore(v)} />
                  <Button label="Delete permanently" kind="danger" disabled={!!archiveActionBusy} onPress={() => setDeleting(v)} />
                </View>
              )}
            </View>
          )) : null}
        </View>
      ) : null}
      {photoCleanupNote?<Notice title="Photo removal pending" body={photoCleanupNote} action={<Button label="Got it" kind="quiet" onPress={()=>setPhotoCleanupNote(null)}/>}/>:null}
      {archiveActionError?<Notice title="Archived cars" body={archiveActionError} action={<View style={{gap:space.line}}>{archiveActionError.includes("booking")?<Button label="Open bookings to cancel" kind="quiet" onPress={()=>router.navigate("/(tabs)/bookings")}/>:null}<Button icon="refresh" label="Retry" onPress={()=>{setArchiveActionError(null);setRetryTick(n=>n+1);}}/></View>}/>:null}
      </View>
      <CarPicker visible={picking} cars={list} selectedId={carId} onPick={(id) => void setActiveVehicle(id, uid, tenantId)} onAdd={addCar} onClose={() => setPicking(false)} />
      {car ? <ShowOff visible={showing} look={carLook(car)} name={name} onClose={() => setShowing(false)} /> : null}
    </Screen>
  );
}
