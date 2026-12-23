// My cars, phase 2 design (Dec 2026): one photo card per car with three numbers
// and one next step, a dashed Add a car button, then the dates coming up.
// Presentational only: the screen passes every value from its live reads.
import { L } from "../lib/i18n";
import { Platform, Pressable, Text, View, type ViewStyle } from "react-native";
import type { Vehicle } from "@autodeck/core";
import { useExperienceTheme } from "@autodeck/ui/native";
import { CarThumb } from "./CarThumb";
import { CategoryCarImage } from "./CategoryCarImage";
import { formatPlate } from "./kit";
import type { CarNext, CarStat, ComingUpRow } from "../lib/my-cars";

const web = Platform.OS === "web";
const display = { fontWeight: "800" as const, letterSpacing: -0.8 };
const shade: ViewStyle = web ? ({ backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,.7) 100%)" } as ViewStyle) : { backgroundColor: "rgba(0,0,0,.25)" };

export type MyCar = { vehicle: Vehicle; title: string; sub: string | null; stats: CarStat[]; next: CarNext };

/** "White · SUV · 2023" from the saved car, or null when nothing is known. */
export function carSub(v: Pick<Vehicle, "color" | "category" | "year">): string | null {
  const cat = v.category ? (v.category === "suv" ? "SUV" : v.category.charAt(0).toUpperCase() + v.category.slice(1)) : null;
  return [v.color, cat, v.year ? String(v.year) : null].filter(Boolean).join(" · ") || null;
}

function CarCard({ car, onOpen, onNext }: { car: MyCar; onOpen: () => void; onNext: () => void }) {
  const { colors } = useExperienceTheme();
  const v = car.vehicle;
  const ink = (t: CarStat["tone"]) => (t === "good" ? colors.success : t === "accent" ? colors.accentStrong : t === "muted" ? colors.textTertiary : colors.textPrimary);
  return <View testID="my-car-card" style={{ borderRadius: 30, overflow: "hidden", backgroundColor: colors.surface, ...(web ? ({ boxShadow: "0 12px 30px rgba(0,0,0,.06)" } as ViewStyle) : {}) }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${car.title}`} onPress={onOpen} style={{ height: 220, backgroundColor: colors.ink }}>
      {v.photoUrl ? <CarThumb car={v} height={220} radius={0} /> : <CategoryCarImage category={v.category ?? null} height={220} captionTop={52} />}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, ...shade }} />
      <View pointerEvents="none" style={{ position: "absolute", top: 14, left: 14, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: colors.onInk }}>
        <Text style={{ fontSize: 13, fontWeight: "700", letterSpacing: 0.5, color: colors.ink }}>{formatPlate(v.registrationNumber)}</Text>
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: 20, right: 20, bottom: 16 }}>
        <Text numberOfLines={1} style={{ ...display, fontSize: 28, color: colors.onInk }}>{car.title}</Text>
        {car.sub ? <Text style={{ fontSize: 14, color: "rgba(255,255,255,.85)" }}>{car.sub}</Text> : null}
      </View>
    </Pressable>
    <View style={{ flexDirection: "row", paddingVertical: 16, paddingHorizontal: 8 }}>
      {car.stats.map((s) => <View key={s.label} accessible accessibilityLabel={`${s.label}: ${s.value}`} style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 2 }}>
        <Text numberOfLines={1} style={{ ...display, letterSpacing: -0.3, fontSize: 18, color: ink(s.tone) }}>{s.value}</Text>
        <Text numberOfLines={1} style={{ fontSize: 12, color: colors.textSecondary }}>{s.label}</Text>
      </View>)}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`${car.next.text}. ${car.next.action}`} onPress={onNext} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: car.next.tone === "good" ? colors.success : colors.accent }} />
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, color: colors.textPrimary }}>{car.next.text}</Text>
      <Text style={{ fontSize: 15, fontWeight: "600", color: colors.accentStrong }}>{car.next.action}</Text>
    </Pressable>
  </View>;
}

export function MyCarsView(p: { cars: MyCar[]; soon: ComingUpRow[]; onOpen: (v: Vehicle) => void; onNext: (car: MyCar) => void; onAdd: () => void; onSoon: (row: ComingUpRow) => void }) {
  const { colors } = useExperienceTheme();
  return <View testID="my-cars" style={{ gap: 30 }}>
    <View style={{ gap: 16 }}>
      {p.cars.map((c) => <CarCard key={c.vehicle.id} car={c} onOpen={() => p.onOpen(c.vehicle)} onNext={() => p.onNext(c)} />)}
      <Pressable testID="garage-add" accessibilityRole="button" accessibilityLabel="Add a car" onPress={p.onAdd} style={({ pressed }) => ({ minHeight: 64, borderRadius: 24, borderWidth: 2, borderStyle: "dashed", borderColor: colors.borderStrong, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
        <Text style={{ fontSize: 20, fontWeight: "600", color: colors.textPrimary, marginTop: -2 }}>+</Text>
        <Text style={{ fontSize: 16, fontWeight: "600", color: colors.textPrimary }}><L>Add a car</L></Text>
      </Pressable>
    </View>
    {p.soon.length ? <View testID="my-cars-soon" style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: "600", color: colors.textPrimary }}><L>Coming up</L></Text>
      <View style={{ borderRadius: 24, backgroundColor: colors.surface, paddingHorizontal: 18 }}>
        {p.soon.map((r, i) => <Pressable key={r.key} accessibilityRole="button" accessibilityLabel={`${r.title}, ${r.detail}, ${r.day} ${r.month}`} onPress={() => p.onSoon(r)} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderSubtle }}>
          <View style={{ width: 44, alignItems: "center" }}>
            <Text style={{ ...display, letterSpacing: -0.3, fontSize: 20, color: colors.textPrimary }}>{r.day}</Text>
            <Text style={{ fontSize: 11, color: colors.textTertiary }}>{r.month}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: "600", color: colors.textPrimary }}>{r.title}</Text>
            <Text numberOfLines={1} style={{ fontSize: 13, color: colors.textSecondary }}>{r.detail}</Text>
          </View>
          <Text style={{ fontSize: 14, fontWeight: "600", color: colors.accentStrong }}><L>View</L></Text>
        </Pressable>)}
      </View>
    </View> : null}
  </View>;
}
