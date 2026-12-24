// Visits as rows: now or past, for a customer or a car.
import { useState } from "react";
import { useRouter } from "expo-router";
import type { ServiceJob } from "@autodeck/core";
import { formatPaise } from "@autodeck/ui";
import type { CarFace } from "../lib/job-people";
import { STEP_NOW, carStep } from "../lib/today-list";
import { ListRow, Panel } from "./floor-kit";

const SHORT = 6;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

export function VisitList({ jobs, car, work, past }: { jobs: ServiceJob[]; car: (vehicleId: string) => CarFace; work: (j: ServiceJob) => string; past?: boolean }) {
  const router = useRouter();
  const [all, setAll] = useState(false);
  return (
    <Panel>
      {(all ? jobs : jobs.slice(0, SHORT)).map((j) => (
        <ListRow key={j.id} paint={past ? undefined : car(j.vehicleId).paint} title={past ? work(j) : car(j.vehicleId).name} sub={past ? `${day(j.scheduledAt)}${j.status === "CANCELLED" ? ", cancelled" : ""}` : work(j)}
          end={past ? formatPaise(j.totalAmount) : STEP_NOW[carStep(j)]} tone="ink" onPress={() => router.push(`/(tabs)/jobs/${j.id}`)} />
      ))}
      {jobs.length > SHORT ? <ListRow title={all ? "Show fewer" : `Show all ${jobs.length}`} onPress={() => setAll((v) => !v)} /> : null}
    </Panel>
  );
}
