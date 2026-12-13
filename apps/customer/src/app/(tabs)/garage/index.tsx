import { StatePanel } from "../../../ui/StatePanel";
import {GarageDisclosure} from '../../../ui/GarageDisclosure';
import {GarageActions} from '../../../ui/GarageActions';
import { JourneySheet } from "../../../ui/JourneySheet";
// Garage: one lead car with its state, the rest compact (spec §6.4).
// Choosing a car makes it the active one on Home and opens its room.
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { segmentLabel } from "@autodeck/core";
import type { Vehicle } from "@autodeck/core";
import { space } from "@autodeck/ui/theme";
import { Icon, useExperienceTheme } from "@autodeck/ui/native";
import { deleteVehiclePermanently, restoreVehicle, listenToMyArchivedVehicles, listenToMyVehicles } from "../../../lib/vehicle-service";
import { useAuth } from "../../../hooks/useAuth";
import { listOwnerKey } from "../../../lib/owner-key";
import { setActiveVehicle } from "../../../hooks/useCustomerHome";
import { CarThumb } from "../../../ui/CarThumb";
import { glassPane } from "../../../lib/glass-pane";
import { FilterPills } from "../../../ui/FilterPills";
import { compactDueChip, dueChip } from "../../../lib/garage-due";
import { listenToMyJobs } from "../../../lib/job-service";
import { getServiceCatalogue } from "../../../lib/catalogue-service";
import type { ServiceJob } from "@autodeck/core";
import { metrics } from "../../../lib/metrics";
import { Button, Loading, Notice, Plate, PageHeader, Screen, T } from "../../../ui/kit";
import { FloorCar } from "../../../ui/GarageShowroom";
import { useSegmentSwipe } from "../../../lib/segment-swipe";
import { garageBrands, garageCarsForBrand } from "../../../lib/garage-brands";
import { CareRing } from "../../../ui/CareRing";
import { careRing, jobStep, liveJobForCar, LIVE_STEP_NAMES, readyBy } from "../../../lib/garage-live";
import { liveTrackTarget } from "../../../lib/bookings-view";
import { listenToMyMemberships } from "../../../lib/home-service";
import type { Membership } from "@autodeck/core";
import { devGarage, devGarageDetail } from "../../../lib/dev-garage-loader";
import { listenToVehiclePapers, type MyPaper } from "../../../lib/paper-service";
import { GarageCarSheet } from "../../../ui/GarageCarSheet";
import {customerErrorCopy} from '../../../lib/server-error';


function DueChip({ text }: { text: string }) {
  return (
    <View accessible accessibilityLabel={text} style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 9999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: "#FFFFFF", maxWidth: 180 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#EC8638" }} />
      <Text numberOfLines={1} style={{ color: "#1D1B26", fontSize: 11, fontWeight: "700", flexShrink: 1 }}>{compactDueChip(text)}</Text>
    </View>
  );
}

