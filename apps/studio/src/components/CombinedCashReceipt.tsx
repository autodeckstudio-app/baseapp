// The rest of a bill, taken in cash. The server checks the exact amount; UPI and bank transfers are confirmed by the office.
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { httpsCallable } from "firebase/functions";
import { Button, TextInput, colors, floor, formatPaise } from "@autodeck/ui";
import { functions } from "../lib/firebase";

type Result = { balanceDuePaise: number; officeReturnDuePaise: number };
const rupees = (paise: number) => (paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100));
const paiseOf = (typed: string) => (/^\d+(?:\.\d{1,2})?$/.test(typed.trim()) ? Math.round(Number(typed) * 100) : 0);

export function CombinedCashReceipt({ jobId, balancePaise }: { jobId: string; balancePaise: number }) {
  const [amount, setAmount] = useState(rupees(balancePaise));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const lock = useRef(false);
  const turn = useRef(0);
  // An amount we sent and did not hear back about: the same one is sent again, never a new one.
  const sent = useRef<{ paise: number; key: string } | null>(null);
  useEffect(() => {
    turn.current++;
    lock.current = false;
    sent.current = null;
    setAmount(rupees(balancePaise));
    setBusy(false);
    setNote(null);
    return () => { turn.current++; };
  }, [jobId]);

  const paise = paiseOf(amount);
  async function save() {
    if (lock.current || !paise) return;
    if (sent.current && sent.current.paise !== paise) {
      setNote(`We are not sure ${formatPaise(sent.current.paise)} was saved. Save that amount again first.`);
      return;
    }
    sent.current ??= { paise, key: randomUUID() };
    const n = turn.current;
    lock.current = true;
    setBusy(true);
    setNote(null);
    try {
      const { data } = await httpsCallable<object, Result>(functions, "recordOfflineReceipt")({ jobId, receiptKey: sent.current.key, receivedPaise: paise, method: "cash" });
      if (n !== turn.current) return;
      sent.current = null;
      setAmount(data.balanceDuePaise > 0 ? rupees(data.balanceDuePaise) : "");
      setNote(data.officeReturnDuePaise > 0 ? `Saved. The office gives ${formatPaise(data.officeReturnDuePaise)} back.` : data.balanceDuePaise === 0 ? "Saved. All paid." : `Saved. ${formatPaise(data.balanceDuePaise)} left.`);
    } catch (e) {
      if (n === turn.current) setNote(e instanceof Error ? e.message : "Not saved for sure. Save the same amount again.");
    } finally {
      if (n === turn.current) { lock.current = false; setBusy(false); }
    }
  }

  return (
    <View style={{ gap: 12, marginTop: 12 }}>
      <TextInput label="Cash you counted, ₹" value={amount} onChangeText={setAmount} editable={!busy} keyboardType="decimal-pad" accessibilityLabel="Cash you counted, in rupees" />
      <Button label={paise ? `${formatPaise(paise)} cash received` : "Cash received"} size="md" disabled={busy || !paise} loading={busy} onPress={() => void save()} />
      <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textMuted }}>UPI or bank transfer: the office confirms it.</Text>
      {note ? <Text accessibilityRole="alert" style={{ fontSize: 13, lineHeight: 20, fontWeight: "600", color: floor.ink }}>{note}</Text> : null}
    </View>
  );
}
