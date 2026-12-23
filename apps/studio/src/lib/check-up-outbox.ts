// Check-ups that keep working without internet. Every tap and note is written on this phone first and
// sent after, so a dropped connection never loses one. Sending the same values twice is harmless: the
// server stores them as they are, and a photo path is only ever added once. No Firebase here (tested directly).
import type { Inspection, InspectionRating } from "@autodeck/core";

export interface ItemEdit { rating?: InspectionRating | null; notes?: string | null }
export interface CheckUpEdit { items?: Record<string, ItemEdit>; overallNotes?: string | null }
/** What this phone holds for one car: the last version it saw and what still has to be sent. */
export interface SavedCheckUp { jobId: string; label: string; seen: Inspection | null; edit: CheckUpEdit; refused: string | null; at: number }
export interface SavedPhoto { id: string; jobId: string; blob: Blob; path: string | null }

export interface CheckUpDeps {
  read: () => Promise<Record<string, SavedCheckUp>>;
  write: (all: Record<string, SavedCheckUp>) => Promise<void>;
  photos: { list: () => Promise<SavedPhoto[]>; put: (p: SavedPhoto) => Promise<void>; remove: (id: string) => Promise<void> };
  send: (jobId: string, edit: CheckUpEdit) => Promise<void>;
  uploadPhoto: (jobId: string, blob: Blob) => Promise<string>;
  attachPhoto: (jobId: string, path: string) => Promise<void>;
  newId: () => string;
  now: () => number;
}

export interface CheckUpView { saved: SavedCheckUp | null; photos: SavedPhoto[]; waiting: boolean; sending: boolean }

export const hasEdit = (e: CheckUpEdit): boolean => Object.keys(e.items ?? {}).length > 0 || e.overallNotes !== undefined;

export function mergeEdit(base: CheckUpEdit, next: CheckUpEdit): CheckUpEdit {
  const items: Record<string, ItemEdit> = { ...base.items };
  for (const [key, v] of Object.entries(next.items ?? {})) items[key] = { ...items[key], ...v };
  const overallNotes = next.overallNotes !== undefined ? next.overallNotes : base.overallNotes;
  return { ...(Object.keys(items).length ? { items } : {}), ...(overallNotes !== undefined ? { overallNotes } : {}) };
}

/** What is left once `sent` reached the server. Anything changed again meanwhile stays. */
export function withoutSent(now: CheckUpEdit, sent: CheckUpEdit): CheckUpEdit {
  const items: Record<string, ItemEdit> = {};
  for (const [key, v] of Object.entries(now.items ?? {})) {
    const s = sent.items?.[key];
    const left: ItemEdit = {};
    if (v.rating !== undefined && v.rating !== s?.rating) left.rating = v.rating;
    if (v.notes !== undefined && v.notes !== s?.notes) left.notes = v.notes;
    if (Object.keys(left).length) items[key] = left;
  }
  return { ...(Object.keys(items).length ? { items } : {}), ...(now.overallNotes !== undefined && now.overallNotes !== sent.overallNotes ? { overallNotes: now.overallNotes } : {}) };
}

/** The checklist as staff should see it: the server's version with this phone's unsent changes on top. */
export function withEdit(inspection: Inspection, edit: CheckUpEdit): Inspection {
  return {
    ...inspection,
    overallNotes: edit.overallNotes !== undefined ? edit.overallNotes : inspection.overallNotes,
    checklist: inspection.checklist.map((i) => ({ ...i, ...edit.items?.[i.key] })),
  };
}