export default function GarageScreen() {
  const { colors: ink, name: themeName } = useExperienceTheme();
  const auth = useAuth();
  const router = useRouter();
  const q = useLocalSearchParams<{ mock?: string; live?: string; pick?: string; empty?: string }>();
  const mock = devGarage && q.mock === "1" ? devGarage({ live: !!q.live, empty: !!q.empty }) : null; // dev preview only: loader itself is __DEV__-gated, never real data
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(mock ? mock.vehicles : null);
  const [archived,setArchived]=useState<Vehicle[]>([]);
  const [showArchived,setShowArchived]=useState(false);
  const [archiveActionError,setArchiveActionError]=useState<string|null>(null);
  const [archiveActionBusy,setArchiveActionBusy]=useState<string|null>(null);
  const [photoCleanupNote,setPhotoCleanupNote]=useState<string|null>(null);
  const [deleting, setDeleting] = useState<Vehicle | null>(null);
  const [pick, setPick] = useState<string | null>(mock ? q.pick ?? null : null);
  // Car preview pop-up: tapping a stacked card opens it; tapping outside closes it.
  const [sheet, setSheet] = useState<Vehicle | null>(null);
  const [sheetPapers, setSheetPapers] = useState<MyPaper[] | null>(null);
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
    if(mock)return;setVehicles(null);setPick(null);setDeleting(null);setArchiveActionError(null);setPhotoCleanupNote(null);setError(false);if (!uid || !tenantId) return;let alive=true;
    const stop=listenToMyVehicles(uid, tenantId, (v) => {if(alive){setVehicles(v); setError(false)}}, () => {if(alive)setError(true)});return()=>{alive=false;stop()};
  }, [uid, tenantId, retryTick]);

  useEffect(() => { if(mock)return;setJobs([]);if (!uid || !tenantId) return;let alive=true;const stop=listenToMyJobs(tenantId, uid, v=>{if(alive)setJobs(v)}, () => undefined);return()=>{alive=false;stop()}; }, [uid, tenantId, retryTick]);
  // Documents for the car preview pop-up: load when a card opens, drop on close.
  // Deps are primitives: the dev sample objects are rebuilt every render, so an
  // object dep would re-fire (and re-set state) forever.
  const mockOn = !!mock;
  const sheetId = sheet?.id ?? null;
  useEffect(() => {
    if (!sheetId) { setSheetPapers(null); return; }
    if (mockOn) { setSheetPapers(devGarageDetail ? devGarageDetail(sheetId).papers : []); return; }
    setSheetPapers(null);
    if (!uid || !tenantId) return;
    let alive = true;
    const stop = listenToVehiclePapers(sheetId, tenantId, uid, (rows) => { if (alive) setSheetPapers(rows); }, () => { if (alive) setSheetPapers([]); });
    return () => { alive = false; stop(); };
  }, [sheetId, mockOn, uid, tenantId]);
  useEffect(() => { if(mock)return;setPlan(null);if (!uid || !tenantId) return;let alive=true;const stop=listenToMyMemberships(tenantId, uid, (ms) => {if(alive)setPlan(ms.find((m) => m.status === "active") ?? null)}, () => undefined);return()=>{alive=false;stop()}; }, [uid, tenantId, retryTick]);
  useEffect(() => { if (mock) return; void getServiceCatalogue().then((all) => { const m: Record<string, { id: string; name: string; category: string }> = {}; for (const x of all) m[x.id] = { id: x.id, name: x.name, category: x.category }; setSvcMap(m); }).catch(() => undefined); }, [retryTick]);
  useEffect(()=>{if(mock)return;setArchived([]);setShowArchived(false);if(!uid||!tenantId)return;let alive=true;const stop=listenToMyArchivedVehicles(uid,tenantId,v=>{if(alive)setArchived(v)},()=>{if(alive)setArchiveActionError("Could not load archived cars. Retry before restoring or deleting.")});return()=>{alive=false;stop()};},[uid,tenantId,retryTick]);
  async function restore(v:Vehicle){if(archiveLock.current)return;const scopeOwner=ownerKey,gen=archiveGeneration.current;const current=()=>ownerRef.current===scopeOwner&&archiveGeneration.current===gen;archiveLock.current=true;setArchiveActionBusy(v.id);setArchiveActionError(null);try{await restoreVehicle(v.id);}catch(e){if(current())setArchiveActionError(e instanceof Error?e.message:"The restore was not confirmed. Refresh before trying again.");}finally{if(current()){archiveLock.current=false;setArchiveActionBusy(null);}}}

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

  const { height: winH } = useWindowDimensions();

  const brandKeys = garageBrands([...(vehicles ?? [])].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))).map(b=>b.key);
  const brandSwipe = useSegmentSwipe(["__all__", ...brandKeys], () => pick ?? "__all__", key => setPick(key === "__all__" ? null : key));
  if (!vehicles && !error && !ownerMissing) return <Loading label="Opening your garage" />;
  const open = (v: Vehicle) => {
    void setActiveVehicle(v.id,uid,tenantId);
    setSheet(v);
  };
  const openRoom = (v: Vehicle) => {
    setSheet(null);
    router.push({ pathname: "/(tabs)/garage/[id]", params: { id: v.id } });
  };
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
  const list = [...(vehicles ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const brands = garageBrands(list);
  const sel = pick && brands.some((b) => b.key === pick) ? pick : null;
  const filtered = garageCarsForBrand(list, sel);
  const one = sel && filtered.length === 1 ? filtered[0] ?? null : null;
  const light = themeName === "light";
  const chip = (v: Vehicle) => dueChip(jobs, v.id, svcMap);
  // One chip on the card, nothing below it: Track when the car is in the bay, otherwise what is due.
  // The Track action is a button of its own, so it sits beside the car card,
  // never inside it (a button inside a button breaks the web page).
  const trackAction = (v: Vehicle) => {
    const lj = liveJobForCar(jobs, v.id);
    return lj ? <Pressable accessibilityRole="button" accessibilityLabel="Track" hitSlop={8} onPress={() => { const t = liveTrackTarget(lj, null); router.push(t ? `/(tabs)/bookings/${t}` : "/(tabs)/bookings"); }} style={{ borderRadius: 9999, paddingHorizontal: 14, minHeight: 44, justifyContent: "center", backgroundColor: "rgba(255,255,255,0.92)" }}><Text style={{ color: "#1D1B26", fontSize: 12, fontWeight: "800" }}>{`${lj.visitId?"Visit status":LIVE_STEP_NAMES[jobStep(lj.status)]} · Track`}</Text></Pressable> : null;
  };
  const overlay = (v: Vehicle) => (liveJobForCar(jobs, v.id) ? null : chip(v) ? <DueChip text={chip(v)!} /> : null);


  return (
    <Screen appBar="My cars" header={<PageHeader title="My cars" sub="Service history, warranties and papers."/>}>
      <View testID="garage-swipe-area" {...brandSwipe.handlers} style={[{ gap: 20, minHeight: Math.max(winH - 240, 400) }, brandSwipe.style]}>
      {ownerUnknown ? <Notice title="Couldn't confirm your profile" body="Try again in a moment." action={<Button icon="refresh" label="Try again" onPress={() => { setError(false); setVehicles(null); setRetryTick((t) => t + 1); }} />} /> : null}
      {ownerLinking ? <Notice title="Your profile is waiting to be claimed" body="Claim it to see your cars, bookings and bills here." action={<Button label="Claim your profile" onPress={() => router.push("/(auth)/claim")} />} /> : null}
      {ownerNoProfile ? <Notice title="We couldn't find your profile" body="Try again in a moment." action={<Button icon="refresh" label="Try again" onPress={() => { setError(false); setVehicles(null); setRetryTick((t) => t + 1); }} />} /> : null}
      {error ? <Notice title="Can't load your cars" body="Check your connection and try again." action={<Button icon="refresh" label="Try again" onPress={() => { setError(false); setVehicles(null); setRetryTick((t) => t + 1); }} />} /> : null}
      {list.length > 0 ? (
        <FilterPills fixedFirst items={[{ key: null as string | null, label: "All" }, ...brands.map((b) => ({ key: b.key as string | null, label: b.label }))]} value={sel} onChange={setPick} flat trailing={<Pressable accessibilityRole="button" accessibilityLabel="Add a car" onPress={() => router.push("/(tabs)/garage/add")} style={{ paddingHorizontal: 2, paddingVertical: 9, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4 }}><Text style={{ color: ink.premium, fontSize: 16, fontWeight: "800" }}>+</Text><Text style={{ color: ink.textPrimary, fontSize: 13, fontWeight: "700" }}>Add car</Text></Pressable>} />
      ) : null}
      {list.length === 0 && !error && !ownerUnknown && !ownerLinking && !ownerNoProfile ? (
        <StatePanel icon="garage" title="No cars yet" body="Add your car once. Bookings, bills and papers attach to it from then on." action={<Button label="Add a car" onPress={() => router.push("/(tabs)/garage/add")} testID="garage-add" />} />
      ) : filtered.length > 0 ? (
        <View style={{ gap: metrics.sectionGap }}>
          <View testID="garage-car-stack" style={{gap:20}}>
            {filtered.map(v=>{const action=trackAction(v);return <View key={v.id} style={{gap:8}}><FloorCar car={v} width="100%" height={metrics.heroTall+40} focused onOpen={open} chip={overlay(v)}/>{action?<View style={{alignItems:"flex-end"}}>{action}</View>:null}</View>;})}
          </View>
          {sel && careRing(plan) ? (() => {
            const r = careRing(plan)!;
            return (
              <View style={{ ...glassPane(light), padding: metrics.cardPad, flexDirection: "row", alignItems: "center", gap: 14 }}>
                <CareRing fraction={r.fraction} left={r.left} total={r.total} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ color: "#EC8638", fontSize: 11, fontWeight: "800", letterSpacing: 1.2 }}>CARE PLAN</Text>
                  <Text numberOfLines={1} style={{ color: ink.textPrimary, fontSize: 16, fontWeight: "800" }}>{r.line}</Text>
                  <Text style={{ color: ink.textSecondary, fontSize: 13 }}>{r.sub}</Text>
                </View>
              </View>
            );
          })() : null}
        </View>
      ) : null}
      {list.length > 0 ? (
        <GarageActions onBook={() => router.navigate("/(tabs)/catalogue")} onHistory={() => router.push(one ? { pathname: "/(tabs)/garage/history", params: { vehicleId: one.id } } : "/(tabs)/garage/history")} />
      ) : null}
      <JourneySheet kind="garage"/>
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
      <GarageCarSheet car={sheet} onClose={() => setSheet(null)} onOpenRoom={openRoom} jobs={jobs} svcNames={Object.fromEntries(Object.values(svcMap).map((s) => [s.id, s.name]))} papers={sheetPapers} />
      {photoCleanupNote?<Notice title="Photo removal pending" body={photoCleanupNote} action={<Button label="Got it" kind="quiet" onPress={()=>setPhotoCleanupNote(null)}/>}/>:null}
      {archiveActionError?<Notice title="Archived cars" body={archiveActionError} action={<View style={{gap:space.line}}>{archiveActionError.includes("booking")?<Button label="Open bookings to cancel" kind="quiet" onPress={()=>router.navigate("/(tabs)/bookings")}/>:null}<Button icon="refresh" label="Retry" onPress={()=>{setArchiveActionError(null);setRetryTick(n=>n+1);}}/></View>}/>:null}
      </View>
    </Screen>
  );
}
