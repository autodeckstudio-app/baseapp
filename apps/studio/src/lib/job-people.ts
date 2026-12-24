import { carPaint, type CarPaint, type ServiceJob } from "@autodeck/core";

// Fields are nullable because a snapshot of an incomplete car record carries
// explicit nulls (see VehicleSnapshot); carLabel already skips empty parts.
export interface VehicleLite { make: string | null; model: string | null; registrationNumber: string | null; color?: string | null }

/** "Toyota Land Cruiser · GJ 01 AB 1234", or whatever part is known. */
export function carLabel(v: Partial<VehicleLite> | null | undefined): string | undefined {
  if (!v) return undefined;
  const name = [v.make, v.model].filter(Boolean).join(" ");
  const label = [name, v.registrationNumber].filter(Boolean).join(" \u00b7 ");
  return label || undefined;
}

/** The car for a job: the live vehicle record, else the copy saved on the job. */
export function jobCar(job: ServiceJob, vehicles: Record<string, VehicleLite | undefined>): string | undefined {
  return carLabel(vehicles[job.vehicleId] ?? job.vehicleSnapshot);
}

export interface CarFace { name: string; model: string; plate: string; paint: CarPaint }

/** What a list or bay shows for a car: short names and the closest paint. An unknown colour shows the white car. */
export function carFace(v: Partial<VehicleLite> | null | undefined): CarFace {
  const model = v?.model?.trim() || v?.make?.trim() || "Car";
  return { name: [v?.make, v?.model].filter(Boolean).join(" ") || "Car", model, plate: v?.registrationNumber ?? "", paint: carPaint(v?.color) ?? "white" };
}

export function jobFace(job: ServiceJob, vehicles: Record<string, VehicleLite | undefined>): CarFace {
  return carFace(vehicles[job.vehicleId] ?? job.vehicleSnapshot);
}
