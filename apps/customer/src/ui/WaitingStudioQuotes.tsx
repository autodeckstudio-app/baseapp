// "Your quotes": studio quotes waiting for the customer's approval, each opening its booking (QA-11).
import { View } from "react-native";
import { vehicleSnapshotLabel, type Booking } from "@autodeck/core";
import { Button, Pane, SectionTitle, T, rupees } from "./kit";

export function WaitingStudioQuotes({ bookings, serviceName, onOpen }: { bookings: Booking[]; serviceName: (b: Booking) => string | undefined; onOpen: (b: Booking) => void }) {
  if (bookings.length === 0) return null;
  return (
    <View style={{ gap: 12 }}>
      <SectionTitle>Studio quotes waiting for you</SectionTitle>
      {bookings.map((b) => (
        <Pane key={b.id} pad="inset">
          <View style={{ gap: 6 }}>
            <T role="bodyStrong">{serviceName(b) ?? "Studio quote"}</T>
            {vehicleSnapshotLabel(b.vehicleSnapshot) ? <T role="caption" tone="secondary">{vehicleSnapshotLabel(b.vehicleSnapshot)}</T> : null}
            <T role="body">Quoted total {rupees(b.totalAmount)}</T>
            <Button label="Review quote" onPress={() => onOpen(b)} />
          </View>
        </Pane>
      ))}
    </View>
  );
}
