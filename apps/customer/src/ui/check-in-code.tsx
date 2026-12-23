// The code a customer shows at the desk: staff scan the square or read the letters. Works without internet once
// the booking is on screen. It only finds the booking; it proves nothing and holds no personal details.
import { useMemo } from "react";
import { Image, View } from "react-native";
import qrcode from "qrcode-generator";
import { bookingCode } from "@autodeck/core";
import { Kicker, Pane, T } from "./kit";

export function checkInSquare(code: string): string {
  const qr = qrcode(0, "M");
  qr.addData(code);
  qr.make();
  return qr.createDataURL(8, 16);
}

export function CheckInCode({ id }: { id: string }) {
  const code = bookingCode(id);
  const square = useMemo(() => checkInSquare(code), [code]);
  return (
    <Pane pad="inset">
      <View testID="check-in-code" style={{ alignItems: "center", gap: 10 }}>
        <Kicker>Check-in code</Kicker>
        <Image source={{ uri: square }} accessibilityLabel={`Check-in code ${code}`} style={{ width: 176, height: 176, borderRadius: 12 }} />
        <T role="heading">{code}</T>
        <T role="caption" tone="secondary" style={{ textAlign: "center" }}>Show this at the desk when you arrive.</T>
      </View>
    </Pane>
  );
}
