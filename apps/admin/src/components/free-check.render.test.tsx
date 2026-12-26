import React from 'react';
import { create, act } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => [] as unknown[]);
vi.mock('next/link', () => ({ default: ({ href, children }: any) => <a href={href}>{children}</a> }));
vi.mock('../lib/bookings-service', () => ({ giveFreeCheck: async (i: unknown) => { calls.push(i); return { bookingId: 'b9' }; } }));
import { FreeCheck } from './FreeCheck';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const words = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(words).join('|'));
const job = { id: 'j1', status: 'DELIVERED', serviceId: 'film', lines: [{ serviceId: 'film', name: 'Premium Film' }, { serviceId: 'coat', name: 'Gold Coating' }] } as any;
const mount = async (j: any) => { let r: any; await act(async () => { r = create(<FreeCheck job={j} serviceName="Film" />); }); return r; };
const press = (r: any, label: string) => act(async () => { r.root.findAll((n: any) => n.type === 'button' && words(n) === label)[0].props.onClick(); });

it('a finished visit gets one free check, for the work and time chosen, then a link to it', async () => {
  const r = await mount(job);
  await press(r, 'Give a free check'); await press(r, 'Gold Coating'); await press(r, '2 hours'); await press(r, 'Give the free check');
  expect(calls).toEqual([{ jobId: 'j1', serviceId: 'coat', minutes: 120 }]);
  expect(r.root.findAllByType('a').map((a: any) => a.props.href)).toEqual(['/bookings/b9']);
});

it('is not offered while the car is here, and a check itself links back to the first visit', async () => {
  expect((await mount({ ...job, status: 'IN_PROGRESS' })).toJSON()).toBeNull();
  expect((await mount({ ...job, checkOf: 'j0' })).root.findByType('a').props.href).toBe('/jobs/j0');
});
