import React from 'react';
import { create, act } from 'react-test-renderer';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ href, children }: any) => <a href={href}>{children}</a> }));
vi.mock('./SidePanel', () => ({ SidePanel: ({ title, sub, foot, open, children }: any) => (open ? <section><h2>{title}</h2><p>{sub}</p>{children}{foot}</section> : null) }));
vi.mock('../lib/firebase', () => ({ db: {}, functions: {} }));
vi.mock('../components/RetainedTransportActions', () => ({ RetainedTransportActions: () => <p>JOURNEY</p> }));
import { ReviewsView } from './ReviewsView';
import { StaffRequestsView } from './StaffRequestsView';
import { PickupPanel, pickupYes, type PickupAnswer } from './pickup-panel';

const flat = (n: any): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(flat).join('|') : n?.children ? flat(n.children) : '');
const text = (r: any) => flat(r.toJSON());
const button = (r: any, label: string) => r.root.findAll((n: any) => n.type === 'button' && flat(n).includes(label))[0];
const press = (r: any, label: string) => act(async () => { button(r, label).props.onClick(); });
const mount = async (el: any) => { let r: any; await act(async () => { r = create(el); }); return r; };
const go = vi.fn(async () => undefined);
beforeEach(() => go.mockClear());

it('puts a low rating with no reply first, and sends the reply', async () => {
  const rows: any = [{ id: 'a', customerId: 'c', rating: 5, comment: 'Lovely', createdAt: '2026-12-20T09:00:00Z', jobId: null, bookingId: null }, { id: 'b', customerId: 'c', rating: 2, comment: 'Late', createdAt: '2026-12-10T09:00:00Z', bookingId: 'b1', jobId: null }];
  const r = await mount(<ReviewsView rows={rows} error="" people={{ c: { name: 'Asha Shah', phone: '900' } }} reply={go} />);
  expect(text(r).indexOf('Late')).toBeLessThan(text(r).indexOf('Lovely'));
  await press(r, 'Late');
  expect(button(r, 'Send reply').props.disabled).toBe(true);
  await act(async () => { r.root.findByType('textarea').props.onChange({ target: { value: ' Sorry, call us. ' } }); });
  await press(r, 'Send reply');
  expect(go).toHaveBeenCalledWith('b', 'Sorry, call us.');
});

it('answers a staff question with a note; a problem is only marked as seen', async () => {
  const ask: any = { id: 'q', targetType: 'job', targetId: 'j1', reason: 'Give 10 percent off?', amountPaise: 50000, status: 'pending' };
  const r = await mount(<StaffRequestsView rows={[ask, { ...ask, id: 'old', status: 'approved', reason: 'Old one' }]} error="" decide={go} />);
  expect(text(r)).not.toContain('Old one');
  await press(r, 'Give 10 percent off?');
  expect(text(r)).toContain('does not charge or refund'); expect(text(r)).toContain('does not refund, discount or change any price.');
  await act(async () => { r.root.findByType('input').props.onChange({ target: { value: 'Ask me first' } }); });
  await press(r, 'Not this time');
  expect(go).toHaveBeenCalledWith(ask, false, 'Ask me first');
});

it('pay later names the car, the customer and the money, on the row and on the button', async () => {
  const ask: any = { id: 'q', targetType: 'job', targetId: 'j1', reason: 'Pay later: On Friday', amountPaise: null, status: 'pending' };
  const r = await mount(<StaffRequestsView rows={[ask]} cars={{ j1: { car: 'Hyundai Creta', who: 'Asha Shah', duePaise: 80000 } }} error="" decide={go} />);
  expect(text(r)).toContain('Hyundai Creta, Asha Shah. On Friday');
  await press(r, 'Can they pay later?');
  expect(text(r)).toContain('₹800 to pay');
  await press(r, 'Yes, ₹800 later');
  expect(go).toHaveBeenCalledWith(ask, true, '');
});

const req: any = { id: 'p', bookingId: 'b', kind: 'both', address: 'Local', status: 'REQUESTED', staffNote: '', createdAt: 'x', feePaise: null, preferredTime: '10 am' };
const form = { pickup: '2026-12-25T10:00', drop: '2026-12-25T18:00', fee: '150', note: 'ok' };
it('says yes to a pickup only with the times agreed, and a fee when it is not known', () => {
  expect(pickupYes(req, { ...form, pickup: '' })).toHaveProperty('error');
  expect(pickupYes(req, { ...form, drop: '' })).toHaveProperty('error');
  expect(pickupYes(req, { ...form, fee: '1500' })).toHaveProperty('error');
  expect(pickupYes(req, form)).toEqual({ status: 'CONFIRMED', note: 'ok', agreed: { agreedPickupAt: form.pickup, agreedDropAt: form.drop }, feePaise: 15000 });
  expect((pickupYes({ ...req, feePaise: 0, kind: 'drop' }, form) as PickupAnswer)).toEqual({ status: 'CONFIRMED', note: 'ok', agreed: { agreedDropAt: form.drop } });
});

it('blocks yes when the booking no longer allows it, but the office can still say no', async () => {
  const r = await mount(<PickupPanel row={req} state={{ actionable: false, note: 'The booking was cancelled.', retained: null }} car="Tata Nexon" open onClose={() => {}} scope="s" save={go} />);
  expect(text(r)).toContain('The booking was cancelled.');
  expect(button(r, 'Yes, we will come').props.disabled).toBe(true);
  await press(r, 'We cannot do this one');
  expect(go).toHaveBeenCalledWith(req, { status: 'DECLINED', note: '', agreed: {} });
});

it('warns when a pickup fee missed the bill, and never says it did for a kept journey', async () => {
  const done = { ...req, status: 'CONFIRMED', feePaise: 3000, feeBilled: false };
  const r = await mount(<PickupPanel row={done} state={{ actionable: true, note: null, retained: null }} car="Car" open onClose={() => {}} scope="s" save={go} />);
  expect(text(r)).toContain('This fee is not on the bill'); expect(button(r, 'The car is moved')).toBeTruthy();
  const off = await mount(<PickupPanel row={done} state={{ actionable: false, note: 'Booking cancelled.', retained: null }} car="Car" open onClose={() => {}} scope="s" save={go} />);
  expect(text(off)).not.toContain('not on the bill');
  const kept: any = { physicalState: 'open', placement: 'active', neededLegs: [], unusedLegs: ['drop'], requiresExplicitUnusedClosure: true };
  const k = await mount(<PickupPanel row={done} state={{ actionable: false, note: null, retained: kept }} car="Car" open onClose={() => {}} scope="s" save={go} />);
  expect(text(k)).toContain('Original quote'); expect(text(k)).toContain('JOURNEY'); expect(text(k)).not.toContain('not on the bill'); expect(button(k, 'The car is moved')).toBeFalsy(); expect(button(k, 'We cannot do this one')).toBeFalsy();
});
