import React from 'react';
import { create, act } from 'react-test-renderer';
import { beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ calls: [] as any[], desk: {} as any, params: '', words: [] as any[] }));
// One object for each address, as Next gives it; a new one on every render would never settle.
const addresses = vi.hoisted(() => new Map<string, URLSearchParams>());
vi.mock("../lib/use-keep-fresh", () => ({ useKeepFresh: () => undefined }));
vi.mock('next/navigation', () => ({ useSearchParams: () => { const a = addresses.get(h.params) ?? new URLSearchParams(h.params); addresses.set(h.params, a); return a; }, useRouter: () => ({ replace: () => {}, push: () => {} }) }));
vi.mock('next/link', () => ({ default: ({ href, children }: any) => <a href={href}>{children}</a> }));
vi.mock('./SidePanel', () => ({ SidePanel: ({ title, sub, foot, open, children }: any) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
const admin = vi.hoisted(() => ({ claims: { tenantId: 't', role: 'admin' } }));
vi.mock('../lib/auth-context', () => ({ useAdminAuth: () => admin }));
vi.mock('../lib/firebase', () => ({ db: {}, functions: {} }));
vi.mock('../lib/catalogue-service', () => ({ getServicesIncludingHidden: async () => [
  { id: 'film', name: 'Premium', category: 'ppf', brand: 'Garware', active: true }, { id: 'coat', name: 'Gold', category: 'ceramic', brand: 'Fireball', active: true }, { id: 'wash', name: 'Regular Wash', category: 'washing', brand: null, active: true }] }));
vi.mock('../lib/orders-service', () => ({
  getOrdersDesk: async () => h.desk, updateProductOrder: async (...a: any[]) => { h.calls.push(a); }, saveProductStock: async (...a: any[]) => { h.calls.push(a); }, saveVendor: async (...a: any[]) => { h.calls.push(a); }, moveOrderToCar: async (...a: any[]) => { h.calls.push(['car', ...a]); },
}));
vi.mock('../lib/customers-service', () => ({ getCustomerCars: async () => [{ id: 'v1', make: 'Hyundai', model: 'Creta', registrationNumber: 'ZZ01' }, { id: 'v2', make: 'Kia', model: 'Seltos', registrationNumber: 'ZZ02' }] }));
vi.mock('../lib/expense-service', () => ({ createExpense: async (...a: any[]) => { h.calls.push(['spent', ...a]); } }));
vi.mock('../lib/customer-words-service', () => ({ customerWords: async (sent?: string) => { if (sent) h.calls.push(['sent', sent]); return h.words; } }));
import Page from '../app/(admin)/orders/page';
import { TellPanel, wordsFor } from './tell-customer';
import { vendorWords } from './order-desk';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const flat = (n: any): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(flat).join('|') : n?.children ? flat(n.children) : '');
const text = (r: any) => flat(r.toJSON());
const words = (n: any): string => (typeof n === 'string' ? n : n.children.map(words).join('|'));
const press = (r: any, label: string) => act(async () => { const b = r.root.findAll((n: any) => ['button', 'a'].includes(n.type) && words(n).includes(label))[0]; if (!b) throw new Error(`No "${label}"`); b.props.onClick({}); });
const links = (r: any): string[] => r.root.findAllByType('a').map((a: any) => decodeURIComponent(a.props.href));
const mount = async (el = <Page />) => { let r: any; await act(async () => { r = create(el); }); return r; };
const item = (state: string, o = {}) => ({ serviceId: 'film', name: 'Premium', state, expectedDate: null, orderedAt: null, hereAt: null, ...o });
const order = (id: string, state: string, o = {}) => ({ bookingId: id, customerId: 'c', customerName: 'Asha', phone: '+910000000000', hasApp: true, car: 'Hyundai Creta', plate: null, since: '2026-12-26T05:00:00Z', totalPaise: 11500000, paidPaise: 5750000, order: { step: state, items: [item(state, o)] } });
const stock = (o = {}) => ({ id: 'film', tenantId: 't', name: 'Premium', cars: 1, held: 1, tellMeAt: 1, vendorId: null, costPaise: null, lastDate: null, onTheWay: null, spare: [], updatedAt: 'x', ...o });
const vendor = { id: 'v', tenantId: 't', name: 'Sample Films', phone: '+910000000009', brands: ['Garware'], usualDays: 6, active: true, createdAt: '', updatedAt: '' };

beforeEach(() => { Object.assign(h, { calls: [], params: '', words: [], desk: { orders: [order('b1', 'to_order')], stock: [stock()], vendors: [vendor] } }); });

it('one message to the vendor covers every order and low stock, without customer, car or price', async () => {
  const r = await mount(), wa = links(r).find((l) => l.includes('wa.me')) ?? '';
  expect(text(r)).toContain('Sample Films');
  expect(wa).toContain('Garware Premium, for 2 cars');
  for (const secret of ['Asha', 'Creta', '₹']) expect(wa).not.toContain(secret);
  expect(vendorWords(['A', 'B'])).toContain('A, for 1 car\nB, for 1 car');
});

it('ordered, then received, in one tap each', async () => {
  const r = await mount();
  await press(r, 'Hyundai Creta, Asha'); await press(r, 'Ordered');
  expect(h.calls[0].slice(0, 2)).toEqual(['b1', 'film']);
  expect(h.calls[0][2]).toMatchObject({ step: 'ordered' });
  expect(h.calls[0][2].expectedDate).toMatch(/^\d{4}-\d\d-\d\d$/);
  h.desk = { ...h.desk, orders: [order('b2', 'ordered', { expectedDate: '2020-01-01' })] }; h.params = 'order=b2';
  const later = await mount();
  expect(text(later)).toContain('Was expected 1 Jan 2020');
  await press(later, 'Product received');
  expect(h.calls.at(-1)).toEqual(['b2', 'film', { step: 'received' }]);
});

it("the vendor's bill goes to Spending with the same tap, and the order moves to the customer's other car", async () => {
  h.desk = { ...h.desk, orders: [{ ...order('b2', 'ordered'), plate: 'ZZ01' }] }; h.params = 'order=b2';
  const r = await mount();
  const bill = r.root.findAll((n: any) => n.type === 'input' && n.props.placeholder === 'Optional, goes to Spending')[0];
  await act(async () => { bill.props.onChange({ target: { value: '4500' } }); });
  await press(r, 'Product received');
  expect(h.calls[0]).toMatchObject(['spent', expect.any(String), { amountPaise: 450_000, category: 'SUPPLIES', paidVia: 'UPI', vendor: 'Sample Films' }]);
  expect(h.calls[1]).toEqual(['b2', 'film', { step: 'received' }]);
  await press(r, 'Another car');
  expect(text(r)).not.toContain('ZZ01');
  await press(r, 'Kia Seltos');
  expect(h.calls.at(-1)).toEqual(['car', 'b2', 'v2']);
});

it('stock lists protection under its kind, never a wash, and counts by hand', async () => {
  h.params = 'show=stock';
  const r = await mount(), t = text(r);
  expect(t.indexOf('Ceramic')).toBeLessThan(t.indexOf('PPF'));
  expect(t).toContain('1 on the shelf, 1 held for a booking');
  expect(t).toContain('Not counted yet');
  expect(t).not.toContain('Regular Wash');
  await press(r, 'Fireball Gold');
  const count = r.root.findAll((n: any) => n.type === 'input' && n.props.placeholder === '0')[0];
  await act(async () => { count.props.onChange({ target: { value: '3' } }); });
  await act(async () => { r.root.findAllByType('form')[0].props.onSubmit({ preventDefault() {} }); });
  expect(h.calls[0]).toEqual(['coat', { do: 'save', cars: 3, tellMeAt: 1, vendorId: null, costPaise: null, lastDate: null }]);
});

it('customers without the app: the words are ready, and opening WhatsApp takes them off the list', async () => {
  const one = { id: 'n1', customerId: 'c', name: 'Asha Example', phone: '+910000000000', title: 'It is here', body: 'Pick your time.', entityType: 'Booking', entityId: 'b1', createdAt: '2026-12-26T05:00:00Z' };
  h.words = [one];
  const r = await mount(<TellPanel open onClose={() => {}} />);
  expect(wordsFor(one)).toBe('Hello Asha, this is AutoDeck. It is here. Pick your time.');
  expect(links(r).some((l) => l.includes('wa.me/910000000000?text=Hello Asha'))).toBe(true);
  await press(r, 'WhatsApp');
  expect(h.calls).toEqual([['sent', 'n1']]);
});
