// The store shelf for autodeck.in. Anonymous and read-only: the same items a signed-in customer sees while the store
// is open, and nothing at all while it is closed. No stock counts, no codes, no cost. Orders are placed in the app.
import { onRequest } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import type { StoreProduct } from "@autodeck/core";
import { TENANT_ID } from "../../lib/tenant.js";
import { storeReleaseEnabled } from "../../lib/release-gates.js";
import { settingsFrom, tenantProducts } from "./store.js";

const rupees = (paise: number): string => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function publicStoreItem(p: StoreProduct) {
  return {
    id: p.id, name: p.name, department: p.department, blurb: p.blurb, priceLabel: rupees(p.pricePaise),
    fittedAtStudio: p.fittedAtStudio === true, facts: p.facts ?? [], limitedCount: p.limitedCount ?? null,
    variants: p.variants.map((v) => ({ label: v.label, soldOut: v.stock <= 0 })), soldOut: p.variants.every((v) => v.stock <= 0),
  };
}

export async function readPublicStore(tenantId = TENANT_ID) {
  const closed = { open: false, products: [] as ReturnType<typeof publicStoreItem>[] };
  if (!storeReleaseEnabled()) return closed;
  const db = getFirestore();
  if (!settingsFrom((await db.collection(COLLECTIONS.storeSettings()).doc(tenantId).get()).data()).open) return closed;
  const products = (await tenantProducts(db, tenantId))
    .filter((p) => p.active && Number.isInteger(p.pricePaise) && p.pricePaise > 0)
    .sort((a, b) => (a.sortOrder ?? 1000) - (b.sortOrder ?? 1000) || a.name.localeCompare(b.name));
  return { open: true, products: products.map(publicStoreItem) };
}

export const getPublicStore = onRequest(
  { region: "asia-south1", invoker: "public", cors: ["https://www.autodeck.in", "https://autodeck.in"], maxInstances: 5, timeoutSeconds: 30 },
  async (req, res) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "no-store, max-age=0");
    if (req.method !== "GET") { res.status(405).json({ error: "Read-only store" }); return; }
    try {
      const shelf = await readPublicStore();
      // A minute at the edge is fresh enough for a shelf, and keeps a busy day from reading it for every visitor.
      res.set("Cache-Control", "public, max-age=60");
      res.status(200).json(shelf);
    } catch { res.status(503).json({ error: "The store could not be checked. Please try again." }); }
  },
);
