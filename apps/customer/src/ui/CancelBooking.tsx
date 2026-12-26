import { View } from "react-native";
import { space } from "@autodeck/ui/theme";
import { CHARGE_REASON } from "@autodeck/core";
import type { CancelState } from "../lib/booking-rules";
import { Button, Notice, Row, T, rupees } from "./kit";

/** The last look before cancelling, the same on the booking page and in Bookings: what it costs, why, and what comes back. */
export function CancelBooking({ cancel, order = false, covered, busy, onCancel, onKeep, onMove }: { cancel: CancelState; order?: boolean; covered: string | null; busy: boolean; onCancel: () => void; onKeep: () => void; onMove?: (() => void) | undefined }) {
  const word = order ? "order" : "booking";
  const nothingPaid = cancel.refundPaise === 0 && cancel.feePaise === 0;
  return <Notice title={`Cancel this ${word}?`} action={
    <View style={{ gap: space.breath }}>
      {cancel.feePaise > 0 ? <Row title="Cancellation charge" detail={`${cancel.forProduct ? CHARGE_REASON.order : CHARGE_REASON.time}.`} trailing={<T role="bodyStrong">{rupees(cancel.feePaise)}</T>} /> : <Row title="Free to cancel" detail={covered ?? (nothingPaid ? "Nothing was paid, so nothing is charged." : "There is no cancellation charge.")} />}
      {!nothingPaid ? <Row title="Your refund" detail={cancel.refundPaise === 0 ? undefined : "Back to the way you paid, once the studio approves it."} trailing={cancel.refundPaise === null ? undefined : <T role="bodyStrong">{rupees(cancel.refundPaise)}</T>} /> : null}
      <Button label={`Hold to cancel ${word}`} hold kind="danger" busy={busy} onPress={onCancel} />
      {onMove ? <Button label="Pick another time instead" kind="primary" onPress={onMove} /> : null}
      <Button label="Keep it" kind="quiet" onPress={onKeep} />
    </View>} />;
}
