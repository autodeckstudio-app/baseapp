// A car we have not seen before: brand, model, colour, year, and the size only when our list does not know it.
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { carLook, STAFF_SEGMENTS, carPaint, coloursFor, findCarMake, findCarModel, segmentKey, suggestCarMakes, suggestCarModels, type VehicleCategory } from "@autodeck/core";
import { TextInput } from "@autodeck/ui";
import { PickRow } from "@autodeck/ui/native";
import { floor } from "@autodeck/ui/tokens";
import { useCarList } from "@autodeck/ui/car-list";
import type { CarDraft } from "../lib/new-car";
import { CarPicture } from "./CarPicture";
import { Section } from "./floor-kit";

/** A choice button: white, black when picked. */
export function Choice({ label, spoken, on, onPress, width }: { label: string; spoken?: string; on: boolean; onPress: () => void; width?: string }) {
  return (
    <Pressable accessibilityRole="button" {...(spoken ? { accessibilityLabel: spoken } : {})} accessibilityState={{ selected: on }} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 46, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 8, borderColor: on ? floor.ink : floor.choiceEdge, backgroundColor: on ? floor.ink : floor.card, opacity: pressed ? 0.7 : 1, ...(width ? ({ width } as object) : {}) })}>
      <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 17, textAlign: "center", fontWeight: "600", color: on ? floor.onInk : floor.ink }}>{label}</Text>
    </Pressable>
  );
}
export const THIRD = "calc((100% - 16px) / 3)";
export const QUARTER = "calc((100% - 24px) / 4)";

export function SizeChoices({ value, chipKey, onPick }: { value: VehicleCategory | null; chipKey: string | null; onPick: (value: VehicleCategory, key: string) => void }) {
  return (
    <View accessibilityLabel="Size of the car" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {STAFF_SEGMENTS.map((s) => <Choice key={s.key} label={s.label} width={THIRD} on={segmentKey(value, chipKey) === s.key} onPress={() => onPick(s.value, s.key)} />)}
    </View>
  );
}

export function NewCarFields({ car, chipKey, onChange, onSize }: { car: CarDraft; chipKey: string | null; onChange: (part: Partial<CarDraft>) => void; onSize: (value: VehicleCategory, key: string) => void }) {
  useCarList();
  // "Other": the car, model or colour is not on the list, so it is typed. The office then adds it for everyone.
  const [own, setOwn] = useState<"make" | "model" | "colour" | null>(null);
  const listed = findCarModel(car.make, car.model);
  const named = Boolean(car.make.trim() && car.model.trim());
  const colours = coloursFor(listed);
  const ownColour = own === "colour" || Boolean(car.color.trim() && !colours.some((c) => c.name === car.color));
  return (
    <>
      <View style={{ gap: 8 }}>
        <TextInput key={own === "make" ? "own" : "list"} autoFocus={own === "make"} label="Brand" placeholder={own === "make" ? "Type the brand" : ""} value={car.make} onChangeText={(make) => onChange({ make })} />
        <PickRow label="Car brands" options={(findCarMake(car.make) || own === "make" ? [] : suggestCarMakes(car.make, 12)).map((value) => ({ value }))} value="" onPick={(make) => onChange({ make, model: "" })} onOther={() => { onChange({ make: "", model: "" }); setOwn("make"); }} />
        {car.make.trim() ? (
          <>
            <TextInput key={own === "model" ? "own" : "list"} autoFocus={own === "model"} label="Model" placeholder={own === "model" ? "Type the model" : ""} value={car.model} onChangeText={(model) => onChange({ model })} />
            <PickRow label="Car models" options={(own === "model" ? [] : suggestCarModels(car.make, car.model, 24).filter((m) => m !== listed?.model)).map((value) => ({ value }))} value="" onPick={(model) => onChange({ model })} {...(listed ? {} : { onOther: () => { onChange({ model: "" }); setOwn("model"); } })} />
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
                <Pressable key={c.name} accessibilityRole="button" accessibilityLabel={c.name} accessibilityState={{ selected: on }} onPress={() => { onChange({ color: c.name }); setOwn(null); }}
                  style={{ width: 104, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 8, gap: 6, borderRadius: 16, alignItems: "center", backgroundColor: floor.card, borderWidth: 1, borderColor: on ? floor.ink : floor.choiceEdge, ...(on ? ({ boxShadow: `inset 0 0 0 1px ${floor.ink}` } as object) : {}) }}>
                  <CarPicture look={carLook({ make: car.make, model: car.model, year: Number(car.year) || null, category: car.size, color: c.name })} view="side" width={86} />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: on ? "700" : "500", color: on ? floor.ink : floor.soft }}>{c.name}</Text>
                </Pressable>
              );
            })}
            <Pressable accessibilityRole="button" accessibilityLabel="Other colour" accessibilityState={{ selected: ownColour }} onPress={() => { onChange({ color: "" }); setOwn("colour"); }}
              style={{ width: 104, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: floor.card, borderWidth: 1, borderColor: ownColour ? floor.ink : floor.choiceEdge }}>
              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: floor.ink }}>Other</Text>
            </Pressable>
          </ScrollView>
          {ownColour ? <TextInput autoFocus={own === "colour"} label="Colour" placeholder="Type the colour" maxLength={50} value={car.color} onChangeText={(color) => { setOwn("colour"); onChange({ color }); }} /> : null}
          <TextInput label="Year" keyboardType="numeric" maxLength={4} placeholder="2022" value={car.year} onChangeText={(year) => onChange({ year })} />
        </Section>
      ) : null}
    </>
  );
}
