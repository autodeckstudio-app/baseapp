// "Your quotes": studio quotes waiting for the customer's approval, each opening its booking (QA-11).
import { vehicleSnapshotLabel, type Booking } from "@autodeck/core";
import { rupees } from "./kit";
import { Panel, PanelRow, Section } from "./floor";

export function WaitingStudioQuotes({ bookings, serviceName, onOpen }: { bookings: Booking[]; serviceName: (b: Booking) => string | undefined; onOpen: (b: Booking) => void }) {
  if (bookings.length === 0) return null;
  return <Section name="Waiting for your yes">
    <Panel>{bookings.map((b) => <PanelRow key={b.id} object="document" title={serviceName(b) ?? "Studio quote"} sub={[vehicleSnapshotLabel(b.vehicleSnapshot), rupees(b.totalAmount)].filter(Boolean).join(", ")} word="Review" label={`Review quote: ${serviceName(b) ?? "Studio quote"}`} onPress={() => onOpen(b)} />)}</Panel>
  </Section>;
}
