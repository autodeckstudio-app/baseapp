import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { space } from "@autodeck/ui/theme";
import { CHARGE_REASON, linePaidPaise, removalProblem, type Booking, type ServiceJob } from "@autodeck/core";
import { removeBookingService, type RemovalPreview } from "../lib/booking-service";
import { Button, Kicker, LinkAction, Notice, Pane, Row, T, rupees } from "./kit";

const said = (e: unknown) => { const m = e instanceof Error ? e.message : ""; return m && !/^internal$/i.test(m) ? m : "Check your connection and try again. Nothing is changed."; };

/** A visit with several services: let one go and keep the rest. The server works out the money before anything changes. */
export function TakeServiceOff({ booking, job, onMove, onAsk, onBook, onDone }: { booking: Booking; job: Pick<ServiceJob, "status" | "visitId"> | null; onMove?: (() => void) | undefined; onAsk: () => void; onBook: (serviceId: string) => void; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState<RemovalPreview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** Taken off a moment ago: it can go to another day, which is how one service of a visit is moved. */
  const [off, setOff] = useState<{ booking: string; id: string; name: string } | null>(null);
  const lock = useRef(false), shown = useRef(booking.id);
  shown.current = booking.id;
  useEffect(() => { setOpen(false); setLook(null); setProblem(null); }, [booking.id, booking.updatedAt]);
  if (off?.booking === booking.id) return <Notice title={`${off.name} is off this visit`} action={
    <View style={{ gap: space.breath }}>
      <Button label="Book it for another day" onPress={() => onBook(off.id)} />
      <Button label="Not now" kind="quiet" onPress={() => setOff(null)} />
    </View>} />;
  if (!job || removalProblem(booking, { by: "customer", jobStatus: job.status, joined: Boolean(job.visitId), nowMs: Date.now() })) return null;

  async function run(serviceId: string, seen?: RemovalPreview) {
    if (lock.current) return;
    lock.current = true; setBusy(serviceId); setProblem(null);
    const id = booking.id;
    try {
      const answer = await removeBookingService(id, serviceId, seen);
      if (shown.current !== id) return;
      if (seen) { setOff({ booking: id, id: serviceId, name: seen.name }); setOpen(false); setLook(null); onDone(); } else setLook(answer);
    } catch (e) {
      if (shown.current === id) { setProblem(said(e)); if (seen) setLook(null); }
    } finally { lock.current = false; setBusy(null); }
  }

  if (!open) return <Button label="Move or take one service off" kind="quiet" onPress={() => setOpen(true)} />;
  if (look) return (
    <Notice title={`Take ${look.name} off?`} body="The rest of your visit goes ahead." action={
      <View style={{ gap: space.breath }}>
        {look.feePaise > 0 ? <Row title="Cancellation charge" detail={`${booking.order?.items.some((x) => x.serviceId === look.serviceId) ? CHARGE_REASON.order : CHARGE_REASON.time}.`} trailing={<T role="bodyStrong">{rupees(look.feePaise)}</T>} /> : <Row title="Cancellation charge" trailing={<T role="bodyStrong">None</T>} />}
        {look.refundPaise > 0 ? <Row title="Your refund" detail="Back to the way you paid, once the studio approves it." trailing={<T role="bodyStrong">{rupees(look.refundPaise)}</T>} /> : null}
        <Row title="New total" detail={look.duePaise > 0 ? `${rupees(look.duePaise)} left to pay.` : undefined} trailing={<T role="bodyStrong">{rupees(look.totalPaise)}</T>} />
        {look.feePaise > 0 ? <Button label={onMove ? "Pick another time instead" : "Ask to move it instead"} kind="primary" onPress={onMove ?? onAsk} /> : null}
        <Button label="Hold to take it off" hold kind="danger" busy={busy !== null} onPress={() => void run(look.serviceId, look)} />
        <Button label="Keep it" kind="quiet" onPress={() => { setLook(null); setOpen(false); }} />
      </View>} />
  );
  const lines = booking.lines ?? [];
  return (
    <Pane pad="gap">
      <Kicker>Which one?</Kicker>
      <T role="caption" tone="secondary">Take it off here, then book it for another day if you like.</T>
      {lines.map((l, i) => {
        const paise = linePaidPaise(booking.priceBreakdown, booking.serviceId, l.serviceId);
        return <Row key={l.serviceId} title={l.name} detail={paise > 0 ? rupees(paise) : "From your Club"} trailing={<LinkAction label={busy === l.serviceId ? "Checking" : "Take off"} onPress={() => void run(l.serviceId)} />} last={i === lines.length - 1} />;
      })}
      {problem ? <T role="caption" tone="secondary">{problem}</T> : null}
      <Button label="Keep them all" kind="quiet" onPress={() => { setOpen(false); setProblem(null); }} />
    </Pane>
  );
}

const WORD = { none: null, awaiting_admin: "Refund waiting for studio approval", approved: "Refund approved, being sent", returned: "Refund sent to the way you paid" } as const;

/** What came off this booking and where its money is. */
export function TakenOff({ booking }: { booking: Booking }) {
  const gone = (booking.serviceRemovals ?? []).filter((r) => r.refundPaise > 0);
  if (!gone.length) return null;
  return (
    <Pane pad="gap">
      <Kicker>Taken off this visit</Kicker>
      {gone.map((r, i) => <Row key={r.id} title={r.name} detail={WORD[r.status] ?? undefined} trailing={<T role="data">{rupees(r.refundPaise)}</T>} last={i === gone.length - 1} />)}
    </Pane>
  );
}
