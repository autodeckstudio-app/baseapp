import {useForegroundRefresh,useForegroundNow} from './useForegroundRefresh';
import {sameAnswer} from '../lib/foreground-refresh';
// Live inputs for the customer Home, ranked by the pure projectCustomerHome.
// Every listener is scoped to the signed-in customer; the rules enforce it.
import { useEffect, useMemo, useRef, useState } from "react";
import {useVehiclePreference,setVehiclePreference,vehiclePreferenceOwner} from "../lib/active-vehicle";
import {
  projectCustomerHome,
  type ApprovalRequest,
  type Booking,
  type CustomerHomeModel,
  type Invoice,
  type Membership,
  type Protection,
  type ServiceJob,
  type Vehicle,
} from "@autodeck/core";
import { clearWatchdogErrorOnDelivery, HOME_WATCHDOG_MSG } from "../lib/home-watchdog";
import { listenToMyVehicles } from "../lib/vehicle-service";
import { getMyBookings } from "../lib/booking-service";
import { rememberVisits, visitOwner } from "../lib/visit-snapshot";
import { listenToVehicleProtections } from "../lib/protection-service";
import {
  listenToMyIssuedInvoices,
  listenToMyJobs,
  listenToMyMemberships,
  listenToMyPendingApprovals,
} from "../lib/home-service";

export async function setActiveVehicle(id:string,customerId?:string|null,tenantId?:string|null):Promise<void>{const owner=vehiclePreferenceOwner(customerId??null,tenantId??null);if(owner)await setVehiclePreference(owner,id);}

export interface CustomerHomeState {
  model: CustomerHomeModel | null;
  bookings: Booking[];
  error: string | null;
  jobs: ServiceJob[];
  refresh: () => void;
  selectVehicle: (id: string) => void;
}

