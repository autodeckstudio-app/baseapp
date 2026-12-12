import React from 'react';
import { create, act } from 'react-test-renderer';
import { it, expect, vi } from 'vitest';
import { QuoteHistory } from '../../../components/QuoteDesk';

const quote: any = { id: 'q1', customerId: 'c1', scope: { serviceId: 'svc', productKey: null, vehicleId: 'car1', coverage: 'Full body' } };
const rows: any = [
  { id: 'q1', phase: 'offered', scope: { coverage: 'Full body' }, offer: { totalPaise: 150000 } },
  { id: 'q3', phase: 'visit_booked', scope: { coverage: 'Ceramic' }, offer: { totalPaise: 500000 } },
];
const flatten = (node: any): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(flatten).join('') : node && node.children ? flatten(node.children) : '');
const textOf = (r: any) => flatten(r.toJSON());

it('the office can read every quote on the car without leaving the desk', async () => {
  const load = vi.fn(async () => rows);
  let r: any;
  await act(async () => { r = create(<QuoteHistory quote={quote} busy={false} load={load} />); });
  await act(async () => { r.root.findAll((n: any) => n.type === 'button' && n.children?.includes('History for this car'))[0].props.onClick(); });
  expect(load).toHaveBeenCalledWith({ vehicleId: 'car1' });
  const text = textOf(r);
  expect(text).toContain('Every quote on this car');
  expect(text).toContain('Ceramic');
  expect(text).toContain('Service booked');
  await act(async () => r.unmount());
});

it('refuses to pretend an empty history is a loaded one', async () => {
  const load = vi.fn(async () => []);
  let r: any;
  await act(async () => { r = create(<QuoteHistory quote={quote} busy={false} load={load} />); });
  await act(async () => { r.root.findAll((n: any) => n.type === 'button' && n.children?.includes('History for this customer'))[0].props.onClick(); });
  expect(textOf(r)).toContain('No other quote for this customer yet.');
  await act(async () => r.unmount());
});
