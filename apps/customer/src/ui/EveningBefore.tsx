// Bigger work can come in the evening before. The bay is kept for the booked time either way, so this is only about when the car comes.
import { useEffect, useState } from "react";
import { earlyDropFor, FIRST_STUDIO_ID, type Booking, type StudioDays } from "@autodeck/core";
import { earlyDrop, getStudioInfo } from "../lib/booking-service";
import { clockTime } from "../lib/clock";
import { dayWords } from "../lib/home-stage";
import { Panel, PanelRow } from "./floor";

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function EveningBefore({ booking, category, today }: { booking: Booking; category?: string | null | undefined; today: string }) {
  const [studio, setStudio] = useState<StudioDays | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void getStudioInfo(booking.studioId || FIRST_STUDIO_ID).then((i) => { if (alive) setStudio({ operatingHours: i.operatingHours as StudioDays["operatingHours"], holidays: i.holidays }); }).catch(() => undefined);
    return () => { alive = false; };
  }, [booking.studioId]);
  const kinds = booking.cancelCategories?.length ? booking.cancelCategories : category ? [category] : [];
  const drop = studio ? earlyDropFor(booking, kinds, studio) : null;
  if (!drop) return null;
  const chosen = Boolean(booking.dropOffDay), when = `${capital(dayWords(drop.day, today).replace(/^on /, ""))}, before we close at ${clockTime(drop.close)}`;
  const press = async () => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await earlyDrop(booking.id, chosen ? "undo" : "plan"); }
    catch (e) { setError(e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : "Not saved. Try again."); }
    finally { setBusy(false); }
  };
  return <Panel testID="evening-before">
    <PanelRow object="garage" title={chosen ? "You bring it the evening before" : "Bring it the evening before"} sub={error ?? when} word={busy ? "Saving" : chosen ? "Undo" : "Choose"} onPress={() => void press()} />
  </Panel>;
}

/** What the page and the lists say once the car is already with us. */
export const withUsWords = (b: Pick<Booking, "scheduledDate" | "scheduledTime">, today: string): { title: string; sub: string } =>
  ({ title: "Your car is with us", sub: `We start ${dayWords(b.scheduledDate, today)}, ${clockTime(b.scheduledTime)}` });