export function useCustomerHome(uid: string | null, tenantId: string | null, firstName?: string | null): CustomerHomeState {
  const owner=uid&&tenantId?`${tenantId}:${uid}`:tenantId?`${tenantId}:pending`:null;
  const [stateOwner,setStateOwner]=useState(owner);
  const lastReset=useRef({owner,tick:0});
  const [foregroundTick,setForegroundTick]=useState(0);
  const now=useForegroundNow(owner);
  const foregroundOwner=useRef<string|null>(null);
  useForegroundRefresh(()=>{if(foregroundOwner.current!==owner){foregroundOwner.current=owner;return;}setForegroundTick(t=>t+1)},owner);
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [protections, setProtections] = useState<Protection[]>([]);
  const preferred=useVehiclePreference(uid,tenantId);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const delivered = useRef(false);
  const [coreReady, setCoreReady] = useState(false);

  // Watchdog: if no listener has delivered within 8s (e.g. the watch stream
  // never establishes on a flaky network), stop waiting and render with the
  // error caption instead of spinning forever.
  useEffect(() => {
    if (!uid || !tenantId) return;
    delivered.current = false;
    setCoreReady(false);
    const t = setTimeout(() => {
      if (delivered.current) return;
      setError((e) => e ?? HOME_WATCHDOG_MSG);
      setVehicles((v) => v ?? []);
      setCoreReady(true);
    }, 8000);
    return () => clearTimeout(t);
  }, [uid, tenantId, tick]);

  // Claim-pending session: signed in with claims but no customer doc yet
  // (staff-first record not claimed). There is nothing to listen to, so
  // resolve the designed empty model immediately - without this, vehicles
  // stays null, coreReady stays false, and Home hangs on the skeleton
  // forever (the 8s watchdog below also arms only when uid exists).
  useEffect(() => {
    if (uid || !tenantId) return;
    setVehicles([]);
    setCoreReady(true);
  }, [uid, tenantId]);

  useEffect(() => {
    if(lastReset.current.owner!==owner||lastReset.current.tick!==tick){setVehicles(null);setBookings([]);setJobs([]);setApprovals([]);setInvoices([]);setMemberships([]);setProtections([]);setError(null);setStateOwner(owner);lastReset.current={owner,tick};}if (!uid || !tenantId){if(tenantId){setVehicles([]);setCoreReady(true)}return;}
    const settled = new Set<string>();
    const failedSources=new Set<string>();
    let active = true;
    const settle = (source: string, success = true) => {
      if (!active) return;
      if (success) failedSources.delete(source);
      settled.add(source);
      if (settled.size === 6) { delivered.current = true; setCoreReady(true); setError(e=>failedSources.size?clearWatchdogErrorOnDelivery(e):null); }
    };
    const failFor = (src: string) => (e?: unknown) => {
    if(!active)return;
    // eslint-disable-next-line no-console
    console.warn("[home] listener failed:", src, e);
    failedSources.add(src);
    settle(src, false);
    setError("Some of your home details could not load. Try refreshing.");
    // Never leave vehicles null on a listener error: a null model keeps the
    // Home on the loading spinner forever. Empty data + the error caption is
    // always better than a silent hang.
    setVehicles((v) => v ?? []);
  };
    const subs = [
      listenToMyVehicles(uid, tenantId, (v) => { if(!active)return;setVehicles(old=>sameAnswer(old,v)); settle("cars"); }, failFor("cars")),
      listenToMyJobs(tenantId, uid, (v) => { if(!active)return;rememberVisits(visitOwner(tenantId,uid),{jobs:v});setJobs(old=>sameAnswer(old,v)); settle("visits"); }, failFor("visits")),
      listenToMyPendingApprovals(tenantId, uid, (v) => { if(!active)return;setApprovals(old=>sameAnswer(old,v)); settle("approvals"); }, failFor("approvals")),
      listenToMyIssuedInvoices(tenantId, uid, (v) => { if(!active)return;setInvoices(old=>sameAnswer(old,v)); settle("bills"); }, failFor("bills")),
      listenToMyMemberships(tenantId, uid, (v) => { if(!active)return;setMemberships(old=>sameAnswer(old,v)); settle("memberships"); }, failFor("memberships")),
    ];
    getMyBookings(uid, tenantId).then((v) => { if (active) { rememberVisits(visitOwner(tenantId,uid),{bookings:v});setBookings(old=>sameAnswer(old,v)); settle("bookings"); } }).catch(failFor("bookings"));
    return () => { active = false; subs.forEach((u) => u()); };
  }, [uid, tenantId, tick, foregroundTick]);

  const model = useMemo(
    () =>
      stateOwner!==owner || vehicles === null || !coreReady
        ? null
        : projectCustomerHome({
            firstName: firstName ?? null,
            vehicles,
            preferredVehicleId: preferred,
            bookings,
            jobs,
            approvals,
            invoices,
            protections,
            memberships,
            now: new Date(now),
          }),
    [stateOwner,owner,now,vehicles, coreReady, preferred, bookings, jobs, approvals, invoices, protections, memberships, firstName],
  );

  const activeId = model?.activeVehicle?.id ?? null;
  useEffect(() => {
    setProtections([]);if (!uid || !tenantId || !activeId) return;let alive=true;
    const stop=listenToVehicleProtections(activeId, tenantId, uid, v=>{if(alive)setProtections(old=>sameAnswer(old,v))}, () => {if(alive)setProtections([])});return()=>{alive=false;stop()};
  }, [uid, tenantId, activeId]);

  const selectVehicle = (id: string) => {
    if (!uid || !tenantId || !vehicles?.some(v => v.id === id && v.deletedAt === null)) return;
    void setActiveVehicle(id,uid,tenantId).catch(() => setError("Car selected for this screen, but the choice could not be saved on this device."));
  };
  return { model, bookings:stateOwner===owner?bookings:[], jobs:stateOwner===owner?jobs:[], error, refresh: () => setTick((t) => t + 1), selectVehicle };
}
