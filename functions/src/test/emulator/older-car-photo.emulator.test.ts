/** A car photo from before the picture maker is sent to it once, when it is opened. Fixtures only. */
import { expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { askForPicture } from "../../lib/car-picture-ticket";

const db = getFirestore(), T = "older-photo", at = (id: string, name: string) => `${T}/vehicles/${id}/${name}`;
const car = (id: string, over: object) => db.collection(COLLECTIONS.vehicles()).doc(id).set({ tenantId: T, ownerId: "c", make: "Other", model: "Car", year: 2020, color: "White", updatedAt: "then", ...over });
const tickets = async (id: string) => (await db.collection(COLLECTIONS.carPictures()).where("vehicleId", "==", id).get()).docs.map((d) => d.data());

it("is asked for once, never offered to others, and again only for a new photo", async () => {
  const path = at("old-1", "cover.a.jpg");
  await car("old-1", { photoUrl: path });
  await Promise.all([askForPicture(db, "old-1", path), askForPicture(db, "old-1", path)]);
  await askForPicture(db, "old-1", path);
  expect(await tickets("old-1")).toEqual([expect.objectContaining({ tenantId: T, vehicleId: "old-1", path, share: null })]);
  expect((await db.collection(COLLECTIONS.vehicles()).doc("old-1").get()).data()).toMatchObject({ photoUrl: path, pictureAsked: path, updatedAt: "then" });

  const next = at("old-1", "cover.b.jpg");
  await db.collection(COLLECTIONS.vehicles()).doc("old-1").update({ photoUrl: next });
  await askForPicture(db, "old-1", path);
  await askForPicture(db, "old-1", next);
  expect((await tickets("old-1")).map((t) => t["path"]).sort()).toEqual([path, next]);
});

it("leaves alone a finished picture, the RC photo, a removed car and a photo that is not the car's own", async () => {
  const cut = at("old-2", "cover.cut.x.webp"), rc = at("old-3", "rc.a.jpg"), gone = at("old-4", "cover.a.jpg"), foreign = at("other", "cover.a.jpg");
  await Promise.all([car("old-2", { photoUrl: cut }), car("old-3", { photoUrl: null, rcPhotoUrl: rc }), car("old-4", { photoUrl: gone, deletedAt: "x" }), car("old-5", { photoUrl: foreign })]);
  await Promise.all([askForPicture(db, "old-2", cut), askForPicture(db, "old-3", rc), askForPicture(db, "old-4", gone), askForPicture(db, "old-5", foreign), askForPicture(db, "never-saved", at("never-saved", "cover.a.jpg"))]);
  for (const id of ["old-2", "old-3", "old-4", "old-5", "never-saved"]) expect(await tickets(id)).toEqual([]);
});
