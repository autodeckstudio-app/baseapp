// The pages a customer is likely to open next are fetched quietly once the first one stands, so a tap never waits for the
// network. One at a time, only while the phone has nothing else to do, and not at all when it asks to save data.
const NEXT: ReadonlyArray<() => Promise<unknown>> = [
  () => import("../app/(tabs)/catalogue/_layout"),
  () => import("../app/(tabs)/catalogue/index"),
  () => import("../app/(tabs)/garage/_layout"),
  () => import("../app/(tabs)/garage/index"),
  () => import("../app/(tabs)/bookings/_layout"),
  () => import("../app/(tabs)/bookings/index"),
  () => import("../app/(tabs)/profile"),
  () => import("../app/(tabs)/index"),
  () => import("../app/(tabs)/membership/_layout"),
  () => import("../app/(tabs)/membership/index"),
  () => import("../app/(tabs)/catalogue/[id]"),
  () => import("../app/(tabs)/bookings/[id]"),
  () => import("../app/(tabs)/book/_layout"),
  () => import("../app/(tabs)/book/[serviceId]"),
  () => import("../app/(tabs)/book/confirm"),
  () => import("../app/(tabs)/visit"),
  () => import("../app/(tabs)/garage/[id]"),
  () => import("../app/(tabs)/store/_layout"),
  () => import("../app/(tabs)/store/index"),
];
type Idle = { requestIdleCallback?: (f: () => void, o: { timeout: number }) => number };
const quiet = () => new Promise<void>((ok) => { const w = globalThis as unknown as Idle; if (w.requestIdleCallback) w.requestIdleCallback(ok, { timeout: 4000 }); else setTimeout(ok, 400); });
let begun = false;
export async function warmPages(pages = NEXT): Promise<void> {
  const net = (globalThis.navigator as unknown as { connection?: { saveData?: boolean } } | undefined)?.connection;
  if (begun || net?.saveData) return;
  begun = true;
  for (const page of pages) { await quiet(); try { await page(); } catch { begun = false; return; /* no network: try again with the next start */ } }
}
