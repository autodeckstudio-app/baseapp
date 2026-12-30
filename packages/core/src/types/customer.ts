import type { VehicleCategory } from "./service.js";
import type { NotificationTopicPrefs } from "./notification.js";

export interface Customer {
  id: string;
  tenantId: string;
  authUid: string;
  name: string;
  phone: string; // E.164 format, e.g. "+919876543210"
  email?: string; // lower-case; set for walk-in registrations and from Google sign-in
  notificationPrefs: {
    push: boolean;
    quietMode: boolean;
    /** Kinds of phone alert the customer wants. Missing means every kind is on. */
    topics?: NotificationTopicPrefs;
  };
  /** When they first signed in to the app themselves. null: added by the team and never signed in. Missing: not checked yet. */
  appSince?: string | null;
  /** Records Office said are other people, though they share an email or mobile. */
  notSameAs?: string[];
  createdAt: string;
  updatedAt: string;
  /** Storage path of the driving licence photo (private to the customer and studio staff). */
  licensePhotoUrl?: string | null;
  deletedAt: string | null;
}

// Plain copy of a car, stamped onto bookings, jobs and invoices so history still
// reads correctly after the vehicle record is permanently deleted.
// A snapshot is written from whatever the vehicle document holds, and a car
// record can legitimately be incomplete (imported, part-filled, or created
// before a field existed). Firestore rejects undefined, so every field is
// written as an explicit null instead of being dropped. Readers must treat a
// null as "not recorded" and never print the word null on a screen or a
// document (see vehicleSnapshotLabel).
export interface VehicleSnapshot {
  registrationNumber: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  color: string | null;
  photoUrl: string | null;
}

/** "Make Model", trimmed; "" when neither is recorded. Never returns "null". */
export function vehicleSnapshotLabel(s: Pick<VehicleSnapshot, 'make' | 'model'> | null | undefined): string {
  if (!s) return "";
  return [s.make, s.model].filter((x): x is string => typeof x === 'string' && x.trim() !== '').join(' ');
}

// One tombstone per permanently deleted car (doc id == the old vehicleId).
// Keeps the snapshot and owner so history lists can still label the car.
export interface DeletedVehicle {
  id: string; // == former vehicleId
  tenantId: string;
  ownerId: string;
  snapshot: VehicleSnapshot;
  deletedAt: string;
  deletedBy: string;
  // Written after the post-delete photo sweep; "failed" stays visible until a
  // retried delete sweeps again and rewrites it.
  photoCleanup?: { status: "done" | "failed"; deleted: number; attemptedAt: string };
}

export interface Vehicle {
  id: string;
  tenantId: string;
  ownerId: string; // customerId
  registrationNumber: string; // India plate format, tenant-configurable regex
  make: string;
  model: string;
  year: number;
  color: string;
  category: VehicleCategory | null; // used for service pricing; null if not yet set
  photoUrl: string | null;
  /** The photo the picture maker was last asked about, so it is asked only once per photo. Server only. */
  pictureAsked?: string;
  /** Storage path of the registration certificate (RC) photo. */
  rcPhotoUrl?: string | null;
  odometer: number | null; // km
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}
