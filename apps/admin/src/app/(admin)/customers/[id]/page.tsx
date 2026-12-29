"use client";

import { goBackOrTo } from "../../../../lib/go-back";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { onTheApp, planPriceToday } from "@autodeck/core";
import type { Service, Customer, Vehicle, Booking, ServiceJob, Membership, MembershipPlan, Payment, Invoice, Warranty, Protection, Notification, AuditLog } from "@autodeck/core";
import { useAdminAuth } from "../../../../lib/auth-context";
import {
  listenToAccountLeaving,
  listenToCustomer,
  listenToCustomerVehicles,
  listenToCustomerArchivedVehicles,
  listenToCustomerBookings,
  listenToCustomerJobs,
  listenToCustomerMemberships,
  listenToCustomerPayments,
  listenToCustomerInvoices,
  listenToCustomerNotifications,
  listenToCustomerAudit,
  listenToWarrantiesForVehicles,
  listenToProtectionsForVehicles,
} from "../../../../lib/customers-service";
import { httpsCallable } from "firebase/functions";
import { functions } from "../../../../lib/firebase";
import { getServicesIncludingHidden } from "../../../../lib/catalogue-service";
import { CustomerMessage } from "../../../../components/CustomerMessage";
import { getMembershipPlans, createWalkinMembership, adminUpgradeMembership, adminSellGift } from "../../../../lib/membership-service";
import { removeCustomer } from "../../../../lib/test-records-service";
import { Note } from "../../../../experience/office-kit";
import { RemovePanel } from "../../../../experience/RemovePanel";
import { CustomerView, type ContactPatch, type VehiclePatch, type NewCar } from "../../../../experience/CustomerView";

