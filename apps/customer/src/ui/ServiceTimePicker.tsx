import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import type { AvailableSlot } from "../lib/booking-service";
import { clockTime } from "../lib/clock";
import { PickBox } from "./choices";
import { DayStrip } from "./DayStrip";
import { Section } from "./floor";

/** Days and drop-off times. Both come only from the studio's free slots, and nothing is picked for the customer. */
export function ServiceTimePicker({ slots, picked, onPick, initialDate, onDayChange, titled = false }: { titled?: boolean; slots: AvailableSlot[]; picked: AvailableSlot | null; onPick: (slot: AvailableSlot) => void; initialDate?: string | null | undefined; onDayChange?: ((date: string) => void) | undefined }) {
  const dates = [...new Set(slots.map((s) => s.date))].sort();
  const [day, setDay] = useState<string | null>(initialDate ?? null);
  useEffect(() => { setDay((old) => (old && dates.includes(old) ? old : dates[0] ?? null)); }, [dates.join("|")]);
  const active = day && dates.includes(day) ? day : dates[0];
  return <View style={{ gap: 24 }}>
    <Section name={titled ? "Day" : undefined}>
      <DayStrip dates={dates} picked={active} onPick={(date) => { setDay(date); onDayChange?.(date); }} />
    </Section>
    <Section name={titled ? "Drop it off at" : undefined}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {slots.filter((s) => s.date === active).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt)).map((s) => { const on = picked?.startAt === s.startAt; return <PickBox key={s.startAt} label={`Time ${clockTime(s.startTime)}`} on={on} third onPress={() => onPick(s)}><Text style={{ fontSize: 14, lineHeight: 20, fontWeight: on ? "600" : "500", color: stage.ink, fontVariant: ["tabular-nums"] }}>{clockTime(s.startTime)}</Text></PickBox>; })}
      </View>
    </Section>
  </View>;
}
