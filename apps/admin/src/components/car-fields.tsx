"use client";

// Brand, model, colour and size of a car, the same on every office form. Pick from the shared list, or choose
// "Other" and type it: the car then waits under "Cars to add" until it is put on the list for everyone.
import { useState } from "react";
import { STAFF_SEGMENTS, coloursFor, findCarMake, findCarModel, suggestCarMakes, suggestCarModels } from "@autodeck/core";
import { useCarList } from "@autodeck/ui/car-list";
import { Named } from "../experience/office-kit";

export interface CarWords { make: string; model: string; color: string; category: string }
const OTHER = "\u0000other";

function PickOrType({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  const [own, setOwn] = useState(false);
  const typed = own || Boolean(value.trim() && !options.includes(value));
  return (
    <Named name={label}>
      <select className="of-field" aria-label={label} value={typed ? OTHER : value} onChange={(e) => { const other = e.target.value === OTHER; setOwn(other); onChange(other ? "" : e.target.value); }}>
        <option value="">Choose</option>{options.map((o) => <option key={o} value={o}>{o}</option>)}<option value={OTHER}>Other</option>
      </select>
      {typed ? <input className="of-field" autoFocus={own} aria-label={`${label}, typed`} placeholder={`Type the ${label.toLowerCase()}`} maxLength={50} value={value} onChange={(e) => { setOwn(true); onChange(e.target.value); }} /> : null}
    </Named>
  );
}

/** `sizes` is off where a form has no size, such as a car for sale. */
export function CarFields({ car, onChange, sizes = true }: { car: CarWords; onChange: (part: Partial<CarWords>) => void; sizes?: boolean }) {
  useCarList();
  const brand = findCarMake(car.make), listed = findCarModel(car.make, car.model);
  return (
    <>
      <div className="of-pair">
        <PickOrType label="Brand" options={suggestCarMakes("", 200)} value={brand?.make ?? car.make} onChange={(make) => onChange({ make, model: "", category: "" })} />
        <PickOrType key={brand?.make ?? "other"} label="Model" options={suggestCarModels(car.make, "", 200)} value={car.model} onChange={(model) => onChange({ model })} />
      </div>
      <div className="of-pair">
        <PickOrType label="Colour" options={coloursFor(listed).map((c) => c.name)} value={car.color} onChange={(color) => onChange({ color })} />
        {sizes ? <Named name="Size">{listed ? <input className="of-field" aria-label="Size" readOnly value={listed.sizeLabel} /> : <select className="of-field" aria-label="Size" value={car.category} onChange={(e) => onChange({ category: e.target.value })}><option value="">Choose</option>{STAFF_SEGMENTS.map((c) => <option key={c.key} value={c.value}>{c.label}</option>)}</select>}</Named> : null}
      </div>
    </>
  );
}
/** The size to save: the list knows a listed car, the office picks the rest. */
export const carFieldsSize = (car: CarWords): string => findCarModel(car.make, car.model)?.size ?? car.category;
