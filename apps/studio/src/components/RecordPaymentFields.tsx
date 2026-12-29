import { Pressable, Text, View } from "react-native";
import { formatPaise } from "@autodeck/ui";
import { Icon } from "@autodeck/ui/native";
import { floor } from "@autodeck/ui/tokens";
import { WRONG_AMOUNT_NOTE, type RecordMethod } from "../lib/record-payment-rules";
import { Quiet, Segment } from "./floor-kit";
import { UpiQr } from "./UpiQr";

/** Cash or UPI, then one tick (cash) or the code to scan (UPI). The amount is always the full bill. Behind UPI_RECORD_ENABLED. */
export function RecordPaymentFields({ totalPaise, method, onMethod, verified, onVerified }: { totalPaise: number; method: RecordMethod; onMethod: (m: RecordMethod) => void; verified: boolean; onVerified: (v: boolean) => void }) {
  const amount = formatPaise(totalPaise);
  return (
    <View style={{ gap: 12 }}>
      <Segment label="How did they pay?" value={method} options={[{ id: "cash", label: "Cash" }, { id: "upi_manual", label: "UPI" }]} onChange={(m) => { onMethod(m); onVerified(false); }} />
      {method === "upi_manual" ? (
        <>
          <Text style={{ fontSize: 14, lineHeight: 20, color: floor.ink, textAlign: "center" }}>{`The customer scans this and pays ${amount}`}</Text>
          <UpiQr />
        </>
      ) : (
        <Pressable accessibilityRole="checkbox" aria-checked={verified} accessibilityState={{ checked: verified }} accessibilityLabel={`I have ${amount} in cash`} onPress={() => onVerified(!verified)} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: verified ? 0 : 2, borderColor: floor.fieldEdge, backgroundColor: verified ? floor.ink : "transparent", alignItems: "center", justifyContent: "center" }}>
            {verified ? <Icon name="check" size={16} color={floor.onInk} /> : null}
          </View>
          <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: floor.ink }}>{`I have ${amount} in cash`}</Text>
        </Pressable>
      )}
      <Quiet>{WRONG_AMOUNT_NOTE}</Quiet>
    </View>
  );
}
