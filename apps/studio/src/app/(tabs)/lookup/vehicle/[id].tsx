// One car: whose it is, whether it is here, and its past visits.
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../../../lib/firebase";
import { useAuth } from "../../../../hooks/useAuth";
import { useJobLabels } from "../../../../hooks/useBayNames";
import { listenToJobsForVehicleAtStudio } from "../../../../lib/lookup-service";
import { carFace } from "../../../../lib/job-people";
import { visitRows } from "../../../../lib/visit-rows";
import { COLLECTIONS } from "@autodeck/database";
import { recordOf, segmentLabel, type Vehicle, type Customer, type ServiceJob } from "@autodeck/core";
import { DocPhoto } from "../../../../components/DocPhoto";
import { VisitList } from "../../../../components/VisitList";
import { FloorPage, Hall, HallCar, HallWords, ListRow, Panel, Quiet, Section, TopBar } from "../../../../components/floor-kit";
import { ErrorState, LoadingState } from "@autodeck/ui";

export default function LookupVehicleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const auth = useAuth();
  const labelTenant = auth.status === "ready" ? auth.claims.tenantId : null;
  const labelOwner = auth.status === "ready" ? `${labelTenant}:${auth.user.uid}` : null;
  const labels = useJobLabels(auth.status === "ready" ? auth.claims.studioId : null, labelOwner, labelTenant);

  const [vehicle, setVehicle] = useState<Vehicle | null | undefined>(undefined);
  const [owner, setOwner] = useState<Customer | null>(null);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id || auth.status !== "ready") return;
    void getDoc(doc(db, COLLECTIONS.vehicles(), id))
      .then((snap) => setVehicle(snap.exists() ? recordOf<Vehicle>(snap) : null))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load vehicle."));
  }, [id, auth.status]);

  useEffect(() => {
    if (!vehicle) return;
    void getDoc(doc(db, COLLECTIONS.customers(), vehicle.ownerId))
      .then((snap) => setOwner(snap.exists() ? recordOf<Customer>(snap) : null))
      .catch(() => undefined);
  }, [vehicle]);

  useEffect(() => {
    if (!id || auth.status !== "ready" || !auth.claims.studioId) return undefined;
    return listenToJobsForVehicleAtStudio(auth.claims.tenantId, auth.claims.studioId, id, setJobs, () => undefined);
  }, [id, auth.status]);

  if (error) return <ErrorState message={error} />;
  if (auth.status !== "ready" || vehicle === undefined) return <LoadingState />;
  if (vehicle === null) return <ErrorState title="Car not found" />;

  const face = carFace(vehicle);
  const { here, coming, past } = visitRows(jobs);
  const work = (j: ServiceJob) => labels.services[j.serviceId] ?? j.lines?.[0]?.name ?? "Visit";
  const back = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/lookup"));
  return (
    <View style={{ flex: 1 }}>
      <FloorPage label={face.name} hall={<Hall><TopBar onBack={back} /><HallCar look={face.look} name={face.name} /><HallWords title={face.name} sub={[face.plate, vehicle.year, segmentLabel(vehicle.category)].filter(Boolean).join(", ")} /></Hall>}>
        {here.length ? <Section title="Here now"><VisitList jobs={here} car={() => face} work={work} /></Section> : null}
        {coming.length ? <Section title="Coming in"><VisitList jobs={coming} car={() => face} work={work} /></Section> : null}
        <Panel>{owner ? <ListRow title={owner.name} sub={owner.phone || undefined} end="Open" onPress={() => router.push(`/(tabs)/lookup/customer/${owner.id}`)} /> : <ListRow title="Owner not found" />}</Panel>
        <Section title="Past visits">{past.length ? <VisitList jobs={past} car={() => face} work={work} past /> : <Quiet>No visits yet.</Quiet>}</Section>
        <DocPhoto label="RC photo" doc={{ kind: "rc", vehicleId: id as string, path: vehicle.rcPhotoUrl }} />
      </FloorPage>
    </View>
  );
}
