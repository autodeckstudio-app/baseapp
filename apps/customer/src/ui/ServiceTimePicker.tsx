import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { stage, stageHeading } from "@autodeck/ui/tokens";
import type { AvailableSlot } from "../lib/booking-service";
import { PickBox } from "./choices";
import { Section } from "./floor";

const istDate = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const part = (date: string, o: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", ...o });
const dayName = (date: string) => (date === istDate(0) ? "Today" : date === istDate(1) ? "Tomorrow" : part(date, { weekday: "short" }));

/** Days and drop-off times. Both come only from the studio's free slots, and nothing is picked for the customer. */
export function ServiceTimePicker({ slots, picked, onPick, initialDate, onDayChange, titled = false }: { titled?: boolean; slots: AvailableSlot[]; picked: AvailableSlot | null; onPick: (slot: AvailableSlot) => void; initialDate?: string | null | undefined; onDayChange?: ((date: string) => void) | undefined }) {
  const dates = [...new Set(slots.map((s) => s.date))].sort();
  const [day, setDay] = useState<string | null>(initialDate ?? null);
  useEffect(() => { setDay((old) => (old && dates.includes(old) ? old : dates[0] ?? null)); }, [dates.join("|")]);
  const active = day && dates.includes(day) ? day : dates[0];
  return <View style={{ gap: 22 }}>
    <Section name={titled ? "Day" : undefined}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingBottom: 6 }}>
        {dates.map((date) => { const on = active === date, ink = { color: on ? stage.onNight : stage.ink }, soft = { fontSize: 11, lineHeight: 14, color: on ? stage.softOnNight : stage.soft }; return <PickBox key={date} label={`Choose ${date}`} on={on} night onPress={() => { setDay(date); onDayChange?.(date); }}>
          <View style={{ minWidth: 54, paddingHorizontal: 8, paddingVertical: 7, alignItems: "center" }}>
            <Text style={soft}>{dayName(date)}</Text>
            <Text style={{ ...stageHeading, fontSize: 16, lineHeight: 21, ...ink } as never}>{part(date, { day: "numeric" })}</Text>
            <Text style={soft}>{part(date, { month: "short" })}</Text>
          </View>
        </PickBox>; })}
      </ScrollView>
    </Section>
    <Section name={titled ? "Drop it off at" : undefined}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {slots.filter((s) => s.date === active).map((s) => { const on = picked?.startAt === s.startAt; return <PickBox key={s.startAt} label={`Time ${s.startTime}`} on={on} third onPress={() => onPick(s)}><Text style={{ fontSize: 14, lineHeight: 19, fontWeight: on ? "600" : "500", color: stage.ink, fontVariant: ["tabular-nums"] }}>{s.startTime}</Text></PickBox>; })}
      </View>
    </Section>
  </View>;
}
