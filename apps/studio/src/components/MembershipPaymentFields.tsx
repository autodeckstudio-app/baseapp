import { Text, View } from "react-native";
import { TextInput, formatPaise } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { Quiet, Section } from "./floor-kit";
import { Choice, THIRD } from "./NewCarFields";
import { WRONG_AMOUNT_NOTE, type CollectMethod } from "../lib/record-payment-rules";
import { UpiQr } from "./UpiQr";

const METHODS: { value: CollectMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "upi_manual", label: "UPI" },
  { value: "bank_transfer", label: "Bank" },
];

/** Walk-in membership collection: method choice, exact amount, QR for UPI, and the same receipt guard as the job Record payment step (money seen first, reference for account arrivals, mismatches go to the office). */
export function MembershipPaymentFields({ amountPaise, method, onMethod, verified, onVerified, reference, onReference }: { amountPaise: number | null; method: CollectMethod; onMethod: (m: CollectMethod) => void; verified: boolean; onVerified: (v: boolean) => void; reference: string; onReference: (v: string) => void }) {
  return (
    <Section title="How did they pay?">
      <View style={{ flexDirection: "row", gap: 8 }}>
        {METHODS.map((m) => <Choice key={m.value} label={m.label} width={THIRD} on={method === m.value} onPress={() => { onMethod(m.value); onVerified(false); }} />)}
      </View>
      {amountPaise !== null ? <Text style={{ fontSize: 14, fontWeight: "700", color: floor.ink }}>{`The full amount is ${formatPaise(amountPaise)}`}</Text> : null}
      <Quiet>{WRONG_AMOUNT_NOTE}</Quiet>
      {method === "upi_manual" ? <UpiQr /> : null}
      {method === "upi_manual" ? <Quiet>This code does not mean the money came. Only the office can check the account.</Quiet> : null}
      {method !== "upi_manual" ? <TextInput label={method === "cash" ? "Note (optional)" : "Payment reference"} value={reference} onChangeText={onReference} autoCapitalize="characters" /> : null}
      {method !== "upi_manual" ? <Choice label={method === "cash" ? "I have the cash" : "I checked the payment arrived"} on={verified} onPress={() => onVerified(!verified)} /> : null}
    </Section>
  );
}
