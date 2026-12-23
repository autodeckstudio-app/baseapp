// Check-ups this phone is holding: work still to be sent, and, without internet, the ones that can still be opened.
import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { colors, radius, spacing, typography } from "@autodeck/ui";
import { useOnline } from "@autodeck/ui/native";
import { useCheckUps } from "../hooks/useCheckUps";

const RETRY_MS = 30_000;

/** Sends saved work when the app opens, when the signal returns, and every half minute while something waits. Draws nothing. */
export function CheckUpSender() {
  const box = useCheckUps();
  const online = useOnline();
  const waiting = !!box?.list().some((c) => c.waiting && !c.saved?.refused);
  useEffect(() => { if (box && online) void box.flushAll(); }, [box, online]);
  useEffect(() => {
    if (!box || !online || !waiting) return undefined;
    const t = setInterval(() => void box.flushAll(), RETRY_MS);
    return () => clearInterval(t);
  }, [box, online, waiting]);
  return null;
}

export function CheckUpsOnPhone() {
  const router = useRouter();
  const box = useCheckUps();
  const online = useOnline();
  const rows = (box?.list() ?? []).filter((c) => c.waiting || (!online && c.saved?.seen?.status === "in_progress"));
  if (!rows.length) return null;
  return (
    <View testID="check-ups-on-phone" style={{ gap: spacing.sm }}>
      <Text style={{ ...typography.title, color: colors.textPrimary }}>Check-ups on this phone</Text>
      {rows.map((c) => {
        const id = c.saved!.jobId;
        const state = c.saved?.refused ? "Needs you: these changes were not accepted" : c.sending ? "Sending" : c.waiting ? "Waiting to send" : "Open without internet";
        return (
          <Pressable key={id} accessibilityRole="button" onPress={() => router.push(`/(tabs)/jobs/inspection/${id}`)} style={{ minHeight: 56, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, justifyContent: "center" }}>
            <Text numberOfLines={1} style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{c.saved?.label || c.saved?.seen?.serviceName || "Check-up"}</Text>
            <Text style={{ ...typography.caption, color: c.saved?.refused ? colors.error : colors.textMuted }}>{state}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
