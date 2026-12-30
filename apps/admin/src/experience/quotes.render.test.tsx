import React from 'react';
import { create, act } from 'react-test-renderer';
import { beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ claims: { tenantId: 't', role: 'admin' }, calls: [] as any[], byPhase: {} as Record<string, any[]>, garage: [] as any[], sent: [] as any[], asked: [] as any[], history: [] as any[], cursor: null as any, services: [] as any[], decided: [] as any[], answered: [] as any[] }));
vi.mock("../lib/use-keep-fresh", () => ({ useKeepFresh: () => undefined }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: (to: string) => h.calls.push({ to }) }) }));
vi.mock('next/link', () => ({ default: ({ href, children }: any) => <a href={href}>{children}</a> }));
vi.mock('./SidePanel', () => ({ SidePanel: ({ title, sub, foot, open, children }: any) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
vi.mock('@autodeck/ui/car-list', () => ({ carColorHex: () => '', CarPicture: () => null }));
vi.mock('../lib/auth-context', () => ({ useAdminAuth: () => ({ claims: h.claims }) }));
vi.mock('../lib/firebase', () => ({ db: {}, functions: {} }));
vi.mock('../lib/catalogue-service', () => ({ getServiceCatalogue: async () => h.services }));
vi.mock('../lib/use-labels', () => ({ useRecords: (_: string, ids: string[]) => Object.fromEntries(ids.map((id) => [id, id === 'c1' ? { name: 'Sample person', phone: '9000000000' } : null])) }));
vi.mock('../lib/office-queues', () => ({ listenToGaragePrices: (_t: string, cb: any) => { cb(h.garage); return () => {}; } }));
vi.mock('../lib/bookings-service', () => ({ decideQuoteDraft: async (x: any) => { h.decided.push(x); }, officeAnswerQuote: async (x: any) => { h.answered.push(x); } }));
vi.mock('../lib/quotes-service', () => ({
  getQuotes: async (studioId: string, phase: string, cursor: any) => { h.calls.push({ studioId, phase, cursor }); return { quotes: cursor ? [] : h.byPhase[phase] ?? [], nextCursor: cursor ? null : h.cursor, limited: false }; },
  getQuoteHistory: async (_s: string, key: any) => { h.calls.push(key); return h.history; },
  sendQuoteCommand: async (q: any, command: any) => { h.calls.push({ command }); return { ...q, version: q.version + 1, phase: command.kind === 'offer' || command.kind === 'reopen' ? 'offered' : command.kind === 'office_answer' ? 'accepted' : command.kind === 'close' ? 'declined' : q.phase, ...(command.offer ? { offer: command.offer } : {}) }; },
  listenToAskedPrices: (_t: string, cb: any) => { cb(h.asked); return () => {}; },
  listenToSentPrices: (_t: string, cb: any) => { cb(h.sent); return () => {}; },
}));
vi.mock('../lib/orders-service', () => ({ orderAcceptedPrice: vi.fn(), getOrdersDesk: async () => ({ orders: [], stock: [{ id: 'svc', name: 'Pads', vendorId: 'v2', costPaise: 60000 }], vendors: [{ id: 'v1', name: 'First vendor', phone: '9100000001', brands: [], active: true }, { id: 'v2', name: 'Usual vendor', phone: '9100000002', brands: ['Brembo'], active: true }, { id: 'v3', name: 'No number', phone: null, brands: [], active: true }] }) }));
import Page from '../app/(admin)/garage-prices/page';

const flat = (n: any): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(flat).join('|') : n?.children ? flat(n.children) : '');
const text = (r: any) => flat(r.toJSON());
const button = (r: any, label: string) => { const b = r.root.findAll((n: any) => n.type === 'button' && flat(n.children.map((c: any) => (typeof c === 'string' ? c : { children: c.children }))).includes(label))[0]; if (!b) throw new Error(`No button "${label}" in ${text(r)}`); return b; };
const press = (r: any, label: string) => act(async () => { button(r, label).props.onClick(); });
const type = (r: any, label: string, value: string) => act(async () => { r.root.findAll((n: any) => typeof n.type === 'string' && n.props['aria-label'] === label)[0].props.onChange({ target: { value } }); });
const send = (r: any, i = 0) => act(async () => { r.root.findAllByType('form')[i].props.onSubmit({ preventDefault() {} }); });
const mount = async () => { let r: any; await act(async () => { r = create(<Page />); }); return r; };
const command = () => h.calls.filter((c) => c.command).at(-1)?.command;

const lines = [{ kind: 'part', label: 'Brake pads', amountPaise: 90000 }, { kind: 'labour', label: 'Fitting', amountPaise: 60000 }];
const draft = { revision: 1, state: 'with_office', lines, findings: 'Pads worn to 2 mm', returnNote: null, submittedAt: 1 };
const offer = { revision: 1, totalPaise: 150000, workingMinutes: 240, included: 'Pads', excluded: '', termsVersion: 'v1', lines };
const quote = { id: 'q', customerId: 'c1', studioId: 's', version: 1, phase: 'inspection_completed', scope: { coverage: 'Brake work', productKey: null, serviceId: 'svc', vehicleId: 'car1' }, offer: null, findings: null, draft, history: [{ at: 1, by: 'staff', event: 'draft' }], customer: { name: 'Sample person' }, vehicle: { make: 'Tata', model: 'Nexon', registrationNumber: null }, service: { name: 'Brakes' } };

beforeEach(() => { Object.assign(h, { calls: [], byPhase: {}, garage: [], sent: [], asked: [], history: [], cursor: null, services: [], decided: [], answered: [] }); });

it('sends a garage price from the team, or sends it back with what to change', async () => {
  h.garage = [{ draft: { id: 'b1', bookingId: 'b1', revision: 3, lines, findings: 'Pads worn', submittedAt: '2026-12-10T09:00:00Z' }, car: 'Hyundai Creta', subtotalPaise: 150000 }];
  const r = await mount();
  await press(r, 'Hyundai Creta');
  expect(text(r)).toContain('Pads worn'); expect(text(r)).toContain('₹1,500');
  await press(r, 'Something to change?'); await type(r, 'What should the team change?', 'Add alignment'); await send(r);
  expect(h.decided).toEqual([{ bookingId: 'b1', revision: 3, decision: 'return', note: 'Add alignment' }]);
  const again = await mount(); await press(again, 'Hyundai Creta'); await press(again, 'Send to the customer');
  expect(h.decided.at(-1)).toEqual({ bookingId: 'b1', revision: 3, decision: 'send' });
});

it('sends the exact lines the team wrote and their total, never a retyped price', async () => {
  h.byPhase = { inspection_completed: [quote] };
  const r = await mount();
  await press(r, 'Tata Nexon');
  expect(text(r)).toContain('Brake pads'); expect(r.root.findAll((n: any) => n.props['aria-label'] === 'Full price in rupees')).toHaveLength(0);
  await send(r); expect(command()).toBeUndefined(); // no time chosen yet
  await type(r, 'How long the work takes', '240'); await send(r);
  expect(command()).toEqual({ kind: 'offer', offer: { revision: 1, totalPaise: 150000, workingMinutes: 240, included: 'Brake pads, Fitting', excluded: '', termsVersion: 'studio-1', lines } });
});

it('prices a product we do not list only against a service of the same family', async () => {
  h.services = [{ id: 'film', active: true, category: 'ppf', name: 'Studio film', productKey: 'exact' }, { id: 'wash', active: true, category: 'wash', name: 'Wash' }];
  h.byPhase = { requested: [{ ...quote, phase: 'requested', draft: null, scope: { ...quote.scope, serviceId: null }, requestedReference: { key: 'k', brand: 'GSWF', name: 'Defender', group: 'ppf', requestedWork: 'Full body replacement' } }] };
  const r = await mount();
  await press(r, 'Tata Nexon');
  expect(text(r)).toContain('Full body replacement');
  const pick = r.root.findAllByType('select')[0];
  expect(pick.findAllByType('option').map((o: any) => o.props.value)).toEqual(['', 'film']);
  await type(r, 'Full price in rupees', '75,000'); await type(r, 'How long the work takes', '1440');
  await act(async () => { r.root.findAllByType('textarea')[0].props.onChange({ target: { value: 'Full body film' } }); });
  await send(r); expect(command()).toBeUndefined();
  await act(async () => { pick.props.onChange({ target: { value: 'film' } }); }); await send(r);
  expect(command()).toMatchObject({ binding: { serviceId: 'film', productKey: 'exact', coverage: 'Studio film' }, offer: { totalPaise: 7500000, workingMinutes: 1440, included: 'Full body film' } });
  expect(text(r)).toContain('Defender');
});

it('records a yes from a call, for a garage price and for an asked price', async () => {
  h.sent = [{ id: 'b2', customerId: 'c1', vehicleId: 'v', totalAmount: 250000, updatedAt: '2026-12-10T09:00:00Z', vehicleSnapshot: { make: 'Kia', model: 'Seltos' } }];
  h.byPhase = { offered: [{ ...quote, phase: 'offered', offer, draft: { ...draft, state: 'sent' } }] };
  const r = await mount();
  await press(r, 'With customers'); await press(r, 'Kia Seltos');
  await press(r, 'They said yes'); // one tap, nothing to type
  expect(h.answered).toEqual([{ bookingId: 'b2', expectedTotalPaise: 250000, expectedUpdatedAt: '2026-12-10T09:00:00Z', decision: 'approved', channel: 'phone', note: 'On the phone' }]);
  await press(r, 'Tata Nexon'); await press(r, 'They said yes');
  expect(command()).toEqual({ kind: 'office_answer', decision: 'accept', offerRevision: 1, channel: 'phone', note: 'On the phone' });
});

it('asks again at the same price after a no, and shows each step', async () => {
  h.byPhase = { declined: [{ ...quote, phase: 'declined', offer, draft: { ...draft, state: 'sent' }, history: [...quote.history, { at: 2, by: 'customer', event: 'answer' }] }] };
  const r = await mount();
  await press(r, 'Said no'); await press(r, 'Tata Nexon'); 
  expect(text(r)).toContain('Customer answered');
  await press(r, 'They changed their mind?');
  expect(command()).toEqual({ kind: 'reopen' });
});

it('shows past prices for the car and the customer, and never pretends an empty list is one', async () => {
  h.byPhase = { requested: [{ ...quote, phase: 'requested', draft: null }] };
  h.history = [{ id: 'q', phase: 'offered', scope: { coverage: 'x' } }, { id: 'q3', phase: 'visit_booked', scope: { coverage: 'Ceramic' }, offer: { totalPaise: 500000 } }];
  const r = await mount(); await press(r, 'Tata Nexon'); await press(r, 'This car');
  expect(h.calls.at(-1)).toEqual({ vehicleId: 'car1' }); expect(text(r)).toContain('Ceramic'); expect(text(r)).toContain('Service booked');
  h.history = []; await press(r, 'This customer');
  expect(h.calls.at(-1)).toEqual({ customerId: 'c1' }); expect(text(r)).toContain('No other price for this customer');
});

it('loads earlier quotes from where the list stopped', async () => {
  h.byPhase = { offered: [{ ...quote, phase: 'offered', offer }] }; h.cursor = { id: 'q', createdAt: 'day' };
  const r = await mount(); await press(r, 'With customers'); await press(r, 'Show earlier');
  expect(h.calls.at(-1)).toMatchObject({ phase: 'offered', cursor: { id: 'q' } }); expect(text(r)).toContain('Tata Nexon');
});

it('says no to a price request in two taps, with nothing to type', async () => {
  h.byPhase = { requested: [{ ...quote, phase: 'requested', draft: null }] };
  const r = await mount(); await press(r, 'Tata Nexon'); await press(r, 'Say no');
  expect(command()).toBeUndefined();
  await press(r, 'Yes, say no'); expect(command()).toEqual({ kind: 'close' });
  expect(text(r)).toContain('No prices to send');
});

it('a car here for a free check is listed, and can be told no', async () => {
  h.byPhase = { inspection_arrived: [{ ...quote, phase: 'inspection_arrived', draft: null }] };
  const r = await mount(); await press(r, 'Check-ups'); expect(text(r)).toContain('Here');
  await press(r, 'Tata Nexon'); await press(r, 'Say no'); await press(r, 'Yes, say no');
  expect(command()).toEqual({ kind: 'close' }); expect(text(r)).toContain('No free check-ups');
});

it('a booking that waits for a price is in To price, and opens where it is priced', async () => {
  h.asked = [{ id: 'b9', customerId: 'c1', vehicleId: 'v', scheduledAt: '2026-12-26T05:00:00Z', vehicleSnapshot: { make: 'Maruti', model: 'Brezza' } }];
  const r = await mount(); await press(r, 'Maruti'); expect(h.calls.at(-1)).toEqual({ to: '/bookings/b9' });
});

it('a price that ended says so and can be kept open; one asked for again can go out at the same price', async () => {
  h.byPhase = { requested: [{ ...quote, phase: 'requested', draft: null, offer: { ...offer, goodTill: 1000 } }], offered: [{ ...quote, id: 'q2', phase: 'offered', draft: null, offer: { ...offer, goodTill: 1000 } }] };
  const r = await mount();
  await press(r, 'Tata Nexon'); await press(r, 'Send it again');
  expect(command()).toEqual({ kind: 'extend' });
  const s = await mount(); await press(s, 'With customers');
  expect(text(s)).toContain('Ended'); await press(s, 'Tata Nexon'); await press(s, 'Keep this price?');
  expect(command()).toEqual({ kind: 'extend' });
});

it('before a price goes out, a vendor can be asked on WhatsApp, and our own cost is shown', async () => {
  h.byPhase = { inspection_completed: [quote] };
  const r = await mount(); await press(r, 'Tata Nexon'); expect(text(r)).not.toContain('Usual vendor');
  await press(r, 'Not sure of the cost?');
  expect(text(r)).toContain('It costs us'); expect(text(r)).toContain('600'); expect(text(r)).not.toContain('No number');
  const asked = r.root.findAll((n: any) => n.type === 'a' && String(n.props.href).startsWith('https://wa.me/91')).map((n: any) => decodeURIComponent(n.props.href));
  expect(asked[0]).toContain('9100000002'); expect(asked[0]).toContain('Brake pads, for a '); expect(asked[0]).not.toContain('Sample');
});
