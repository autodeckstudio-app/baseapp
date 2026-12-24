// Brand, model and size of a car. Tapping a brand and a model is enough: the car
// list knows the size (server uses the same list). Typing still works for a car
// that is not listed, and only then is the size asked.
import { View } from "react-native";
import { findCarModel, suggestCarMakes, suggestCarModels, findCarMake, coloursFor, type VehicleCategory } from "@autodeck/core";
import { PickRow } from "@autodeck/ui/native";
import { Field, T } from "./kit";
import { SelectField } from "./inputs";
import { VEHICLE_SIZES } from "../lib/vehicle-size";

export function CarNameFields({ make, model, onMake, onModel, makeError, modelError, onLeave }: { make: string; model: string; onMake: (v: string) => void; onModel: (v: string) => void; makeError?: string | undefined; modelError?: string | undefined; onLeave?: (key: "make" | "model") => void }) {
  const brand = findCarMake(make);
  const picked = findCarModel(make, model);
  // Once picked, the choices step away; editing the text brings them back.
  const makes = brand ? [] : suggestCarMakes(make, 9);
  const models = suggestCarModels(make, model, 9).filter((m) => m !== picked?.model);
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 10 }}>
        <Field label="Make" placeholder="e.g. Maruti Suzuki" value={make} onChangeText={onMake} error={makeError} onBlur={() => onLeave?.("make")} autoCapitalize="words" maxLength={50} />
        <PickRow wrap label="Car brands" options={makes.map((value) => ({ value }))} value="" onPick={(v) => { onModel(""); onMake(v); }} />
      </View>
      <View style={{ gap: 10 }}>
        <Field label="Model" placeholder="e.g. Swift" value={model} onChangeText={onModel} error={modelError} onBlur={() => onLeave?.("model")} autoCapitalize="words" maxLength={50} />
        <PickRow wrap label="Car models" options={models.map((value) => ({ value }))} value="" onPick={onModel} />
      </View>
    </View>
  );
}

/** The size, known from the car; asked only for a car the list does not have. */
export function CarSizeField({ make, model, value, onChange, error, label = "Car size" }: { make: string; model: string; value: VehicleCategory | "" | null; onChange: (v: VehicleCategory) => void; error?: boolean; label?: string }) {
  const listed = findCarModel(make, model);
  if (listed) return <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, minHeight: 44 }}><T role="bodyStrong">{listed.sizeLabel}</T><T role="caption" tone="secondary">Size set for you</T></View>;
  return (
    <View style={{ gap: 8 }}>
      <SelectField label={label} value={value ?? ""} placeholder="Choose size" options={VEHICLE_SIZES} onChange={(v) => onChange(v as VehicleCategory)} />
      {error ? <T role="caption" tone="danger">Choose your car's size.</T> : <T role="caption" tone="secondary">Only PPF prices change with car size.</T>}
    </View>
  );
}

export function CarColourField({ make, model, value, onChange, error, onBlur }: { make: string; model: string; value: string; onChange: (v: string) => void; error?: string | undefined; onBlur?: () => void }) {
  return (
    <View style={{ gap: 10 }}>
      <Field label="Colour" placeholder="e.g. White" value={value} onChangeText={onChange} error={error} {...(onBlur ? { onBlur } : {})} autoCapitalize="words" maxLength={50} />
      <PickRow label="Car colours" options={coloursFor(findCarModel(make, model)).map((c) => ({ value: c.name, ...(c.hex ? { dot: c.hex } : {}) }))} value={value} onPick={onChange} />
    </View>
  );
}
