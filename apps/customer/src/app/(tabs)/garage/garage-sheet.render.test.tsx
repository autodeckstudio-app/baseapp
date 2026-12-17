import React from 'react';
import { it, expect, vi } from 'vitest';
import { create, act } from 'react-test-renderer';
// My cars (phase 2 design): one card per car; tapping the photo opens the car
// page, the foot line books or follows, and Coming up lists paper dates.
const h = vi.hoisted(() => ({ push: vi.fn(), navigate: vi.fn(), setActive: vi.fn() }));
// react-native-web Modal portals into document.body, invisible to react-test-renderer;
// swap it for a passthrough so the pop-up content is assertable. Production keeps the real Modal.
vi.mock('react-native', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('react-native');
  return { ...actual, Modal: ({ children, visible }: { children?: unknown; visible?: boolean }) => (visible === false ? null : children) };
});
vi.mock('expo-router', () => ({ useLocalSearchParams: () => ({}), useRouter: () => ({ push: h.push, navigate: h.navigate, replace: vi.fn(), back: vi.fn(), canGoBack: () => false }), useSegments: () => [], useNavigation: () => ({ getState: () => ({ routes: [] }), dispatch: vi.fn() }), useFocusEffect: () => {} }));
vi.mock('../../../hooks/useAuth', () => ({ useAuth: () => ({ status: 'ready', customerDocId: 'cust-1', customerDocResolution: 'resolved', user: { uid: 'auth-1' }, claims: { tenantId: 't', role: 'customer' } }) }));
vi.mock('../../../hooks/useCustomerHome', () => ({ setActiveVehicle: (...a: unknown[]) => h.setActive(...a) }));
const CARS = [
  { id: 'a', tenantId: 't', ownerId: 'cust-1', make: 'BMW', model: 'M340i', registrationNumber: 'MH 40 AB 1234', category: 'sedan', year: 2023, color: 'Black', odometer: 18450, photoUrl: null, deletedAt: null, createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-11-06T00:00:00.000Z' },
  { id: 'b', tenantId: 't', ownerId: 'cust-1', make: 'Mahindra', model: 'Thar', registrationNumber: 'MH 31 XY 5678', category: 'suv', year: 2021, color: 'Red', odometer: 40210, photoUrl: null, deletedAt: null, createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-11-04T00:00:00.000Z' },
];
vi.mock('../../../lib/vehicle-service', () => ({
  listenToMyVehicles: (_o: unknown, _t: unknown, fn: (v: unknown) => void) => { fn(CARS); return () => {}; },
  listenToMyArchivedVehicles: () => () => {},
  deleteVehiclePermanently: vi.fn(),
  restoreVehicle: vi.fn(),
}));
vi.mock('../../../lib/job-service', () => ({
  listenToMyJobs: (_t: unknown, _o: unknown, fn: (v: unknown) => void) => { fn([{ id: 'j1', vehicleId: 'a', serviceId: 's1', status: 'DELIVERED', createdAt: '2026-09-28T00:00:00.000Z', sealedAt: '2026-09-29T00:00:00.000Z' }]); return () => {}; },
}));
vi.mock('../../../lib/home-service', () => ({ listenToMyMemberships: (_t: unknown, _o: unknown, fn: (v: unknown) => void) => { fn([]); return () => {}; } }));
vi.mock('../../../lib/catalogue-service', () => ({ getServiceCatalogue: async () => [{ id: 's1', name: 'Detail SPA', category: 'washing' }] }));
vi.mock('../../../lib/paper-service', () => ({
  listenToVehiclePapers: (_v: unknown, _t: unknown, _c: unknown, fn: (v: unknown) => void) => {
    fn([{ id: 'dc1', vehicleId: 'a', customerId: 'cust-1', kind: 'INSURANCE', status: 'VERIFIED', reference: 'POL-SAMPLE-1', title: null, expiresOn: new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10), createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }]);
    return () => {};
  },
  daysUntil: (iso: string) => Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000),
}));
vi.mock('../../../lib/dev-garage-loader', () => ({ devGarage: null, devGarageDetail: null }));
vi.mock('../../../ui/CarThumb', () => ({ CarThumb: () => null }));
import Page from './index';

const text = (r: ReturnType<typeof create>) => JSON.stringify(r.toJSON());
const byLabel = (r: ReturnType<typeof create>, label: string) =>
  r.root.findAll((n) => n.props && n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];

it('shows one card per car with its numbers and next step, and a tap opens the car page', async () => {
  let r!: ReturnType<typeof create>;
  await act(async () => { r = create(<Page />); });
  await act(async () => {});
  expect(byLabel(r, 'Open BMW M340i')).toBeTruthy();
  expect(byLabel(r, 'Open Mahindra Thar')).toBeTruthy();
  expect(text(r)).toContain('Black · Sedan · 2023');
  expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Visit: 1').length).toBeGreaterThan(0);
  await act(async () => { byLabel(r, 'Open BMW M340i')!.props.onPress(); });
  expect(h.setActive).toHaveBeenCalledWith('a', expect.any(String), expect.any(String));
  expect(h.push).toHaveBeenCalledWith({ pathname: '/(tabs)/garage/[id]', params: { id: 'a' } });
  await act(async () => r.unmount());
});

it('the foot line books a due car, and Coming up opens that car on its papers', async () => {
  let r!: ReturnType<typeof create>;
  await act(async () => { r = create(<Page />); });
  await act(async () => {});
  const foot = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.endsWith('. Book') && typeof n.props.onPress === 'function')[0]!;
  await act(async () => { foot.props.onPress(); });
  expect(h.navigate).toHaveBeenCalledWith('/(tabs)/catalogue');
  expect(text(r)).toContain('Coming up');
  expect(text(r)).toContain('Insurance renews');
  const row = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Insurance renews') && typeof n.props.onPress === 'function')[0]!;
  await act(async () => { row.props.onPress(); });
  expect(h.push).toHaveBeenLastCalledWith({ pathname: '/(tabs)/garage/[id]', params: { id: 'a', tab: 'documents' } });
  await act(async () => r.unmount());
});
