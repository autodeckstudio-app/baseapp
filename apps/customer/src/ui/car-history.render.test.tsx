import React from 'react';
import { create, act } from 'react-test-renderer';
import { it, expect, vi } from 'vitest';

vi.mock('./HalfNow',()=>({HalfNow:()=>null}));vi.mock('./QuoteSchedule', () => ({ QuoteSchedule: () => null }));
vi.mock('../lib/service-quote', () => ({ getQuoteInspectionTerms: vi.fn(), updateServiceQuote: vi.fn(), quoteOperationId: () => 'operation', SERVICE_QUOTE_JOURNEY_READY: true }));

import { CustomerQuotePanel } from './CustomerQuotePanel';

const quote: any = { id: 'q', customerId: 'c', scope: { serviceId: 'svc', productKey: null, vehicleId: 'car1', coverage: 'Brake work' }, phase: 'inspection_confirmed', offer: null, history: [] };
const older: any = { id: 'old', scope: { serviceId: 'svc2', productKey: null, vehicleId: 'car1', coverage: 'Front PPF' }, phase: 'declined', offer: { totalPaise: 250000, revision: 1 }, history: [] };
const otherCar: any = { id: 'other', scope: { serviceId: 'svc3', productKey: null, vehicleId: 'car2', coverage: 'Ceramic' }, phase: 'offered', offer: { totalPaise: 500000, revision: 1 }, history: [] };

const flatten = (node: any): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(flatten).join('') : node && node.children ? flatten(node.children) : '');
const textOf = (r: any) => flatten(r.toJSON());

it("shows the car's earlier quotes and never another car's", async () => {
  let r: any;
  await act(async () => { r = create(<CustomerQuotePanel quote={quote} onChange={() => {}} carQuotes={[quote, older, otherCar]} />); });
  const text = textOf(r);
  expect(text).toContain('Earlier quotes on this car');
  expect(text).toContain('Front PPF');
  expect(text).toContain('₹2,500');
  expect(text).not.toContain('Ceramic');
  await act(async () => r.unmount());
});

it('says nothing about earlier quotes when this is the only one', async () => {
  let r: any;
  await act(async () => { r = create(<CustomerQuotePanel quote={quote} onChange={() => {}} carQuotes={[quote]} />); });
  expect(textOf(r)).not.toContain('Earlier quotes on this car');
  await act(async () => r.unmount());
});
