import { ObjectHeader } from "../../ui/PageScene";
// Check-up (phase 4 design): say what feels wrong, then pick the car and day
// on the normal booking screen. The note reaches the garage team on the job.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useExperienceTheme } from "@autodeck/ui/native";
import { CHECKUP_SYMPTOMS, checkupNote } from "../../lib/garage-page";
import { Button, Field, Kicker, Notice, Screen, T } from "../../ui/kit";

export default function CheckupScreen() {
  const { colors } = useExperienceTheme();
  const router = useRouter();
  const { serviceId } = useLocalSearchParams<{ serviceId?: string }>();
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const header = <ObjectHeader object="tools" title="Check-up" sub="What's happening with the car?" />;
  if (typeof serviceId !== "string" || !serviceId) return <Screen appBar="Check-up" header={header}><Notice title="Check-up not found" body="Open Garage and try again." /></Screen>;
  const toggle = (s: string) => setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));
  const note = checkupNote(picked, text);

  return (
    <Screen appBar="Check-up" header={header}>
      <View style={{ gap: 10 }}>
        <Kicker>Pick any</Kicker>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {CHECKUP_SYMPTOMS.map((s) => {
            const on = picked.includes(s);
            return (
              <Pressable
                key={s}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={s}
                onPress={() => toggle(s)}
                style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: "center", borderWidth: 1, borderColor: on ? colors.textPrimary : colors.borderSubtle, backgroundColor: on ? colors.textPrimary : colors.surface }}
              >
                <T role="bodyStrong" style={{ color: on ? colors.surface : colors.textPrimary }}>{s}</T>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Field label="Anything else?" value={text} onChangeText={setText} maxLength={300} placeholder="For example: squeak when braking, mostly in the morning." />
      <T role="caption" tone="secondary">You see the quote before any work.</T>
      <Button
        label="Choose car and day"
        style={{ alignSelf: "stretch" }}
        onPress={() => router.push({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId, ...(note ? { notes: note } : {}) } })}
      />
    </Screen>
  );
}
