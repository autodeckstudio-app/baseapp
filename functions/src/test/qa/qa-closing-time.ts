/**
 * Runs what the server does at closing time, once, for the whole journeys: scheduled jobs do not run by
 * themselves in the emulators. emulator-setup points every Firebase target at an emulator.
 */
import "../emulator-setup";
import { getFirestore } from "firebase-admin/firestore";
import { flagMissedBookings } from "../../lib/missed-bookings.js";

flagMissedBookings(getFirestore()).then((r) => { console.log(JSON.stringify(r)); process.exit(0); }, (e: unknown) => { console.error(e); process.exit(1); });
