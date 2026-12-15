import { it, expect, vi, beforeEach } from 'vitest';
import { create, act } from 'react-test-renderer';
import { createElement as h } from 'react';
const api = vi.hoisted(() => ({ change: vi.fn(), preview: vi.fn() }));
vi.mock('../lib/job-price-service', () => ({ changeJobService: (...a: any[]) => api.change(...a) }));
vi.mock('../lib/walkin-service', () => ({ previewServicePrice: (...a: any[]) => api.preview(...a) }));
const svc = (id: string, name: string, over: any = {}) => ({ id, name, tenantId: 't', active: true, ...over });
vi.mock('../hooks/usePublishedServices', () => ({ usePublishedServices: () => ({ services: [svc('wash', 'Express wash'), svc('foam', 'Foam wash'), svc('dent', 'Dent repair', { priceOnRequest: true }), svc('ask', 'Ask us', { catalogueEntryKind: 'enquiry' })], loading: false, error: null, revision: 1, refresh: () => {}, isCurrent: () => true }) }));
import { JobServiceEditor } from './JobServiceEditor';

const pb = { vehicleCategory: 'sedan', basePrice: 50000, scopeAdjustment: 0, addOns: [], subtotal: 50000, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0, taxRatePercent: 0, taxDescription: 'No tax', tax: 0, total: 50000, currency: 'INR' };
const job: any = { id: 'job-1', tenantId: 't', studioId: 's', serviceId: 'wash', status: 'VEHICLE_RECEIVED', paymentStatus: 'unpaid', updatedAt: 'stamp-1', priceBreakdown: pb, totalAmount: 50000, lines: [{ serviceId: 'wash', name: 'Express wash', price: 50000, durationMinutes: 60 }] };
const render = async (j: any) => { let tree: any; await act(async () => { tree = create(h(JobServiceEditor, { job: j, serviceName: 'Express wash', owner: 'staff', tenantId: 't' })) }); return tree; };
const text = (tree: any) => JSON.stringify(tree.toJSON());
const pickRow = (tree: any, name: string) => tree.root.findAll((n: any) => n.props.accessibilityState && n.props.onPress && n.findAll((c: any) => c.props.children === name).length > 0)[0];
const byLabel = (tree: any, label: string) => tree.root.findAll((n: any) => (n.props.accessibilityLabel === label || n.props.label === label) && (n.props.onPress || n.props.onChangeText))[0];

beforeEach(() => { api.change.mockReset(); api.preview.mockReset(); api.change.mockResolvedValue({ jobId: 'job-1', serviceId: 'foam', totalAmount: 80000 }); api.preview.mockResolvedValue({ breakdown: { ...pb, basePrice: 80000 } }); });

it('is absent, not disabled, when the job is locked', async () => {
  for (const over of [{ paymentStatus: 'paid' }, { paymentStatus: 'partial' }, { invoiceId: 'inv' }, { visitInvoiceId: 'vi' }, { status: 'DELIVERED' }, { status: 'CANCELLED' }, { status: 'IN_PROGRESS' }, { visitId: 'v' }]) {
    const tree = await render({ ...job, ...over });
    expect(tree.toJSON()).toBeNull();
    await act(async () => tree.unmount());
  }
});

it('offers only fixed-price catalogue services, requires a reason, and sends the exact payload', async () => {
  const tree = await render(job);
  expect(text(tree)).toContain('Express wash');
  await act(async () => byLabel(tree, 'Change service').props.onPress());
  expect(text(tree)).toContain('Only this job changes. The catalogue and price sheet are not touched.');
  expect(text(tree)).toContain('Foam wash');
  expect(text(tree)).not.toContain('Dent repair');
  expect(text(tree)).not.toContain('Ask us');
  const foam = pickRow(tree, 'Foam wash');
  await act(async () => foam.props.onPress());
  expect(api.preview).toHaveBeenCalledWith('foam', 'sedan');
  expect(byLabel(tree, 'New price in rupees').props.value).toBe('800');
  const save = () => tree.root.findAll((n: any) => n.props.label === 'Change service' && n.props.onPress)[0];
  expect(save().props.disabled).toBe(true);
  await act(async () => byLabel(tree, 'Reason for the service change').props.onChangeText('x'));
  expect(save().props.disabled).toBe(true);
  await act(async () => byLabel(tree, 'Reason for the service change').props.onChangeText('customer asked for foam'));
  expect(save().props.disabled).toBe(false);
  // Untouched prefill: the server prices it from the catalogue, no client price is sent.
  await act(async () => save().props.onPress());
  expect(api.change).toHaveBeenCalledWith({ jobId: 'job-1', serviceId: 'foam', reason: 'customer asked for foam', expectedUpdatedAt: 'stamp-1' });
  expect(text(tree)).toContain('Service changed.');
  await act(async () => tree.unmount());
});

it('sends a typed price in paise and shows the server message as-is on refusal', async () => {
  api.change.mockRejectedValueOnce(Object.assign(new Error('A payment already exists for this job. The service can only change before payment.'), { code: 'functions/failed-precondition' }));
  const tree = await render(job);
  await act(async () => byLabel(tree, 'Change service').props.onPress());
  const foam = pickRow(tree, 'Foam wash');
  await act(async () => foam.props.onPress());
  await act(async () => byLabel(tree, 'New price in rupees').props.onChangeText('750'));
  await act(async () => byLabel(tree, 'Reason for the service change').props.onChangeText('agreed at counter'));
  await act(async () => tree.root.findAll((n: any) => n.props.label === 'Change service' && n.props.onPress)[0].props.onPress());
  expect(api.change).toHaveBeenCalledWith({ jobId: 'job-1', serviceId: 'foam', reason: 'agreed at counter', expectedUpdatedAt: 'stamp-1', pricePaise: 75000 });
  expect(text(tree)).toContain('A payment already exists for this job. The service can only change before payment.');
  expect(text(tree)).not.toContain('Not saved');
  await act(async () => tree.unmount());
});
