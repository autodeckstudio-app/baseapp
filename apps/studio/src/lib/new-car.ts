// New car at the desk: what is typed, what it matches, and what is still missing. No price or size is ever assumed.
import { findCarModel, type Customer, type Vehicle, type VehicleCategory } from "@autodeck/core";
import type { CustomerDirectory } from "./lookup-service";

export interface CarDraft { plate: string; make: string; model: string; year: string; color: string; size: VehicleCategory | null }
export interface PersonDraft { name: string; phone: string; email: string }
export const NO_CAR: CarDraft = { plate: "", make: "", model: "", year: "", color: "", size: null };
export const NO_PERSON: PersonDraft = { name: "", phone: "", email: "" };

/** Spaces and dashes ignored. */
export const cleanPlate = (text: string): string => text.replace(/[^a-z0-9]/gi, "").toUpperCase();
/** Indian plate: two letters, two digits, one to three letters, four digits. */
export const plateOk = (text: string): boolean => /^[A-Z]{2}\d{2}[A-Z]{1,3}\d{4}$/.test(cleanPlate(text));

/** Cars already on file whose plate holds what was typed. */
export function platesLike(dir: CustomerDirectory | null, text: string): { customer: Customer; plate: string }[] {
  const q = cleanPlate(text);
  if (!dir || q.length < 3) return [];
  return dir.customers.flatMap((customer) => (dir.plates.get(customer.id) ?? []).filter((p) => cleanPlate(p).includes(q)).map((plate) => ({ customer, plate }))).slice(0, 6);
}

/** The list knows the size of a listed car; staff pick it for the rest. */
export const draftSize = (car: CarDraft): VehicleCategory | null => findCarModel(car.make, car.model)?.size ?? car.size;

/** The first thing still missing, in plain words, or null when the car can be saved. */
export function carProblem(car: CarDraft): string | null {
  if (!car.plate.trim()) return "Write the number plate.";
  if (!plateOk(car.plate)) return "Check the number plate. It looks like GJ 01 AB 1234.";
  if (!car.make.trim() || !car.model.trim()) return "Choose the brand and model.";
  if (!draftSize(car)) return "Choose the size of the car.";
  const year = Number(car.year);
  if (!/^\d{4}$/.test(car.year.trim()) || year < 1980 || year > new Date().getFullYear()) return "Write the year of the car, like 2022.";
  return null;
}

export function personProblem(p: PersonDraft): string | null {
  const phone = p.phone.replace(/[^\d+]/g, "");
  const email = p.email.trim();
  if (p.name.trim().length < 2) return "Write the customer's name.";
  if (phone && !/^\+?[0-9]{10,13}$/.test(phone)) return "Write a 10 digit mobile number, or leave it empty.";
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return "That email does not look right. Leave it empty if they have none.";
  return null;
}

export const personInput = (p: PersonDraft) => {
  const phone = p.phone.replace(/[^\d+]/g, ""); const email = p.email.trim().toLowerCase();
  return { name: p.name.trim(), ...(email ? { email } : {}), ...(phone ? { phone } : {}) };
};

export const carInput = (car: CarDraft, ownerId: string, category: VehicleCategory) => ({
  ownerId, registrationNumber: cleanPlate(car.plate), make: car.make.trim(), model: car.model.trim(), year: Number(car.year), color: car.color.trim() || "Unspecified", category,
});

export const samePlate = (v: Vehicle, plate: string): boolean => cleanPlate(v.registrationNumber) === cleanPlate(plate);

/** The six plain choices. "Not sure" starts with a check-up. */
export const WORK_AREAS = [
  { id: "washing", label: "Wash" }, { id: "detailing", label: "Detailing" }, { id: "paint", label: "Protection" },
  { id: "garage", label: "Repair" }, { id: "modifications", label: "Modifications" }, { id: "unsure", label: "Not sure" },
] as const;
export type WorkArea = (typeof WORK_AREAS)[number]["id"];