export default function CustomerDetailPage(){
 const {id}=useParams<{id:string}>();const {user,claims,loading}=useAdminAuth();
 if(loading||!user||!claims)return <p className="of-soft" role="status">Loading</p>;
 return <CustomerDetailBody key={[id,user.uid,claims.tenantId,claims.role,claims.studioId??''].join('|')}/>;
}
function CustomerDetailBody() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { claims } = useAdminAuth();
  const [loaded,setLoaded]=useState<Set<string>>(()=>new Set());
  const [customer, setCustomer] = useState<Customer | null | undefined>(undefined);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [archivedCars, setArchivedCars] = useState<Vehicle[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [audit, setAudit] = useState<AuditLog[]>([]);
  const [warranties, setWarranties] = useState<Warranty[]>([]);
  const [protections, setProtections] = useState<Array<Protection & { vehicleId: string }>>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  useEffect(() => { void getMembershipPlans().then((l) => setPlans(l.filter((p) => p.active !== false))).catch(() => setPlans([])); }, []);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { void getServicesIncludingHidden().then(setServices).catch(() => setServices([])); }, []);

  useEffect(() => {
    if(!id||!claims)return;
    let alive=true;setLoaded(new Set());
    const read=<T,>(name:string,set:(value:T)=>void)=>(value:T)=>{if(alive){set(value);setLoaded(prior=>new Set([...prior,name]));}};
    const fail=(err:Error)=>{if(alive)setError(err.message)};
    const unsubs=[
      listenToCustomer(id,read('customer',setCustomer),fail),
      listenToCustomerVehicles(id,claims.tenantId,read('vehicles',setVehicles),fail),
      listenToCustomerArchivedVehicles(id,claims.tenantId,setArchivedCars,fail),
      listenToCustomerBookings(id,claims.tenantId,read('bookings',setBookings),fail),
      listenToCustomerJobs(id,claims.tenantId,read('jobs',setJobs),fail),
      listenToCustomerMemberships(id,claims.tenantId,read('memberships',setMemberships),fail),
      listenToCustomerPayments(id,claims.tenantId,read('payments',setPayments),fail),
      listenToCustomerInvoices(id,claims.tenantId,read('invoices',setInvoices),fail),
      listenToCustomerNotifications(id,claims.tenantId,read('notifications',setNotifications),fail),
      listenToCustomerAudit(id,claims.tenantId,read('audit',setAudit),fail),
    ];
    return()=>{alive=false;unsubs.forEach(stop=>stop())};
  },[id,claims?.tenantId]);

  const [removing, setRemoving] = useState(false);
  const [erasedOn, setErasedOn] = useState<string | null>(null);
  const authUid = customer?.authUid;
  useEffect(() => { setErasedOn(null); return authUid ? listenToAccountLeaving(authUid, setErasedOn) : undefined; }, [authUid]);

  const vehicleKey = vehicles.map((v) => v.id).sort().join(",");
  useEffect(() => {
    if (!id || !claims) return undefined;
    const ids = vehicleKey ? vehicleKey.split(",") : [];
    const unsubs = [
      listenToWarrantiesForVehicles(ids, claims.tenantId, id, setWarranties, () => undefined),
      listenToProtectionsForVehicles(ids, setProtections, () => undefined),
    ];
    return () => unsubs.forEach((u) => u());
  }, [id, claims, vehicleKey]);

  if (error) return <div role="alert"><Note title="This customer could not load">{error}</Note></div>;
  if(customer&&(customer.id!==id||customer.tenantId!==claims?.tenantId))return <div role="alert"><Note title="Customer scope could not be verified" /></div>;
  if(loaded.size<9)return <p className="of-soft" role="status">Loading customer records</p>;
  if (!customer) return <Note title="Customer not found">They may have been removed or joined with another record.</Note>;

  return (
    <>
    <CustomerView
      onRemove={() => setRemoving(true)}
      leavingOn={erasedOn}
      d={{ customer, vehicles, bookings, jobs, memberships, payments, invoices, notifications, audit, warranties, protections }}
      services={services}
      plans={claims && ['admin'].includes(claims.role) ? plans : undefined}
      onSellMembership={claims && ['admin'].includes(claims.role) ? async (planId, method, reference) => { const plan = plans.find((x) => x.id === planId); await createWalkinMembership({ customerId: id, planId, method, countWash: plan ? planPriceToday(jobs, plan).countWash : null, ...(reference ? { manualReference: reference } : {}) }); } : undefined}
      onUpgradeMembership={claims && ['admin'].includes(claims.role) ? async (planId, method, reference) => { await adminUpgradeMembership({ customerId: id, planId, method, ...(reference ? { manualReference: reference } : {}) }); } : undefined}
      onSellGift={claims && ['admin'].includes(claims.role) ? async (method, reference) => adminSellGift({ customerId: id, method, ...(reference ? { manualReference: reference } : {}) }) : undefined}
      onLoadSlots={claims && ['admin'].includes(claims.role) ? async (b) => {
        const startDate = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
        const r = await httpsCallable<unknown, { slots: Array<{ date: string; startTime: string; startAt: string }> }>(functions, "getAvailability")({ serviceId: b.serviceId, studioId: b.studioId, startDate, lookAheadDays: 14, bookingId: b.id });
        return r.data.slots.filter((s) => Date.parse(s.startAt) > Date.now());
      } : undefined}
      onReschedule={claims && ['admin'].includes(claims.role) ? async (b, slot) => { await httpsCallable(functions, "rescheduleBooking")({ bookingId: b.id, newDate: slot.date, newTime: slot.startTime, idempotencyKey: `admin-${b.id}-${Date.now()}` }); } : undefined}
      onRequestPickup={claims && ['admin'].includes(claims.role) ? async (b, input) => { await httpsCallable(functions, "adminRequestPickupDrop")({ customerId: id, bookingId: b.id, kind: input.kind, address: input.address, ...(input.note ? { note: input.note } : {}) }); } : undefined}
      onBook={claims && ['admin'].includes(claims.role) ? () => router.push(`/customers/${id}/book`) : undefined}
      onSave={async (patch: ContactPatch) => {
        await httpsCallable<{ customerId: string } & ContactPatch, { updated: boolean }>(functions, "updateCustomerContact")({ customerId: id, ...patch });
      }}
      archivedCars={archivedCars}
      onAddCar={async (car: NewCar) => {
        try {
          await httpsCallable(functions, "createVehicle")({ ...car, ownerId: id });
        } catch (e) {
          const err = e as { message?: string; details?: { vehicleId?: string } };
          if (err.message === "archived-match" && err.details?.vehicleId) throw new Error("They already have this car, hidden. Bring it back under Hidden cars.");
          throw e;
        }
      }}
      onArchiveCar={async (vehicleId: string) => { await httpsCallable(functions, "archiveVehicle")({ vehicleId }); }}
      onRestoreCar={async (vehicleId: string) => { await httpsCallable(functions, "restoreVehicle")({ vehicleId }); }}
      onUploadCarPhoto={async (vehicleId: string, kind: "cover" | "rc", file: File) => {
        const contentType = file.type;
        if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) throw new Error("Use a JPEG, PNG or WebP photo.");
        if (file.size > 10 * 1024 * 1024) throw new Error("That photo is over 10 MB.");
        const issued = (await httpsCallable<{ vehicleId: string; kind: "cover" | "rc"; contentType: string }, { uploadUrl: string; path: string; requiredHeaders: Record<string, string> }>(functions, "issueVehiclePhotoUploadUrl")({ vehicleId, kind, contentType })).data;
        const put = await fetch(issued.uploadUrl, { method: "PUT", headers: issued.requiredHeaders, body: file });
        if (!put.ok) throw new Error("The photo did not upload. Try again.");
        await httpsCallable(functions, "publishVehiclePhoto")({ vehicleId, kind, path: issued.path, publish: true });
      }}
      onSaveVehicle={async (vehicleId: string, patch: VehiclePatch) => {
        await httpsCallable(functions, "updateVehicle")({ vehicleId, ...patch });
      }}
      onResolveDoc={async (doc) => {
        if (doc.kind === "rc") return (await httpsCallable<{ vehicleId: string; path: string; kind: "rc" }, { url: string }>(functions, "publishVehiclePhoto")({ vehicleId: doc.vehicleId, path: doc.path, kind: "rc" })).data.url;
        return (await httpsCallable<{ customerId: string; path: string }, { url: string }>(functions, "publishLicensePhoto")({ customerId: id, path: doc.path })).data.url;
      }}
      onBack={() => goBackOrTo(router, "/customers")}
      messages={<CustomerMessage customerId={id} onApp={onTheApp(customer)} />}
    />
    <RemovePanel person={{ id, name: customer.name || "this customer", email: customer.email, phone: customer.phone, onApp: onTheApp(customer) }} open={removing} onClose={() => setRemoving(false)} onCheck={removeCustomer} onRemove={removeCustomer} onDone={() => router.push("/customers")} />
    </>
  );
}
