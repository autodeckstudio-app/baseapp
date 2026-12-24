import React from 'react';
import { create, act } from 'react-test-renderer';
import { it, expect, vi } from 'vitest';
import { QuoteHistory } from './QuoteHistory';

const quote: any = { id: 'q1', customerId: 'c1', scope: { serviceId: 'svc', productKey: null, vehicleId: 'car1', coverage: 'Full body' } };
const rows: any = [
  { id: 'q1', phase: 'inspection_confirmed', scope: { coverage: 'Full body' }, offer: null },
  { id: 'q2', phase: 'declined', scope: { coverage: 'Front PPF' }, offer: { totalPaise: 250000 } },
];
const flatten = (node: any): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(flatten).join('') : node && node.children ? flatten(node.children) : '');
const textOf = (r: any) => flatten(r.toJSON());

it('shows every quote on the car and marks the one on screen', async () => {
  const load = vi.fn(async () => rows);
  let r: any;
  await act(async () => { r = create(<QuoteHistory quote={quote} busy={false} load={load} />); });
  await act(async () => { r.root.findAll((n: any) => n.props?.accessibilityLabel === 'Earlier prices for this car' && typeof n.props?.onPress === 'function')[0].props.onPress(); });
  expect(load).toHaveBeenCalledWith({ vehicleId: 'car1' });
  const text = textOf(r);
  expect(text).toContain('Full body');
  expect(text).toContain('Front PPF');
  expect(text).toContain('this one');
  expect(text).toContain('₹2,500');
  await act(async () => r.unmount());
});

it('asks for the customer list separately and says when there is nothing else', async () => {
  const load = vi.fn(async () => []);
  let r: any;
  await act(async () => { r = create(<QuoteHistory quote={quote} busy={false} load={load} />); });
  await act(async () => { r.root.findAll((n: any) => n.props?.accessibilityLabel === 'Earlier prices for this customer' && typeof n.props?.onPress === 'function')[0].props.onPress(); });
  expect(load).toHaveBeenCalledWith({ customerId: 'c1' });
  expect(textOf(r)).toContain('None for this customer yet');
  await act(async () => r.unmount());
});
