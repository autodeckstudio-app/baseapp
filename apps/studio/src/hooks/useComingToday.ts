// Cars customers booked to bring in today (Book a visit), still expected. Refreshes each time Today is opened.
import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { VisitRequestRead } from "@autodeck/core";
import { getExpectedVisits } from "../lib/expected-visits";

export function useComingToday(studioId: string | null): VisitRequestRead[] {
  const [rows, setRows] = useState<VisitRequestRead[]>([]);
  useFocusEffect(useCallback(() => {
    if (!studioId) return undefined;
    let alive = true;
    getExpectedVisits(studioId).then((r) => alive && setRows(r.requests.filter((x) => x.status === "expected")), () => alive && setRows([]));
    return () => { alive = false; };
  }, [studioId]));
  return rows;
}
