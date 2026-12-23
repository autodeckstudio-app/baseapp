import { Pressable } from 'react-native';
import React from 'react';
import { create, act } from 'react-test-renderer';
import { it, expect, vi } from 'vitest';
import { LiveStageCard } from './LiveStageCard';
import { WaitingStudioQuotes } from './WaitingStudioQuotes';
import { jobStage, liveCardAction } from './job-stage';
import { waitingStudioQuotes } from '../lib/waiting-studio-quotes';
import { Button } from './kit';

const flatten = (node: any): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(flatten).join('') : node && node.children ? flatten(node.children) : '');
const textOf = (r: any) => flatten(r.toJSON());
const card = async (quoteStatus: string | undefined, onAction = vi.fn()) => {
  let r: any;
  await act(async () => { r = create(<LiveStageCard stage={jobStage('VEHICLE_RECEIVED', false, quoteStatus)!} readyText={null} actionLabel={liveCardAction(quoteStatus)} onAction={onAction} />); });
  return r;
};

const liveActions = (r: any) => r.root.findAllByType(Pressable);

it('Bookings card, quote sent: says a quote waits for approval and its action opens the quote', async () => {
  const onAction = vi.fn();
  const r = await card('quoted', onAction);
  const text = textOf(r);
  expect(text).toContain('A quote is waiting for your approval');
  expect(text).not.toContain('will start shortly');
  await act(async () => liveActions(r).find((b: any) => b.props.accessibilityLabel === 'View quote').props.onPress());
  expect(onAction).toHaveBeenCalled();
  await act(async () => r.unmount());
});

it('Bookings card, quote requested: says the studio is preparing the quote', async () => {
  const r = await card('requested');
  expect(textOf(r)).toContain('The studio is preparing your quote');
  expect(liveActions(r).map((b: any) => b.props.accessibilityLabel)).toEqual(['Track']);
  await act(async () => r.unmount());
});

it('Bookings card, no quote: the normal checked-in line stays', async () => {
  const r = await card(undefined);
  expect(textOf(r)).toContain('The team has your car and will start shortly.');
  await act(async () => r.unmount());
});

const booking = (over: object): any => ({ id: 'b1', serviceId: 'garage', status: 'CONFIRMED', priceOnRequest: true, quoteStatus: 'quoted', totalAmount: 300000, vehicleSnapshot: { make: 'Tata', model: 'Nexon', registrationNumber: 'ZZ01QA0002' }, ...over });

it('Your quotes lists a studio quote waiting for approval and opens its booking', async () => {
  const rows = waitingStudioQuotes([booking({}), booking({ id: 'b2', quoteStatus: 'approved' }), booking({ id: 'b3', priceOnRequest: false }), booking({ id: 'b4', status: 'CANCELLED' })]);
  expect(rows.map((b) => b.id)).toEqual(['b1']);
  const onOpen = vi.fn();
  let r: any;
  await act(async () => { r = create(<WaitingStudioQuotes bookings={rows} serviceName={() => 'Repairs and other work'} onOpen={onOpen} />); });
  const text = textOf(r);
  expect(text).toContain('Studio quotes waiting for you');
  expect(text).toContain('Repairs and other work');
  expect(text).toContain('Tata Nexon');
  expect(text).toContain('₹3,000');
  await act(async () => r.root.findAllByType(Button).find((b: any) => b.props.label === 'Review quote').props.onPress());
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1' }));
  await act(async () => r.unmount());
});

it('Your quotes draws nothing extra when no studio quote waits', async () => {
  let r: any;
  await act(async () => { r = create(<WaitingStudioQuotes bookings={[]} serviceName={() => undefined} onOpen={() => {}} />); });
  expect(r.toJSON()).toBeNull();
  await act(async () => r.unmount());
});
