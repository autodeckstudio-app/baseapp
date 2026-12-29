"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { samePeople, type Customer, type Membership, type ServiceJob, type Vehicle } from "@autodeck/core";
import { listenToTenantMemberships } from "../../../lib/membership-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { StaffAlertsNotice } from "../../../components/StaffAlertsNotice";
import { BoundedJobsNotice } from "../../../components/BoundedJobsNotice";
import { listenToJobs } from "../../../lib/jobs-service";
import { listenToCustomers, listenToTenantVehicles, findCustomerIdByRegistration } from "../../../lib/customers-service";
import { customerIdsForPlate, plateIndex } from "../../../lib/customer-search";
import { conversations, loadInbox } from "../../../lib/messages-service";
import { peopleOf } from "../../../lib/office-people";
import { joinCustomers, keepCustomersApart, removeCustomer } from "../../../lib/test-records-service";
import { Note } from "../../../experience/office-kit";
import { PeopleView, PersonPanel } from "../../../experience/PeopleView";
import { JoinPanel, SamePeopleRows } from "../../../experience/JoinPanel";
import { RemovePanel } from "../../../experience/RemovePanel";

export default function CustomersPage() {
  const { claims } = useAdminAuth();
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [jobs, setJobs] = useState<ServiceJob[] | undefined>(undefined);
  const [memberships, setMemberships] = useState<Membership[] | undefined>(undefined);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [missing, setMissing] = useState<Record<string, true>>({});
  const [boundedNote, setBoundedNote] = useState<string | null>(null);
  const [plateMessage, setPlateMessage] = useState<string | null>(null);
  const [at, setAt] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // The two records to compare. Without a second one, Office looks for it.
  const [pair, setPair] = useState<{ a: string; b: string | null }>({ a: "", b: null });
  const [comparing, setComparing] = useState(false);
  const [leaving, setLeaving] = useState("");
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!claims) return undefined;
    let alive = true;
    const miss = (what: string) => () => { if (alive) setMissing((m) => ({ ...m, [what]: true })); };
    const stops = [
      listenToCustomers(claims.tenantId, setCustomers, miss("Customers")),
      listenToTenantVehicles(claims.tenantId, setVehicles, miss("Cars")),
      listenToJobs(claims.tenantId, setJobs, miss("Visits and money due"), setBoundedNote),
      listenToTenantMemberships(claims.tenantId, setMemberships, miss("Club plans")),
    ];
    loadInbox().then((i) => { if (alive) setUnread(Object.fromEntries(conversations(i).map((c) => [c.customerId, c.unread]))); }, miss("Messages"));
    return () => { alive = false; stops.forEach((stop) => stop()); };
  }, [claims]);

  const people = useMemo(() => (customers ? peopleOf({ customers, vehicles, jobs, memberships, unread }) : null), [customers, vehicles, jobs, memberships, unread]);
  const mine = useMemo(() => (jobs ? jobs.filter((j) => j.customerId === at).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : null), [jobs, at]);
  const pairs = useMemo(() => samePeople(customers ?? []), [customers]);
  const plates = useMemo(() => plateIndex(vehicles), [vehicles]);
  const compare = (a: string, b: string | null) => { setPair({ a, b }); setOpen(false); setComparing(true); };
  const askRemove = (id: string) => { setLeaving(id); setOpen(false); setComparing(false); setRemoving(true); };
  const show = (id: string) => { setAt(id); setOpen(true); };

  async function findPlate(typed: string) {
    setPlateMessage(null);
    if (!claims || typed.length < 4) return;
    try {
      const id = customerIdsForPlate(typed, vehicles)[0] ?? (await findCustomerIdByRegistration(claims.tenantId, typed.toUpperCase()));
      if (!id) setPlateMessage(`No car with the plate ${typed.toUpperCase()}`);
      else if (people?.some((x) => x.id === id)) show(id);
      else router.push(`/customers/${id}`);
    } catch { setPlateMessage("That plate could not be checked"); }
  }

  const gone = Object.keys(missing);
  return (
    <>
      <PeopleView people={people ?? (missing["Customers"] ? [] : null)} plateMessage={plateMessage} onPlate={(t) => void findPlate(t)} onOpen={show}
        notice={<><StaffAlertsNotice place="people" /><BoundedJobsNotice note={boundedNote} />{gone.length ? <Note title={`${gone.join(", ")} could not load`}>Refresh to try again.</Note> : null}<SamePeopleRows pairs={pairs} onOpen={compare} /></>} />
      <PersonPanel person={people?.find((x) => x.id === at) ?? null} jobs={mine} plan={memberships?.find((m) => m.customerId === at && m.status === "active") ?? null} open={open} onClose={() => setOpen(false)} {...(at ? { onTwice: () => compare(at, null), onRemove: () => askRemove(at) } : {})} />
      <JoinPanel first={people?.find((x) => x.id === pair.a) ?? null} second={people?.find((x) => x.id === pair.b) ?? null} people={people ?? []} plates={plates} open={comparing} onClose={() => setComparing(false)}
        onLook={joinCustomers} onJoin={joinCustomers} onApart={(a, b) => keepCustomersApart({ customerIds: [a, b] })} onRemove={askRemove} />
      <RemovePanel person={people?.find((x) => x.id === leaving) ?? null} open={removing} onClose={() => setRemoving(false)} onCheck={removeCustomer} onRemove={removeCustomer} />
    </>
  );
}
