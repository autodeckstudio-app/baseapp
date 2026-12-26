import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import type { Service } from "@autodeck/core";
import { bookingExtras } from "../lib/booking-selection";
import { getServiceCatalogue } from "../lib/catalogue-service";
import { kindOf, kindWords } from "../lib/services-area";
import { Panel, PanelRow } from "./floor";

/** They chose the wash first and the film once it is here: the order is placed, and this picks the time for the rest. */
export function NextVisit({ ids, vehicleId }: { ids: string | undefined; vehicleId: string }) {
  const router = useRouter(), [work, setWork] = useState<Service[]>([]);
  useEffect(() => {
    const wanted = bookingExtras(ids) ?? [];
    if (!wanted.length) return;
    let alive = true;
    getServiceCatalogue().then((all) => { if (alive) setWork(wanted.flatMap((id) => all.find((s) => s.id === id) ?? [])); }, () => undefined);
    return () => { alive = false; };
  }, [ids]);
  const [main, ...extras] = work;
  if (!main) return null;
  return <Panel testID="rest-visit"><PanelRow object={kindWords(kindOf(main)).object} title={work.map((s) => s.name).join(" and ")} sub="This can be done now" word="Pick a time" onPress={() => router.push({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId: main.id, vehicleId, ...(extras.length ? { extras: extras.map((s) => s.id).join(",") } : {}) } })} /></Panel>;
}
