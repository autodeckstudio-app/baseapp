// Cars at the studio for several services, waiting for one yes on one price. They have no job yet, so Today shows them here.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { carLook, type VisitIntakeOfficeRow } from "@autodeck/core";
import { useCars } from "../hooks/useCars";
import { readVisitIntakePage } from "../lib/visit-intake-service";
import { ListRow, Panel, Section } from "./floor-kit";

export const waitingFor = (r: Pick<VisitIntakeOfficeRow, "totalAmount" | "expiresAt" | "newQuoteRequestedAt">, now: number) =>
  r.totalAmount === null || r.newQuoteRequestedAt ? "Office writes the price"
    : r.expiresAt && Date.parse(r.expiresAt) <= now ? "Price ran out"
    : "Customer decides";

export function WaitingYes({ tenantId, studioId }: { tenantId: string | null; studioId: string | null }) {
  const router = useRouter();
  const [rows, setRows] = useState<VisitIntakeOfficeRow[]>([]);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    if (!studioId) return () => {};
    let live = true;
    readVisitIntakePage({ studioId }).then((p) => { if (live) { setRows(p.intakes); setFailed(false); } }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [studioId]);
  useEffect(() => {
    let stop = load();
    const timer = setInterval(() => { stop(); stop = load(); }, 60_000);
    return () => { stop(); clearInterval(timer); };
  }, [load]);
  const cars = useCars(rows.map((r) => r.vehicleId), tenantId);
  if (failed && !rows.length) return <Panel><ListRow title="Cars waiting for a yes did not load" end="Try again" onPress={() => { load(); }} /></Panel>;
  if (!rows.length) return null;
  const now = Date.now();
  return (
    <Section title="Waiting for a yes">
      <Panel>
        {rows.map((r) => { const car = cars[r.vehicleId]; return (
          <ListRow key={r.id} look={car?.look ?? carLook(null)} title={car?.name ?? (r.vehicleLabel || "Car")} sub={`${waitingFor(r, now)}\n${r.lines.map((l) => l.name).join(", ")}`} long end="Open" onPress={() => router.push("/(tabs)/estimates")} />
        ); })}
      </Panel>
    </Section>
  );
}
