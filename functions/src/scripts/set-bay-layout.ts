/**
 * Owner bay layout (2 Dec 2026): 2 wash, 3 protection, 3 garage.
 * Renames "General Bay N" to "Garage Bay N" and adds the missing bays. Never retypes, deactivates or removes a bay.
 *
 *   # dry run: prints the plan, writes nothing
 *   npx tsx src/scripts/set-bay-layout.ts --studio=<studioId> --project=<projectId>
 *   # apply: one transaction, with an audit entry per change
 *   npx tsx src/scripts/set-bay-layout.ts --studio=<studioId> --project=<projectId> --apply
 *
 * Without FIRESTORE_EMULATOR_HOST, --project is required; the script writes only to that project.
 */
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import type { AuthorizedUser } from "@autodeck/auth";
import type { StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { planBayLayout } from "../lib/bay-layout.js";
import { writeAuditLog } from "../middleware/audit.js";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const apply = process.argv.includes("--apply");
const studioId = arg("studio");
const project = arg("project");

async function main() {
  if (!studioId) throw new Error("Pass --studio=<studioId>.");
  const emulator = Boolean(process.env["FIRESTORE_EMULATOR_HOST"]);
  if (!emulator && !project) throw new Error("Live run: pass --project=<projectId>.");
  if (!getApps().length) initializeApp(project ? { projectId: project } : undefined);
  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.studioConfig()).doc(studioId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error(`studioConfig/${studioId} not found.`);
    const config = snap.data() as StudioConfig;
    const { bays, changes } = planBayLayout(config.bays ?? [], config.tenantId, studioId);
    for (const c of changes) {
      console.warn(c.kind === "rename" ? `rename ${c.bayId}: "${c.from}" -> "${c.to}"` : c.kind === "add" ? `add ${c.bay.id}: "${c.bay.name}" (${c.bay.bayType})` : `note: ${c.active} active ${c.bayType} bays, layout says ${c.target}. Left as is.`);
    }
    const writes = changes.filter((c) => c.kind !== "extra");
    if (!writes.length) { console.warn("Nothing to change."); return; }
    if (!apply) { console.warn(`Dry run: ${writes.length} change(s). Re-run with --apply.`); return; }
    const user = { uid: "system", displayName: "AutoDeck", email: null, claims: { role: "system", tenantId: config.tenantId, studioId: null } } as unknown as AuthorizedUser;
    tx.update(ref, { bays, updatedAt: new Date().toISOString() });
    for (const c of writes) {
      const bay = c.kind === "add" ? c.bay : bays.find((b) => b.id === c.bayId)!;
      writeAuditLog(tx, { action: "studio.config_updated", entityType: "Bay", entityId: bay.id, user, studioId, before: c.kind === "rename" ? { name: c.from } : null, after: { name: bay.name, bayType: bay.bayType, active: bay.active }, metadata: { change: c.kind === "add" ? "resource.created" : "resource.updated", source: "set-bay-layout" } });
    }
    console.warn(`Applied ${writes.length} change(s).`);
  });
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