/** A clear no from the server is final; anything else (no signal, timeout, server busy) is tried again later. */
const FINAL = new Set(["failed-precondition", "permission-denied", "not-found", "invalid-argument"]);
export function isFinalRefusal(err: unknown): boolean {
  return FINAL.has(String((err as { code?: string } | null)?.code ?? "").replace(/^functions\//, ""));
}

export function createCheckUpOutbox(deps: CheckUpDeps) {
  let all: Record<string, SavedCheckUp> = {};
  let photos: SavedPhoto[] = [];
  const sending = new Set<string>();
  const again = new Set<string>();
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());
  let writes: Promise<unknown> = Promise.resolve();
  const loaded = (async () => {
    all = await deps.read().catch(() => ({}));
    photos = await deps.photos.list().catch(() => []);
    tell();
  })();
  const persist = (): Promise<void> => {
    const copy = { ...all };
    const next = writes.then(() => deps.write(copy));
    writes = next.catch(() => undefined);
    return next;
  };
  const rowFor = (jobId: string): SavedCheckUp => all[jobId] ?? { jobId, label: "", seen: null, edit: {}, refused: null, at: deps.now() };
  const waiting = (jobId: string) => hasEdit(all[jobId]?.edit ?? {}) || photos.some((p) => p.jobId === jobId);

  async function flush(jobId: string): Promise<void> {
    await loaded;
    if (sending.has(jobId)) { again.add(jobId); return; }
    if (!waiting(jobId) || all[jobId]?.refused) return;
    sending.add(jobId);
    tell();
    try {
      do {
        again.delete(jobId);
        const edit = rowFor(jobId).edit;
        if (hasEdit(edit)) {
          await deps.send(jobId, edit);
          const row = rowFor(jobId);
          // The sent values count as seen at once, so a rating never blinks off while the server's copy travels back.
          all = { ...all, [jobId]: { ...row, seen: row.seen ? withEdit(row.seen, edit) : null, edit: withoutSent(row.edit, edit) } };
          await persist();
          tell();
        }
        for (const p of photos.filter((x) => x.jobId === jobId)) {
          const path = p.path ?? await deps.uploadPhoto(jobId, p.blob);
          if (!p.path) {
            // The upload is remembered before it is attached, so a lost answer never uploads the photo twice.
            const stored = { ...p, path };
            await deps.photos.put(stored);
            photos = photos.map((x) => (x.id === p.id ? stored : x));
          }
          await deps.attachPhoto(jobId, path);
          await deps.photos.remove(p.id);
          photos = photos.filter((x) => x.id !== p.id);
          tell();
        }
      } while (again.has(jobId) || hasEdit(rowFor(jobId).edit));
    } catch (err) {
      if (isFinalRefusal(err)) {
        all = { ...all, [jobId]: { ...rowFor(jobId), refused: err instanceof Error && err.message ? err.message : "The studio system did not accept these changes." } };
        await persist().catch(() => undefined);
      }
    } finally {
      sending.delete(jobId);
      again.delete(jobId);
      tell();
    }
  }

  return {
    subscribe(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l); }; },
    ready: loaded,
    view: (jobId: string): CheckUpView => ({ saved: all[jobId] ?? null, photos: photos.filter((p) => p.jobId === jobId), waiting: waiting(jobId), sending: sending.has(jobId) }),
    list: (): CheckUpView[] => [...new Set([...Object.keys(all), ...photos.map((p) => p.jobId)])].map((id) => ({ saved: rowFor(id), photos: photos.filter((p) => p.jobId === id), waiting: waiting(id), sending: sending.has(id) })).sort((a, b) => b.saved!.at - a.saved!.at),
    /** Keep the latest version the server showed, so the check-up opens without internet. A finished one with nothing to send is dropped. */
    async remember(inspection: Inspection, label: string): Promise<void> {
      await loaded;
      const id = inspection.jobId;
      if (inspection.status === "finalized" && !waiting(id)) {
        if (!all[id]) return;
        const { [id]: _done, ...rest } = all;
        all = rest;
      } else all = { ...all, [id]: { ...rowFor(id), seen: inspection, label: label || rowFor(id).label } };
      tell();
      await persist();
    },
    /** Resolves once the change is safe on this phone. Sending carries on by itself. */
    async save(jobId: string, edit: CheckUpEdit): Promise<void> {
      await loaded;
      all = { ...all, [jobId]: { ...rowFor(jobId), edit: mergeEdit(rowFor(jobId).edit, edit), at: deps.now() } };
      tell();
      await persist();
      void flush(jobId);
    },
    async addPhoto(jobId: string, blob: Blob): Promise<void> {
      await loaded;
      const p: SavedPhoto = { id: deps.newId(), jobId, blob, path: null };
      await deps.photos.put(p);
      photos = [...photos, p];
      tell();
      void flush(jobId);
    },
    flush,
    async flushAll(): Promise<void> {
      await loaded;
      for (const id of new Set([...Object.keys(all), ...photos.map((p) => p.jobId)])) await flush(id);
    },
    /** Only after the server said no: drop what it will never accept. */
    async discard(jobId: string): Promise<void> {
      await loaded;
      for (const p of photos.filter((x) => x.jobId === jobId)) await deps.photos.remove(p.id);
      photos = photos.filter((p) => p.jobId !== jobId);
      all = { ...all, [jobId]: { ...rowFor(jobId), edit: {}, refused: null } };
      tell();
      await persist();
    },
  };
}
export type CheckUpOutbox = ReturnType<typeof createCheckUpOutbox>;
