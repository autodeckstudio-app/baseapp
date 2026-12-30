// Permanent service history. Keyed by vehicleId only and built from the
// customer's own jobs and invoices, so it still works after the car document
// is deleted (the garage room returns "Vehicle not found" in that case).
// Contract assumed: jobs/invoices keep their vehicleId, tenantId and customerId.
import { hasArrived } from "../../../lib/car-timeline";
import { visitAlso, visitServices, visitTitle } from "../../../lib/visit-services";
import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc } from "firebase/firestore";
import { isClubSale, type Invoice, type ServiceJob, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { Button, Loading, Notice, PageHeader, Screen } from "../../../ui/kit";
import { Panel, PanelRow, Section } from "../../../ui/floor";
import { StatePanel } from "../../../ui/StatePanel";
import { HistoryVisitRow } from "../../../ui/HistoryVisitRow";
import { CAR_REPORT_RELEASE_ENABLED } from "../../../lib/release-gates";
import { CarReportShare } from "../../../ui/CarReportShare";
import { db } from "../../../lib/firebase";
import { useAuth } from "../../../hooks/useAuth";
import { listenToJobsForVehicle, listenToMyJobs } from "../../../lib/job-service";
import { listenToInvoicesForVehicle, listenToMyInvoices } from "../../../lib/invoice-service";
import { invoiceHref } from "../../../lib/invoice-display";
import { getServiceCatalogue } from "../../../lib/catalogue-service";

export default function ServiceHistoryScreen() {
  const { vehicleId } = useLocalSearchParams<{ vehicleId: string }>();
  const auth = useAuth();
  const router = useRouter();
  const [jobs, setJobs] = useState<ServiceJob[] | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [vehicle, setVehicle] = useState<{ make: string; model: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const owner=auth.status==='ready'&&auth.customerDocId?`${auth.claims.tenantId}:${auth.customerDocId}`:null;
  useEffect(() => {
    setJobs(null);setInvoices([]);setVehicle(null);
    if (auth.status !== "ready" || !auth.customerDocId) return undefined;
    setError(null);
    let alive=true;const fail = () => {if(alive)setError("Could not load service history. Check your connection and retry.");};
    const a = vehicleId ? listenToJobsForVehicle(vehicleId, auth.claims.tenantId, auth.customerDocId, v=>{if(alive)setJobs(v)}, fail):listenToMyJobs(auth.claims.tenantId,auth.customerDocId,v=>{if(alive)setJobs(v)},fail);
    const b = vehicleId ? listenToInvoicesForVehicle(vehicleId, auth.claims.tenantId, auth.customerDocId, v=>{if(alive)setInvoices(v)}, fail):listenToMyInvoices(auth.claims.tenantId,auth.customerDocId,v=>{if(alive)setInvoices(v)},fail);
    return () => { alive=false;a(); b(); };
  }, [vehicleId, owner, tick]);

  useEffect(() => {
    void getServiceCatalogue().then((all) => setNames(Object.fromEntries(all.map((s) => [s.id, s.name])))).catch(() => undefined);
  }, []);

  // Car label, best effort: live vehicle doc, else deletedVehicles/{id}
  // (owner-readable snapshot, backend contract), else "Removed car".
  useEffect(() => {
    setVehicle(null);if (!vehicleId||!owner) return;
    let alive = true;
    const pick = (d: unknown) => {
      const x = d as Partial<Vehicle> & { vehicleSnapshot?: { make?: string; model?: string }; snapshot?: { make?: string; model?: string } };
      const src = x.make ? x : (x.vehicleSnapshot ?? x.snapshot);
      return src?.make ? { make: src.make, model: src.model ?? "" } : null;
    };
    void getDoc(doc(db, COLLECTIONS.vehicles(), vehicleId))
      .then((s) => (s.exists() ? pick(s.data()) : null), () => null)
      .then(async (live) => {
        if (live) return live;
        return getDoc(doc(db, COLLECTIONS.deletedVehicles(), vehicleId)).then((s) => (s.exists() ? pick(s.data()) : null), () => null);
      })
      .then((v) => { if (alive) setVehicle(v); });
    return () => { alive = false; };
  }, [vehicleId,owner]);

  if (error) return <Screen><Notice title="History unavailable" body={error} action={<Button icon="refresh" label="Retry" onPress={() => setTick((n) => n + 1)} />} /></Screen>;
  if (auth.status !== "ready" || jobs === null) return <Loading label="Opening service history" />;

  const visits = jobs.filter(hasArrived);
  const loose = invoices.filter((inv) => !jobs.some((j) => j.id === inv.jobId));
  return (
    <Screen header={<PageHeader title={!vehicleId ? "Bills and past visits" : vehicle ? `${vehicle.make} ${vehicle.model}` : "Removed car"} sub={visits.length === 1 ? "1 visit" : `${visits.length} visits`} />}>
      {visits.length === 0 ? (
        <StatePanel compact icon="bookings" title="No visits yet" body="Every visit and its bill are kept here." />
      ) : (
        <Panel>
          {visits.map((job) => {
            const invoice = invoices.find((x) => x.jobId === job.id);
            const svc = visitServices(job, invoice, names);
            const also = visitAlso(svc);
            return (
              <HistoryVisitRow
                key={job.id}
                at={job.sealedAt ?? job.createdAt}
                title={visitTitle(svc)}
                caption={[also,!vehicleId?((job as unknown as {vehicleSnapshot?:{make:string;model:string;registrationNumber:string}}).vehicleSnapshot?.registrationNumber):null].filter(Boolean).join(", ")}
                status={job.status}
                onPress={job.bookingId ? () => router.push(`/(tabs)/bookings/${job.bookingId}`) : undefined}
                bill={invoice ? { label: `View bill ${invoice.invoiceNumber}`, testID: `history-invoice-${invoice.id}`, onPress: () => router.push(invoiceHref(invoice.id)) } : null}
              />
            );
          })}
        </Panel>
      )}
      {loose.length ? <Section name="Other bills"><Panel>{loose.map((inv) => <PanelRow key={inv.id} object="document" title={`Bill ${inv.invoiceNumber}`} sub={inv.vehicleSnapshot?.registrationNumber ?? (isClubSale(inv) ? "AutoDeck Club plan" : inv.storeOrderId ? "From the store" : "Recorded visit")} word="Open" onPress={() => router.push(invoiceHref(inv.id))} />)}</Panel></Section> : null}
      {CAR_REPORT_RELEASE_ENABLED && vehicleId && vehicle && jobs.length > 0 ? <CarReportShare vehicleId={vehicleId} carName={`${vehicle.make} ${vehicle.model}`.trim()} /> : null}
    </Screen>
  );
}
