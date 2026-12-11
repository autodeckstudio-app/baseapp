import { it, expect, vi, beforeEach } from 'vitest';
const h = vi.hoisted(() => ({ role: 'admin', tenant: 't', studio: 's', customer: 'c', row: null as any, signs: [] as any[], meta: null as any, exists: true, updates: [] as any[], audits: [] as any[] }));
vi.mock('../../middleware/rateLimit.js', () => ({ enforceRateLimit: async () => {}, subjectFrom: () => '' }));
vi.mock('../../lib/customer-identity.js', () => ({ requireCustomerDocId: async () => h.customer }));
vi.mock('../../middleware/audit.js', () => ({ writeAuditLog: (_tx: unknown, p: unknown) => { h.audits.push(p); } }));
vi.mock('firebase-admin/firestore', () => ({ getFirestore: () => ({
  collection: () => ({ doc: (id: string) => ({ id, get: async () => ({ id, exists: !!h.row, data: () => h.row }) }) }),
  runTransaction: async (fn: any) => fn({ get: async () => ({ data: () => h.row }), update: (_r: unknown, u: unknown) => { h.updates.push(u); } }),
}) }));
vi.mock('firebase-admin/storage', () => ({ getStorage: () => ({ bucket: () => ({ file: (path: string) => ({
  getSignedUrl: async (o: any) => { h.signs.push({ path, ...o }); return ['https://synthetic.invalid/x']; },
  exists: async () => [h.exists],
  getMetadata: async () => [h.meta],
}) }) }) }));
import { issueWarrantyCertificateUploadUrl, attachWarrantyCertificate, getWarrantyCertificateUrl } from '../../functions/warranty/certificate.js';
const auth = () => ({ uid: 'uid', token: { role: h.role, tenantId: h.tenant, studioId: h.studio } });
const P = 't/warranties/w/0f8fad5b-d9cb-469f-a165-70867728950e.pdf';
beforeEach(() => { h.role = 'admin'; h.tenant = 't'; h.studio = 's'; h.customer = 'c'; h.signs = []; h.updates = []; h.audits = []; h.exists = true;
  h.row = { tenantId: 't', studioId: 's', customerId: 'c', vehicleId: 'v', warrantyLabel: 'Garware Plus PPF', revokedAt: null };
  h.meta = { size: 2048, contentType: 'application/pdf', metadata: { customerId: 'c' } }; });

it('issues a create-only, owner-stamped upload URL inside the warranty folder for staff only', async () => {
  const r: any = await issueWarrantyCertificateUploadUrl.run({ data: { warrantyId: 'w', contentType: 'application/pdf' }, auth: auth() } as any);
  expect(r.path).toMatch(/^t\/warranties\/w\/[0-9a-f-]{36}\.pdf$/);
  expect(r.requiredHeaders).toMatchObject({ 'x-goog-if-generation-match': '0', 'x-goog-meta-customerId': 'c' });
  expect(h.signs[0]).toMatchObject({ action: 'write', version: 'v4' });
  h.role = 'customer';
  await expect(issueWarrantyCertificateUploadUrl.run({ data: { warrantyId: 'w', contentType: 'application/pdf' }, auth: auth() } as any)).rejects.toBeTruthy();
  h.role = 'studio'; h.studio = 'other';
  await expect(issueWarrantyCertificateUploadUrl.run({ data: { warrantyId: 'w', contentType: 'application/pdf' }, auth: auth() } as any)).rejects.toBeTruthy();
});

it('attaches only a verified file of this warranty and audit-logs it', async () => {
  const run = (path = P) => attachWarrantyCertificate.run({ data: { warrantyId: 'w', path }, auth: auth() } as any);
  await run();
  expect(h.updates[0]).toMatchObject({ certificatePath: P, certificateContentType: 'application/pdf', certificateAttachedBy: 'uid' });
  expect(h.audits[0]).toMatchObject({ action: 'warranty.certificateAttached', entityId: 'w' });
  for (const bad of [() => run('t/warranties/other/0f8fad5b-d9cb-469f-a165-70867728950e.pdf'), () => run('t/warranties/w/../x.pdf'),
    () => { h.meta.size = 11 * 1024 * 1024; return run(); }, () => { h.meta.metadata.customerId = 'x'; return run(); },
    () => { h.meta.contentType = 'text/html'; return run(); }, () => { h.exists = false; return run(); }, () => { h.row.revokedAt = '2026-12-01'; return run(); }]) {
    h.meta = { size: 2048, contentType: 'application/pdf', metadata: { customerId: 'c' } }; h.exists = true; h.row.revokedAt = null;
    await expect(bad()).rejects.toBeTruthy();
  }
  expect(h.updates).toHaveLength(1);
});

it('signs a short read URL only for the owner or scoped staff, and only once attached', async () => {
  const run = () => getWarrantyCertificateUrl.run({ data: { warrantyId: 'w' }, auth: auth() } as any);
  await expect(run()).rejects.toBeTruthy();
  h.row.certificatePath = P;
  h.role = 'customer'; await run();
  expect(h.signs[0]).toMatchObject({ path: P, action: 'read' });
  h.customer = 'someone-else'; await expect(run()).rejects.toBeTruthy();
  h.role = 'admin'; h.tenant = 'other'; await expect(run()).rejects.toBeTruthy();
  expect(h.signs).toHaveLength(1);
});
