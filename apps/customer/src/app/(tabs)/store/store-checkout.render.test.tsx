import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ push: vi.fn(), navigate: vi.fn(), replace: vi.fn(), catalogue: vi.fn(), place: vi.fn(), orders: vi.fn(), cancel: vi.fn(), params: {} as any }));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: h.push, navigate: h.navigate, replace: h.replace }), useLocalSearchParams: () => h.params, useFocusEffect: (f: any) => React.useEffect(f, []) }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(async () => null), setItem: vi.fn(async () => undefined) } }));
vi.mock('../../../lib/firebase', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('../../../lib/store-service', () => ({
  getStoreCatalogue: () => h.catalogue(), placeStoreOrder: (i: any) => h.place(i), listMyStoreOrders: () => h.orders(), cancelStoreOrder: (id: string) => h.cancel(id),
  storeErrorText: (e: any) => e.message,
}));
vi.mock('../../../ui/Dock', () => ({ DOCK_ROOM:152,STEP_ROOM:92, Dock: (p: any) => React.createElement('Dock', { price: p.price, sub: p.sub, ...p.main }) }));
vi.mock('../../../ui/kit', () => ({
  ...Object.fromEntries(['Button', 'Field', 'Kicker', 'Loading', 'Notice', 'PageHeader', 'Pane', 'Row', 'Screen', 'SectionTitle', 'T', 'LinkAction'].map((n) => [n, (p: any) => React.createElement(n, p, p.children, n === 'Screen' ? p.dock : null)])),
  rupees: (p: number) => `₹${(p / 100).toLocaleString('en-IN')}`,
}));
import Checkout from './bag';
import Order from './order/[id]';
import { updateBag } from '../../../lib/store-bag';

const scent = { id: 'scent', name: 'Studio scent No. 1', department: 'Scent', blurb: '', pricePaise: 89900, fittedAtStudio: false, facts: [], limitedCount: null, variants: [{ id: 'clip', label: 'Vent clip', soldOut: false }] };
const lights = { ...scent, id: 'lights', name: 'Ambient light kit', department: 'Mods', pricePaise: 650000, fittedAtStudio: true, variants: [{ id: 'warm', label: 'Warm white', soldOut: false }] };
const byType = (r: ReactTestRenderer, t: string) => r.root.findAll((n) => (n.type as any) === t);
const pill = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
const words = (x: any): string => (Array.isArray(x) ? x.map(words).join(' ') : x && typeof x === 'object' ? words(x.children) : String(x ?? ''));
const mainButton = (r: ReactTestRenderer) => byType(r, 'Dock')[0]!;
const order = (over: any = {}) => ({ id: 'so_1', number: 'AD-S-1001', lines: [{ productId: 'scent', variantId: 'clip', name: 'Studio scent No. 1', variantLabel: 'Vent clip', quantity: 2, unitPaise: 89900, linePaise: 179800, fittedAtStudio: false }], subtotalPaise: 179800, deliveryPaise: 0, totalPaise: 179800, fulfilment: 'collect', address: null, fittingDay: null, note: null, giftNote: null, channel: 'app', discountPaise: 0, exchangeOf: null, refundedPaise: 0, invoiceId: null, invoiceNumber: null, exchangeUntil: null, cancelsAt: null, status: 'placed', paid: false, collectionCode: '4827', history: [], createdAt: '2026-12-16T10:00:00Z', updatedAt: '2026-12-16T10:00:00Z', ...over });

beforeEach(() => {
  for (const f of [h.push, h.navigate, h.replace, h.place, h.cancel]) f.mockReset();
  h.catalogue.mockResolvedValue({ open: true, deliveryPaise: 9900, products: [scent, lights] });
  updateBag(() => [{ productId: 'scent', variantId: 'clip', quantity: 2 }, { productId: 'lights', variantId: 'warm', quantity: 1 }]);
});

describe('Store checkout', () => {
  it('cannot place an order from a populated bag if the server says the store is closed', async () => {
    h.catalogue.mockResolvedValue({ open: false, deliveryPaise: null, products: [] });
    let r!: ReactTestRenderer; await act(async () => { r = create(<Checkout />); });
    expect(byType(r, 'Notice').map((n) => n.props.title)).toContain('The store is closed right now');
    expect(mainButton(r)).toBeUndefined();
    expect(h.place).not.toHaveBeenCalled();
    await act(async () => r.unmount());
  });

  it('collects free by default, sends only ids and quantities, then empties the bag and opens the order', async () => {
    h.place.mockResolvedValue(order());
    let r!: ReactTestRenderer; await act(async () => { r = create(<Checkout />); });
    expect(mainButton(r).props).toMatchObject({ label: 'Place order', price: '₹8,298' });
    await act(async () => r.root.findAll((n) => typeof n.props.onPress === 'function' && /^[A-Z][a-z]{2}, /.test(String(n.props.accessibilityLabel)))[0]!.props.onPress());
    await act(async () => mainButton(r).props.onPress());
    const sent = h.place.mock.calls[0]![0];
    expect(sent.lines).toEqual([{ productId: 'scent', variantId: 'clip', quantity: 2 }, { productId: 'lights', variantId: 'warm', quantity: 1 }]);
    expect(sent.fulfilment).toBe('collect');
    expect(sent.fittingDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(JSON.stringify(sent)).not.toMatch(/Paise/);
    expect(h.replace).toHaveBeenCalledWith({ pathname: '/(tabs)/store/order/[id]', params: { id: 'so_1', placed: '1' } });
  });

  it('delivery adds the charge and needs an address; a server refusal keeps the bag and says why', async () => {
    h.place.mockRejectedValue(new Error('An item just sold out. Lower the number or remove it.'));
    let r!: ReactTestRenderer; await act(async () => { r = create(<Checkout />); });
    await act(async () => pill(r, 'Bring it to me').props.onPress());
    expect(mainButton(r).props.price).toBe('₹8,397');
    expect(mainButton(r).props.disabled).toBe(true);
    await act(async () => byType(r, 'Field').find((f) => String(f.props.label).startsWith('Delivery address'))!.props.onChangeText('12 Satellite Road, 380015'));
    await act(async () => mainButton(r).props.onPress());
    expect(h.place.mock.calls[0]![0]).toMatchObject({ fulfilment: 'deliver', address: '12 Satellite Road, 380015' });
    expect(byType(r, 'Notice').map((n) => n.props.body)).toContain('An item just sold out. Lower the number or remove it.');
    expect(h.replace).not.toHaveBeenCalled();
  });

  it('wraps a gift only with a note to write on it', async () => {
    h.place.mockResolvedValue(order());
    let r!: ReactTestRenderer; await act(async () => { r = create(<Checkout />); });
    await act(async () => r.root.findAll((n) => n.props.accessibilityLabel === 'Wrap it as a gift' && typeof n.props.onValueChange === 'function')[0]!.props.onValueChange(true));
    expect(mainButton(r).props.disabled).toBe(true);
    await act(async () => byType(r, 'Field').find((f) => f.props.label === 'Note to write on it')!.props.onChangeText(' Happy birthday '));
    await act(async () => mainButton(r).props.onPress());
    expect(h.place.mock.calls[0]![0]).toMatchObject({ giftNote: 'Happy birthday' });
  });
});

describe('Store order page', () => {
  it('shows the collection code and lets the customer cancel before packing, after asking once', async () => {
    h.params = { id: 'so_1' };
    h.orders.mockResolvedValue([order()]);
    h.cancel.mockResolvedValue(order({ status: 'cancelled' }));
    let r!: ReactTestRenderer; await act(async () => { r = create(<Order />); });
    expect(words(r.toJSON())).toContain('4827');
    await act(async () => pill(r, 'Cancel this order').props.onPress());
    expect(h.cancel).not.toHaveBeenCalled();
    await act(async () => byType(r, 'Button').find((b) => b.props.label === 'Hold to cancel order')!.props.onPress());
    expect(h.cancel).toHaveBeenCalledWith('so_1');
    expect(words(r.toJSON())).not.toContain('4827');
  });

  it('hides cancel once packed', async () => {
    h.params = { id: 'so_1' };
    h.orders.mockResolvedValue([order({ status: 'packed' })]);
    let r!: ReactTestRenderer; await act(async () => { r = create(<Order />); });
    expect(pill(r, 'Cancel this order')).toBeUndefined();
    expect(pill(r, 'Help with this order')).toBeTruthy();
  });

  it('after collecting: opens the bill, says how to exchange, and buys again what is still sold', async () => {
    updateBag(() => []);
    h.params = { id: 'so_1' };
    h.orders.mockResolvedValue([order({ status: 'completed', paid: true, invoiceId: 'inv_so_1', invoiceNumber: 'INV-2026-00009', exchangeUntil: new Date(Date.now() + 86_400_000).toISOString() })]);
    let r!: ReactTestRenderer; await act(async () => { r = create(<Order />); });
    expect(byType(r, 'T').map((t) => String(t.props.children)).join()).toMatch(/exchanged at the studio until/);
    await act(async () => pill(r, 'Bill, INV-2026-00009').props.onPress());
    expect(h.push).toHaveBeenCalledWith({ pathname: '/(tabs)/bookings/invoice', params: { invoiceId: 'inv_so_1' } });
    await act(async () => byType(r, 'Button').find((b) => b.props.label === 'Buy again')!.props.onPress());
    expect(h.navigate).toHaveBeenCalledWith('/(tabs)/store/bag');
  });
});
