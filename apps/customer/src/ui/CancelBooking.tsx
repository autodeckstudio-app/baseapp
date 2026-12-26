import { View } from "react-native";
import { space } from "@autodeck/ui/theme";
import { CHARGE_REASON } from "@autodeck/core";
import type { CancelState } from "../lib/booking-rules";
import { Button, Notice, Row, T, rupees } from "./kit";

/** The last look before cancelling, the same on the booking page and in Bookings: what it costs, why, and what comes back. */
export function CancelBooking({ cancel, covered, busy, onCancel, onKeep, onMove }: { cancel: CancelState; covered: string | null; busy: boolean; onCancel: () => void; onKeep: () => void; onMove?: (() => void) | undefined }) {
  const nothingPaid = cancel.refundPaise === 0 && cancel.feePaise === 0;
  return <Notice title="Cancel this booking?" action={
    <View style={{ gap: space.breath }}>
      {cancel.feePaise > 0 ? <Row title="Cancellation charge" detail={`${CHARGE_REASON.time}.`} trailing={<T role="bodyStrong">{rupees(cancel.feePaise)}</T>} /> : <Row title="Free to cancel" detail={covered ?? (nothingPaid ? "Nothing was paid, so nothing is charged." : "There is no cancellation charge.")} />}
      {!nothingPaid && cancel.refundPaise !== 0 ? <Row title="Your refund" detail="Back to the way you paid, once the studio approves it." trailing={cancel.refundPaise === null ? undefined : <T role="bodyStrong">{rupees(cancel.refundPaise)}</T>} /> : null}
      <Button label="Hold to cancel booking" hold kind="danger" busy={busy} onPress={onCancel} />
      {onMove ? <Button label="Pick another time instead" kind="primary" onPress={onMove} /> : null}
      <Button label="Keep it" kind="quiet" onPress={onKeep} />
    </View>} />;
}
