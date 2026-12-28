// One customer: call, write, their cars, what is still to pay and past visits.
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../../../lib/firebase";
import { useAuth } from "../../../../hooks/useAuth";
import { useJobLabels } from "../../../../hooks/useBayNames";
import { getVehiclesForCustomer } from "../../../../lib/walkin-service";
import { listenToJobsForCustomerAtStudio } from "../../../../lib/lookup-service";
import { carFace } from "../../../../lib/job-people";
import { visitRows } from "../../../../lib/visit-rows";
import { COLLECTIONS } from "@autodeck/database";
import { recordOf, type Customer, type Vehicle, type ServiceJob } from "@autodeck/core";
import { DocPhoto } from "../../../../components/DocPhoto";
import { VisitList } from "../../../../components/VisitList";
import { FloorPage, Hall, HallWords, ListRow, Panel, Quiet, Section, TopBar } from "../../../../components/floor-kit";
import { ErrorState, LoadingState, formatPaise } from "@autodeck/ui";

export default function LookupCustomerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const auth = useAuth();
  const labelTenant = auth.status === "ready" ? auth.claims.tenantId : null;
  const labelOwner = auth.status === "ready" ? `${labelTenant}:${auth.user.uid}` : null;
  const labels = useJobLabels(auth.status === "ready" ? auth.claims.studioId : null, labelOwner, labelTenant);

  const [customer, setCustomer] = useState<Customer | null | undefined>(undefined);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id || auth.status !== "ready") return;
    void getDoc(doc(db, COLLECTIONS.customers(), id))
      .then((snap) => setCustomer(snap.exists() ? recordOf<Customer>(snap) : null))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load customer."));
  }, [id, auth.status]);

  useEffect(() => {
    if (!id || auth.status !== "ready") return;
    void getVehiclesForCustomer(auth.claims.tenantId, id)
      .then(setVehicles)
      .catch(() => undefined);
  }, [id, auth.status]);

  useEffect(() => {
    if (!id || auth.status !== "ready" || !auth.claims.studioId) return undefined;
    return listenToJobsForCustomerAtStudio(auth.claims.tenantId, auth.claims.studioId, id, setJobs, () => undefined);
  }, [id, auth.status]);

  if (error) return <ErrorState message={error} />;
  if (auth.status !== "ready" || customer === undefined) return <LoadingState />;
  if (customer === null) return <ErrorState title="Customer not found" />;

  const { here, coming, unpaid, past } = visitRows(jobs);
  const car = (vehicleId: string) => carFace(vehicles.find((v) => v.id === vehicleId) ?? jobs.find((j) => j.vehicleId === vehicleId)?.vehicleSnapshot);
  const work = (j: ServiceJob) => labels.services[j.serviceId] ?? j.lines?.[0]?.name ?? "Visit";
  const chatJob = here[0] ?? coming[0] ?? past[0];
  const back = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/lookup"));
  return (
    <View style={{ flex: 1 }}>
      <FloorPage label={customer.name} hall={<Hall low><TopBar onBack={back} /><HallWords title={customer.name} sub={customer.phone || customer.email || undefined} /></Hall>}>
        <Panel>
          {customer.phone ? <ListRow title="Call" end="Call" onPress={() => void Linking.openURL(`tel:${customer.phone}`)} /> : null}
          {chatJob ? <ListRow title="Message" end="Write" onPress={() => router.push(`/(tabs)/jobs/messages/${chatJob.id}`)} /> : null}
          <ListRow title="Sell a Club plan" sub="Paid at the counter" end="Open" onPress={() => router.push({ pathname: "/(tabs)/memberships", params: customer.phone ? { phone: customer.phone } : {} })} />
        </Panel>
        {here.length ? <Section title="Here now"><VisitList jobs={here} car={car} work={work} /></Section> : null}
        {coming.length ? <Section title="Coming in"><VisitList jobs={coming} car={car} work={work} /></Section> : null}
        {unpaid.length ? <Section title="To pay"><Panel>{unpaid.map((j) => <ListRow key={j.id} title={work(j)} sub={car(j.vehicleId).name} end={formatPaise(j.totalAmount)} onPress={() => router.push(`/(tabs)/jobs/${j.id}`)} />)}</Panel></Section> : null}
        <Section title="Cars">
          {vehicles.length ? <Panel>{vehicles.map((v) => { const f = carFace(v); return <ListRow key={v.id} look={f.look} title={f.name} sub={f.plate} end="Open" onPress={() => router.push(`/(tabs)/lookup/vehicle/${v.id}`)} />; })}</Panel> : <Quiet>No cars yet.</Quiet>}
        </Section>
        <Section title="Past visits">{past.length ? <VisitList jobs={past} car={car} work={work} past /> : <Quiet>No visits yet.</Quiet>}</Section>
        <DocPhoto label="Driving licence" doc={{ kind: "licence", customerId: id as string, path: customer.licensePhotoUrl }} />
      </FloorPage>
    </View>
  );
}
