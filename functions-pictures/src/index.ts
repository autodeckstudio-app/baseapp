// Turns a new car photo into the clean studio picture. It lives apart from the other functions because its tools are
// large, and it wakes only when a photo is added (a carPictures ticket, written by publishVehiclePhoto).
import { randomUUID } from "node:crypto";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { carPicture, type Tools } from "./car-picture.js";
import { paintTicket } from "./ticket.js";

if (!getApps().length) initializeApp();

export const makeCarPicture = onDocumentCreated(
  { document: "carPictures/{ticketId}", region: "asia-south1", memory: "8GiB", cpu: 2, timeoutSeconds: 300, concurrency: 1, maxInstances: 2, retry: false },
  async (event) => {
    const ticket = event.data;
    if (!ticket) return;
    const { tools } = (await import("./tools.js")) as { tools: Tools };
    await paintTicket(ticket.ref, ticket.data(), { db: getFirestore(), bucket: getStorage().bucket(), paint: (photo) => carPicture(photo, tools), id: randomUUID });
  },
);
