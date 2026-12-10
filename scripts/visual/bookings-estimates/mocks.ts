const q = new URLSearchParams(location.search);
const CASE = q.get('case') ?? 'live';

const car = {
  id: 'car1', make: 'Kia', model: 'Seltos', year: 2021, registrationNumber: 'GJ 27 XX 0001',
  tenantId: 'sample', ownerId: 'sample-owner', category: 'suv', photoUrl: null,
  createdAt: '2026-09-30T20:38:04.645Z', updatedAt: '2026-11-08T21:22:29.501Z', deletedAt: null,
};
export const CARS = [car];

export const useAuth = () => ({
  status: 'ready', customerDocId: 'sample-owner', customerDocResolution: 'resolved',
  user: { uid: 'sample-auth', displayName: 'Sample User', email: 'sample@example.invalid', photoURL: null },
  claims: { tenantId: 'sample', role: 'customer' },
});

const now = Date.now();
const lines = [
  { id: 'line_0', serviceId: 'svc_scan', name: 'Fault-code Scan', workingMinutes: 30, priceKind: 'fixed', totalAmount: 80000 },
  { id: 'line_1', serviceId: 'svc_oil', name: 'Oil & Filter Service', workingMinutes: 60, priceKind: 'fixed', totalAmount: 350000 },
  { id: 'line_2', serviceId: 'svc_wash', name: 'Regular Wash', workingMinutes: 45, priceKind: 'fixed', totalAmount: 60000 },
];
const base = { id: 'intake_sample', revision: 1, customerId: 'sample-owner', vehicleId: 'car1', studioId: 'studio-ahmedabad', visitId: null, lines };
const ESTIMATES = {
  live: [{ ...base, status: 'offered', expiresAt: new Date(now + 6 * 864e5).toISOString(), totalAmount: 490000 }],
  expired: [{ ...base, status: 'offered', expiresAt: new Date(now - 2 * 3600e3).toISOString(), totalAmount: 490000 }],
  pricing: [{ ...base, status: 'draft', expiresAt: null, totalAmount: null, lines: lines.map((l, i) => (i ? { ...l, totalAmount: null, priceKind: 'quote' } : l)) }],
  empty: [],
}[CASE] ?? [];

export const readVisitIntakePage = async () => ({ intakes: ESTIMATES, nextCursor: null });
export const respondVisitIntake = async () => { throw new Error('LOCAL PREVIEW ONLY'); };

export const listenToMyVehicles = (_u, _t, cb) => { cb(CARS); return () => {}; };
export const listenToMyArchivedVehicles = () => () => {};
export const listenToMyJobs = (_t, _o, cb) => { cb([]); return () => {}; };
export const listenToMyInvoices = (_t, _o, cb) => { cb([]); return () => {}; };
export const listenToApprovalsForJob = (_j, _t, _o, cb) => { cb([]); return () => {}; };
export const listenToMyMemberships = (_t, _o, cb) => { cb([]); return () => {}; };
export const getServiceCatalogue = async () => [];
export const getMyBookings = async () => [];
export const cancelBooking = async () => { throw new Error('LOCAL PREVIEW ONLY'); };
export const loadServiceNames = async () => ({});
export const missingNameIds = () => [];
export const useVehiclePreference = () => 'car1';
export const setActiveVehicle = async () => {};
export const useSegmentSwipe = () => ({ handlers: {}, style: {} });
export const useSharedVisit = () => null;
export const metrics = { innerGap: 12 };
export const sceneImagery = {};
export const bookingFromJob = (j) => j;
export const db = {}; export const functions = {}; export const auth = {}; export const storage = {};
export const resolveVehiclePhotoUrl = async (p) => (p && p.startsWith('data:image/') ? p : null);
export const requestNewEstimate = async (i) => ({ intakeId: i.id });
