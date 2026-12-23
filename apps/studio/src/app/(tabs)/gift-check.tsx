import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform, View, Text, ScrollView } from "react-native";
import { floatCard } from "@autodeck/ui/theme";
import { useRef, useState } from "react";
import { colors, spacing, typography, Button, TextInput, formatPaise } from "@autodeck/ui";
import { CanvasTitle } from "../../components/CanvasTitle";
import { checkGiftCode, GIFT_STATE_LABEL, type GiftCheck } from "../../lib/gift-check";

// Floor check for a gift code a customer shows. Read only: it never uses or cancels the gift.
export default function GiftCheckScreen() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GiftCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const glass = { backgroundColor: colors.surface, ...(Platform.OS === "web" ? floatCard(nightMaterial) : {}) };

  async function check() {
    const mine = ++seq.current;
    setBusy(true); setError(null); setResult(null);
    try {
      const r = await checkGiftCode(code);
      if (mine === seq.current) setResult(r);
    } catch (err) {
      if (mine !== seq.current) return;
      const msg = err instanceof Error ? err.message : "";
      setError(msg.startsWith("Enter GW") ? msg : /not-found|No gift/i.test(msg) ? "No gift has this code. Check each letter." : "Could not check the code. Try again.");
    } finally {
      if (mine === seq.current) setBusy(false);
    }
  }

  const good = result?.state === "unused";
  const expiry = result?.expiresAt ? new Date(result.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 130, width: "100%", maxWidth: 640, alignSelf: "center", gap: spacing.lg }}>
      <CanvasTitle eyebrow="Customer shows a gift" title="Counter" views={{ group: "counter", current: "/(tabs)/gift-check" }} />
      <View style={{ ...glass, borderRadius: 28, padding: spacing.lg, gap: spacing.md }}>
        <TextInput label="Gift code" autoCapitalize="characters" autoCorrect={false} value={code} maxLength={20} placeholder="GW-XXXX-XXXX"
          onChangeText={(v) => { seq.current++; setCode(v); setResult(null); setError(null); }} />
        <Button label={busy ? "Checking…" : "Check code"} loading={busy} disabled={busy || !code.trim()} onPress={() => void check()} />
        <Text style={{ ...typography.caption, color: colors.textMuted }}>This only checks the gift. The customer uses it when they book.</Text>
      </View>
      {error ? <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.error }}>{error}</Text> : null}
      {result ? (
        <View accessibilityRole="summary" style={{ ...glass, borderRadius: 28, padding: spacing.lg, gap: spacing.sm }}>
          <Text style={{ ...typography.title, color: good ? colors.success : colors.textPrimary }}>{GIFT_STATE_LABEL[result.state]}</Text>
          <Text style={{ ...typography.body, color: colors.textPrimary }}>{result.serviceName} · {formatPaise(result.amountPaise)}</Text>
          <Text style={{ ...typography.caption, color: colors.textMuted }}>Code ending {result.tail}{expiry && result.state === "unused" ? ` · Use by ${expiry}` : ""}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}
