import { Text, View } from "react-native";
import { NO_SHOW_ADVANCE_DISCLOSURE, NO_SHOW_FULL_ONLINE_DISCLOSURE, type CombinedPaymentChoice, type CombinedPaymentSnapshot } from "@autodeck/core";
import { stage } from "@autodeck/ui/tokens";
import { Choice, Choices } from "./choices";
import { panelBox } from "./floor";
import { rupees } from "./kit";

const note = { fontSize: 12, lineHeight: 16, color: stage.soft } as const;
/** Pay a part or all of it now. Amounts are the checked snapshot's own; nothing is worked out here. */
export function CombinedPaymentOptions({ choice, onChange, disabled, total, coveredService, transportIncluded, noTransport, advanceAllowed = true }: { advanceAllowed?: boolean; choice: CombinedPaymentChoice | null; onChange: (c: CombinedPaymentChoice) => void; disabled: boolean; total: CombinedPaymentSnapshot | null; coveredService?: "gift" | "membership" | undefined; transportIncluded?: boolean | undefined; noTransport?: boolean | undefined }) {
  if (total?.totalPaise === 0) return <View testID="combined-no-payment" style={{ ...panelBox, padding: 12, gap: 2 }}>
    <Text style={{ fontSize: 14, lineHeight: 19, fontWeight: "500", color: stage.ink }}>No payment needed</Text>
    <Text style={note}>{coveredService === "gift" ? "Your gifted service is included." : coveredService === "membership" ? "Your membership wash is included." : "Your reviewed total is zero."}</Text>
  </View>;
  const ways = advanceAllowed ? (["advance20", "full"] as const) : (["full"] as const);
  const says = !total ? null : noTransport ? "This payment covers the accepted service quote only." : transportIncluded ? "Only your service is payable. Pickup/drop is included." : coveredService ? "Only selected pickup/drop charges are payable." : null;
  return <View style={{ gap: 8 }}>
    <Choices label="Pay">{ways.map((c) => <Choice key={c} title={c === "advance20" ? "Reserve with 20%" : "Pay in full"} sub={!total ? "Available after distance check" : c === "advance20" ? "The rest at the studio" : "UPI or card"}
      value={total ? rupees(c === "advance20" ? total.payNowPaise : total.totalPaise) : null} on={!!total && choice === c} disabled={!total || disabled || (c === "advance20" && total.payNowPaise === 0)} onPress={() => onChange(c)} />)}</Choices>
    {says ? <Text style={note}>{says}</Text> : null}
    <Text style={note}>{choice === "advance20" ? NO_SHOW_ADVANCE_DISCLOSURE : NO_SHOW_FULL_ONLINE_DISCLOSURE}</Text>
  </View>;
}
