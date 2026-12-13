/**
 * One pass over /visitIntakes: fill the office send count and last offered
 * amount from the immutable revisions, so the office history can show
 * "Sent 3 times · last ₹4,900 (rev 3) · earlier ₹4,500 (rev 2)" for estimates
 * created before those fields existed.
 *
 *   # dry run: prints what would change, writes nothing
 *   npx tsx src/scripts/backfill-intake-offers.ts --tenant=<id>
 *
 *   # apply: same scan, writes offerCount, lastOfferedAt and
 *   # lastOfferedTotalPaise only
 *   npx tsx src/scripts/backfill-intake-offers.ts --tenant=<id> --apply
 *
 * Refuses (exit 3) on any draft or offered estimate and on any estimate whose
 * send time has no audit entry.
 *
 * Safety: exactly three derived fields are written and only when they differ.
 * Amounts, lines, status, revision, expiresAt and updatedAt stay untouched, so
 * the intake/revision hash check still passes. Safe to re-run: a second pass
 * finds nothing to change. A live run needs the owner's approval; without
 * FIRESTORE_EMULATOR_HOST it refuses unless --project=<id> is passed.
 */
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { visitIntakeTotal, type VisitIntake } from '@autodeck/core';
import { COLLECTIONS } from "@autodeck/database";

const args = process.argv.slice(2);
const flag = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const tenantId = flag('tenant');
const apply = args.includes('--apply');
const project = flag('project');
if (!tenantId) {
  console.error('Refuse: pass --tenant=<id>. An unscoped run would touch every tenant.');
  process.exit(2);
}
if (!process.env['FIRESTORE_EMULATOR_HOST'] && !project) {
  console.error('Refuse: no FIRESTORE_EMULATOR_HOST and no --project=<id> for a live target.');
  process.exit(2);
}

async function main() {
  initializeApp(project ? { credential: applicationDefault(), projectId: project } : { credential: applicationDefault() });
  const db = getFirestore();
  const rows = await db.collection(COLLECTIONS.visitIntakes()).where('tenantId', '==', tenantId).get();
  let changed = 0;
  for (const doc of rows.docs) {
    const intake = doc.data() as VisitIntake & { createdAt: string; offerCount?: number; lastOfferedAt?: string | null; lastOfferedTotalPaise?: number | null };
    const revs = await doc.ref.collection('revisions').get();
    const sent = revs.docs
      .map((r) => r.data() as VisitIntake & { createdAt: string })
      .filter((r) => r.status !== 'draft')
      .sort((a, b) => a.revision - b.revision);
    const last = sent[sent.length - 1];
    // Send time comes from the audit entry written when that revision went out.
    // A revision's updatedAt is rewritten by repairs and by closing a car's
    // estimates, so it is never a send time.
    const audits = await db.collection(COLLECTIONS.auditLog()).where('entityId', '==', doc.id).get();
    const sentAt = new Map<number, string>();
    for (const a of audits.docs) {
      const e = a.data() as { action?: string; createdAt?: string; after?: { revision?: number } };
      if ((e.action === 'visit.intakePrepared' || e.action === 'visit.intakeOffered') && typeof e.after?.revision === 'number' && e.createdAt) sentAt.set(e.after.revision, e.createdAt);
    }
    if (last && !sentAt.has(last.revision)) {
      console.error(`REFUSE ${doc.id}: no audit entry for revision ${last.revision}, so the send time cannot be proven.`);
      process.exit(3);
    }
    // The intake and its current revision are hashed together by the server.
    // Adding fields to only one of them breaks every action on a live estimate.
    const live = intake.status === 'draft' || intake.status === 'offered';
    if (live) {
      console.error(`REFUSE ${doc.id}: status ${intake.status} is live. This script does not write revision documents, so running it would break the intake/revision hash check. Write both documents in one change first.`);
      process.exit(3);
    }
    const next = {
      offerCount: sent.length,
      lastOfferedAt: last ? sentAt.get(last.revision)! : null,
      lastOfferedTotalPaise: last ? visitIntakeTotal(last) : null,
    };
    const current = { offerCount: intake.offerCount ?? 0, lastOfferedAt: intake.lastOfferedAt ?? null, lastOfferedTotalPaise: intake.lastOfferedTotalPaise ?? null };
    if (current.offerCount === next.offerCount && current.lastOfferedAt === next.lastOfferedAt && current.lastOfferedTotalPaise === next.lastOfferedTotalPaise) continue;
    changed++;
    console.log(`${doc.id} status=${intake.status} ${JSON.stringify(current)} -> ${JSON.stringify(next)}`);
    if (apply) await doc.ref.update(next);
  }
  console.log(`${apply ? 'Applied' : 'Dry run'}: ${changed} of ${rows.size} estimates ${apply ? 'updated' : 'would change'}.`);
}

void main().catch((e) => {
  console.error('Backfill failed', e instanceof Error ? e.message : e);
  process.exit(1);
});
