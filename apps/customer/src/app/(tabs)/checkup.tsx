// Something feels wrong: tap what you notice, add a line if you like, then pick the car and day
// on the normal booking screen. The note reaches the garage team on the job.
import { useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { stage } from "@autodeck/ui/tokens";
import { CHECKUP_SYMPTOMS, checkupNote } from "../../lib/garage-page";
import { ObjectHeader } from "../../ui/ObjectHeader";
import { Dock, DOCK_ROOM } from "../../ui/Dock";
import { TickBox } from "../../ui/choices";
import { Section } from "../../ui/floor";
import { Button, Field, Notice, Screen } from "../../ui/kit";

export default function CheckupScreen() {
  const router = useRouter();
  const { serviceId } = useLocalSearchParams<{ serviceId?: string }>();
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const header = <ObjectHeader object="tools" title="Tell us what is wrong" sub="You see the price before any work" />;
  if (typeof serviceId !== "string" || !serviceId) return <Screen header={header}><Notice title="Start from Repair" body="Pick the check there, then tell us what you notice." action={<Button kind="quiet" label="Repair" onPress={() => router.replace("/(tabs)/repairs")} />} /></Screen>;
  const toggle = (s: string) => setPicked((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));
  const note = checkupNote(picked, text);

  return (
    <Screen header={header} bottomClearance={DOCK_ROOM}
      dock={<Dock price={null} sub={picked.length ? picked.join(", ") : "Pick what you notice"} main={{ label: "Choose car and day", onPress: () => router.push({ pathname: "/(tabs)/book/[serviceId]", params: { serviceId, ...(note ? { notes: note } : {}) } }) }} />}>
      <Section name="What do you notice?">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {CHECKUP_SYMPTOMS.map((s) => <TickBox key={s} label={s} on={picked.includes(s)} onPress={() => toggle(s)}><Text style={{ fontSize: 14, lineHeight: 19, fontWeight: "500", color: stage.ink }}>{s}</Text></TickBox>)}
        </View>
      </Section>
      <Field label="Anything else?" value={text} onChangeText={setText} maxLength={300} multiline placeholder="It squeaks in the morning" />
    </Screen>
  );
}
