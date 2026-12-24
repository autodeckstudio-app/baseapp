// A car we have not seen before: brand, model, colour, year, and the size only when our list does not know it.
import { Pressable, ScrollView, Text, View } from "react-native";
import { STAFF_SEGMENTS, carPaint, coloursFor, findCarMake, findCarModel, segmentKey, suggestCarMakes, suggestCarModels, type VehicleCategory } from "@autodeck/core";
import { TextInput } from "@autodeck/ui";
import { PickRow } from "@autodeck/ui/native";
import { floor } from "@autodeck/ui/tokens";
import type { CarDraft } from "../lib/new-car";
import { CarPicture } from "./CarPicture";
import { Section } from "./floor-kit";

/** A choice button: white, black when picked. */
export function Choice({ label, spoken, on, onPress, width }: { label: string; spoken?: string; on: boolean; onPress: () => void; width?: string }) {
  return (
    <Pressable accessibilityRole="button" {...(spoken ? { accessibilityLabel: spoken } : {})} accessibilityState={{ selected: on }} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 52, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 10, borderColor: on ? floor.ink : floor.choiceEdge, backgroundColor: on ? floor.ink : floor.card, opacity: pressed ? 0.7 : 1, ...(width ? ({ width } as object) : {}) })}>
      <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: on ? floor.onInk : floor.ink }}>{label}</Text>
    </Pressable>
  );
}
export const THIRD = "calc((100% - 16px) / 3)";

export function SizeChoices({ value, chipKey, onPick }: { value: VehicleCategory | null; chipKey: string | null; onPick: (value: VehicleCategory, key: string) => void }) {
  return (
    <View accessibilityLabel="Size of the car" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {STAFF_SEGMENTS.map((s) => <Choice key={s.key} label={s.label} width={THIRD} on={segmentKey(value, chipKey) === s.key} onPress={() => onPick(s.value, s.key)} />)}
    </View>
  );
}

export function NewCarFields({ car, chipKey, onChange, onSize }: { car: CarDraft; chipKey: string | null; onChange: (part: Partial<CarDraft>) => void; onSize: (value: VehicleCategory, key: string) => void }) {
  const listed = findCarModel(car.make, car.model);
  const named = Boolean(car.make.trim() && car.model.trim());
  const colours = coloursFor(listed);
  return (
    <>
      <View style={{ gap: 8 }}>
        <TextInput label="Brand" value={car.make} onChangeText={(make) => onChange({ make })} />
        <PickRow label="Car brands" options={(findCarMake(car.make) ? [] : suggestCarMakes(car.make, 12)).map((value) => ({ value }))} value="" onPick={(make) => onChange({ make, model: "" })} />
        {car.make.trim() ? (
          <>
            <TextInput label="Model" value={car.model} onChangeText={(model) => onChange({ model })} />
            <PickRow label="Car models" options={suggestCarModels(car.make, car.model, 24).filter((m) => m !== listed?.model).map((value) => ({ value }))} value="" onPick={(model) => onChange({ model })} />
          </>
        ) : null}
      </View>
      {named && !listed ? <Section title="How big is it?"><SizeChoices value={car.size} chipKey={chipKey} onPick={onSize} /></Section> : null}
      {named ? (
        <Section title="Colour" {...(car.color ? { note: car.color } : {})}>
          <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} accessibilityLabel="Car colours" style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {colours.map((c) => {
              const on = c.name === car.color;
              return (
                <Pressable key={c.name} accessibilityRole="button" accessibilityLabel={c.name} accessibilityState={{ selected: on }} onPress={() => onChange({ color: c.name })}
                  style={{ width: 104, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 8, gap: 6, borderRadius: 16, alignItems: "center", backgroundColor: floor.card, borderWidth: 1, borderColor: on ? floor.ink : floor.choiceEdge, ...(on ? ({ boxShadow: `inset 0 0 0 1px ${floor.ink}` } as object) : {}) }}>
                  <CarPicture paint={carPaint(c.name) ?? "white"} view="side" width={86} />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: on ? "700" : "500", color: on ? floor.ink : floor.soft }}>{c.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <TextInput label="Year" keyboardType="numeric" maxLength={4} placeholder="2022" value={car.year} onChangeText={(year) => onChange({ year })} />
        </Section>
      ) : null}
    </>
  );
}
