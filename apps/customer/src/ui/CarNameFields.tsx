// Brand, model, size and colour of a car. Tapping is enough: the car list knows the
// size (server uses the same list). "Other" opens typing for anything not listed; the
// studio then adds it to the list for everyone, and only such a car is asked its size.
import { useState } from "react";
import { View } from "react-native";
import { findCarModel, suggestCarMakes, suggestCarModels, findCarMake, coloursFor, knownColour, type VehicleCategory } from "@autodeck/core";
import { PickRow } from "@autodeck/ui/native";
import { Field, T } from "./kit";
import { SelectField } from "./inputs";
import { VEHICLE_SIZES } from "../lib/vehicle-size";
import { useCarList } from "@autodeck/ui/car-list";

const NEW = "New to us. We will add it to our list.";
const New = () => <T role="caption" tone="secondary">{NEW}</T>;

export function CarNameFields({ make, model, onMake, onModel, makeError, modelError, onLeave, editable }: { make: string; model: string; onMake: (v: string) => void; onModel: (v: string) => void; makeError?: string | undefined; modelError?: string | undefined; onLeave?: (key: "make" | "model") => void; editable?: boolean }) {
  useCarList();
  const [own, setOwn] = useState<"make" | "model" | null>(null);
  const brand = findCarMake(make);
  const picked = findCarModel(make, model);
  // Once picked, the choices step away; editing the text brings them back.
  const makes = brand || own === "make" || editable === false ? [] : suggestCarMakes(make, 9);
  const models = own === "model" || editable === false ? [] : suggestCarModels(make, model, 9).filter((m) => m !== picked?.model);
  const lock = editable === undefined ? {} : { editable };
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 10 }}>
        <Field {...lock} key={own === "make" ? "own" : "list"} autoFocus={own === "make"} label="Make" placeholder={own === "make" ? "Type the brand" : "e.g. Maruti Suzuki"} value={make} onChangeText={onMake} error={makeError} onBlur={() => onLeave?.("make")} autoCapitalize="words" maxLength={50} />
        {make.trim() && !brand && !makes.length ? <New /> : null}
        <PickRow wrap label="Car brands" options={makes.map((value) => ({ value }))} value="" onPick={(v) => { onModel(""); onMake(v); }} onOther={() => { onModel(""); onMake(""); setOwn("make"); }} />
      </View>
      <View style={{ gap: 10 }}>
        <Field {...lock} key={own === "model" ? "own" : "list"} autoFocus={own === "model"} label="Model" placeholder={own === "model" ? "Type the model" : "e.g. Swift"} value={model} onChangeText={onModel} error={modelError} onBlur={() => onLeave?.("model")} autoCapitalize="words" maxLength={50} />
        {brand && model.trim() && !picked && !models.length ? <New /> : null}
        <PickRow wrap label="Car models" options={models.map((value) => ({ value }))} value="" onPick={onModel} {...(picked ? {} : { onOther: () => { onModel(""); setOwn("model"); } })} />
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

export function CarColourField({ make, model, value, onChange, error, onBlur, editable }: { make: string; model: string; value: string; onChange: (v: string) => void; error?: string | undefined; onBlur?: () => void; editable?: boolean }) {
  useCarList();
  const [own, setOwn] = useState(false);
  return (
    <View style={{ gap: 10 }}>
      <Field {...(editable === undefined ? {} : { editable })} key={own ? "own" : "list"} autoFocus={own} label="Colour" placeholder={own ? "Type the colour" : "e.g. White"} value={value} onChangeText={onChange} error={error} {...(onBlur ? { onBlur } : {})} autoCapitalize="words" maxLength={50} />
      {own && value.trim() && !knownColour(value) ? <New /> : null}
      {own || editable === false ? null : <PickRow label="Car colours" options={coloursFor(findCarModel(make, model)).map((c) => ({ value: c.name, ...(c.hex ? { dot: c.hex } : {}) }))} value={value} onPick={onChange} onOther={() => { onChange(""); setOwn(true); }} />}
    </View>
  );
}
