// The code a customer shows at the desk: staff scan the square or read the letters. Works without internet once
// the booking is on screen. It only finds the booking; it proves nothing and holds no personal details.
import { useMemo } from "react";
import { Image, View } from "react-native";
import qrcode from "qrcode-generator";
import { bookingCode } from "@autodeck/core";
import { Ticket } from "./floor";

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
    <View testID="check-in-code">
      <Ticket line="Show this at the studio" code={code}>
        <Image source={{ uri: square }} accessibilityLabel={`Check-in code ${code}`} style={{ width: 132, height: 132, borderRadius: 12, marginTop: 8 }} />
      </Ticket>
    </View>
  );
}
