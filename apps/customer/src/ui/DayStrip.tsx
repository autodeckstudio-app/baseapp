// The days to choose from, in one row that slides. A day with nothing free is shown but cannot be picked.
import { ScrollView, Text, View } from "react-native";
import { stage, stageHeading } from "@autodeck/ui/tokens";
import { PickBox } from "./choices";

const istDate = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const part = (date: string, o: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", ...o });
const dayName = (date: string) => (date === istDate(0) ? "Today" : date === istDate(1) ? "Tomorrow" : part(date, { weekday: "short" }));

export function DayStrip({ dates, full = [], picked, onPick }: { dates: string[]; full?: string[]; picked: string | null | undefined; onPick: (date: string) => void }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingBottom: 6 }}>
    {dates.map((date) => {
      const on = picked === date, off = full.includes(date), ink = { color: on ? stage.onNight : stage.ink }, soft = { fontSize: 11, lineHeight: 14, color: on ? stage.softOnNight : stage.soft };
      return <PickBox key={date} label={`Choose ${date}`} on={on} night disabled={off} onPress={() => onPick(date)}>
        <View style={{ minWidth: 54, paddingHorizontal: 8, paddingVertical: 7, alignItems: "center" }}>
          <Text style={soft}>{dayName(date)}</Text>
          <Text style={{ ...stageHeading, fontSize: 16, lineHeight: 21, ...ink } as never}>{part(date, { day: "numeric" })}</Text>
          <Text style={soft}>{part(date, { month: "short" })}</Text>
        </View>
      </PickBox>;
    })}
  </ScrollView>;
}
