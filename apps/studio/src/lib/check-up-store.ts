// Where check-ups live on this phone, and how they are sent. The rules are in check-up-outbox.ts.
// Kept per signed-in person, so a shared phone never sends one person's work under another's name.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createCheckUpOutbox, type CheckUpOutbox, type SavedPhoto } from "./check-up-outbox";
import { updateInspection } from "./inspection-service";
import { attachInspectionPhoto, uploadJobPhoto } from "./job-photo-upload";

const DB = "autodeck-check-ups";
const PHOTOS = "photos";
type PhotoRow = SavedPhoto & { uid: string };
type Request = { result: unknown; error: unknown; onsuccess: (() => void) | null; onerror: (() => void) | null };
type Database = { createObjectStore: (n: string, o: { keyPath: string }) => void; transaction: (n: string, m: "readonly" | "readwrite") => { objectStore: (n: string) => { getAll: () => Request; put: (v: PhotoRow) => Request; delete: (id: string) => Request } }; close: () => void };

const done = <T,>(r: Request): Promise<T> => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result as T); r.onerror = () => reject(r.error); });

/** Photos are too big for the small text store, so they use the browser's own database. */
async function withPhotos<T>(mode: "readonly" | "readwrite", run: (s: ReturnType<ReturnType<Database["transaction"]>["objectStore"]>) => Request): Promise<T> {
  const idb = (globalThis as { indexedDB?: { open: (n: string, v: number) => Request & { onupgradeneeded: (() => void) | null } } }).indexedDB;
  if (!idb) throw new Error("This phone cannot keep photos without internet.");
  const open = idb.open(DB, 1);
  open.onupgradeneeded = () => (open.result as Database).createObjectStore(PHOTOS, { keyPath: "id" });
  const db = await done<Database>(open);
  try { return await done<T>(run(db.transaction(PHOTOS, mode).objectStore(PHOTOS))); } finally { db.close(); }
}

const boxes = new Map<string, CheckUpOutbox>();
export function checkUpsFor(uid: string): CheckUpOutbox {
  const made = boxes.get(uid);
  if (made) return made;
  const key = `autodeck.check-ups:${uid}`;
  const box = createCheckUpOutbox({
    read: async () => JSON.parse((await AsyncStorage.getItem(key)) ?? "{}"),
    write: (all) => AsyncStorage.setItem(key, JSON.stringify(all)),
    photos: {
      list: async () => (await withPhotos<PhotoRow[]>("readonly", (s) => s.getAll())).filter((p) => p.uid === uid),
      put: async (p) => { await withPhotos("readwrite", (s) => s.put({ ...p, uid })); },
      remove: async (id) => { await withPhotos("readwrite", (s) => s.delete(id)); },
    },
    send: (jobId, edit) => updateInspection({
      jobId,
      ...(edit.items ? { items: Object.entries(edit.items).map(([k, v]) => ({ key: k, ...v })) } : {}),
      ...(edit.overallNotes !== undefined ? { overallNotes: edit.overallNotes } : {}),
    }),
    uploadPhoto: (jobId, photo) => uploadJobPhoto("issueInspectionPhotoUploadUrl", jobId, photo),
    attachPhoto: attachInspectionPhoto,
    newId: () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    now: Date.now,
  });
  boxes.set(uid, box);
  return box;
}
