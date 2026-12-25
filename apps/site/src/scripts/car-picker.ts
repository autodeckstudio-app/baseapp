import { findCarModel, suggestCarMakes, suggestCarModels, CAR_MAKES } from "../../../../packages/core/src/car-models";
import { all, make, one } from "../lib/dom";
import { lookOf, myCar, setMyCar, type MyCar } from "../lib/my-car";
import { sidePicture } from "../lib/pictures";

type Choice = { make: string; model: string; year?: number; note?: string };
// The cars we have our own pictures of come first: a picture is quicker to find than a name.
const SEEN: Choice[] = [
  { make: "Hyundai", model: "Creta" }, { make: "Maruti Suzuki", model: "Swift", year: 2024, note: "2024 on" }, { make: "Maruti Suzuki", model: "Swift", year: 2022, note: "before 2024" },
  { make: "Tata", model: "Punch" }, { make: "Maruti Suzuki", model: "Fronx" }, { make: "Kia", model: "Seltos" }, { make: "Honda", model: "City" },
  { make: "Mahindra", model: "Scorpio" }, { make: "Mahindra", model: "Thar Roxx" }, { make: "Toyota", model: "Innova Hycross" },
];
const EVERY: Choice[] = CAR_MAKES.flatMap((m) => suggestCarModels(m.make, "", 99).map((model) => ({ make: m.make, model })));

function find(text: string): Choice[] {
  const q = text.trim();
  if (!q) return [];
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const k = squash(q), starts = EVERY.filter((c) => squash(c.model).startsWith(k) || squash(c.make + c.model).startsWith(k));
  const holds = EVERY.filter((c) => !starts.includes(c) && squash(c.make + c.model).includes(k));
  const exact = suggestCarMakes(q, 1).map((m) => findCarModel(m, q)).filter((m) => m !== null).map((m) => ({ make: m.make, model: m.model }));
  const seen = new Set<string>();
  return [...exact, ...starts, ...holds].filter((c) => { const id = c.make + c.model; return !seen.has(id) && !!seen.add(id); }).slice(0, 24);
}

function button(c: Choice, box: HTMLDialogElement): HTMLElement {
  const b = make("button", "car-choice"), car: MyCar = { ...myCar(), make: c.make, model: c.model, picked: true };
  b.type = "button";
  if (c.year) car.year = c.year; else delete car.year;
  const img = make("img");
  Object.assign(img, { src: sidePicture(lookOf(car)), alt: "", width: 420, height: 150, loading: "lazy" });
  const words = make("span");
  words.append(make("strong", "", c.model), make("small", "", c.note ? `${c.make}, ${c.note}` : c.make));
  b.append(img, words);
  b.addEventListener("click", () => { setMyCar({ make: c.make, model: c.model, picked: true, ...(c.year ? { year: c.year } : {}) }); box.close(); });
  return b;
}

let ready = false;
export function openPicker(box: HTMLDialogElement): void {
  const input = one<HTMLInputElement>("[data-car-search]", box)!, list = one("[data-car-list]", box)!, note = one("[data-car-note]", box)!;
  const draw = () => {
    const q = input.value.trim(), hits = q ? find(q) : SEEN;
    list.replaceChildren(...hits.map((c) => button(c, box)));
    note.textContent = q && !hits.length ? "We do not have this name yet. Try the brand, or pick a car of the same shape." : "";
    if (q && !hits.length) list.replaceChildren(...SEEN.map((c) => button(c, box)));
  };
  if (!ready) {
    ready = true;
    input.addEventListener("input", draw);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); all<HTMLButtonElement>("button", list)[0]?.click(); } });
  }
  input.value = "";
  draw();
}
