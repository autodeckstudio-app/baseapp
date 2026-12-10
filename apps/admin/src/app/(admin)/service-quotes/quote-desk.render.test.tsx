import React from 'react';
import { create, act } from 'react-test-renderer';
import { it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ claims: { tenantId: 't', studioId: 's', role: 'admin' }, calls: [] as any[], rows: [] as any[] }));
vi.mock('../../../lib/service-quote-release', () => ({ SERVICE_QUOTES_READY: true }));
vi.mock('../../../lib/catalogue-service', () => ({ getServiceCatalogue: async () => [] }));
vi.mock('../../../lib/firebase', () => ({ functions: {} }));
vi.mock('../../../lib/auth-context', () => ({ useAdminAuth: () => ({ claims: h.claims }) }));
vi.mock('../../../lib/studio-service', () => ({ getStudioConfig: async () => ({ id: 's', tenantId: 't', name: 'SAMPLE STUDIO' }) }));
vi.mock('firebase/functions', () => ({
  httpsCallable: (_: any, name: string) => async (input: any) => {
    h.calls.push({ name, input });
    return { data: name === 'getServiceQuotes' ? { quotes: h.rows, nextCursor: null, limited: false } : { ...h.rows[0], version: 2 } };
  },
}));

import Page from './page';

const flatten = (node: any): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(flatten).join('') : node && node.children ? flatten(node.children) : '');
const textOf = (r: any) => flatten(r.toJSON());
const lines = [{ kind: 'part', label: 'Brake pads', amountPaise: 90000 }, { kind: 'labour', label: 'Fitting', amountPaise: 60000 }];
const draft = { revision: 1, state: 'with_office', lines, findings: 'Pads worn to 2 mm', returnNote: null, submittedAt: 1 };
const base = {
  id: 'q', studioId: 's', version: 1, phase: 'inspection_completed', scope: { coverage: 'Brake work', productKey: null, serviceId: 'svc' },
  offer: null, findings: 'Pads worn to 2 mm', draft, history: [{ at: Date.parse('2026-12-10T09:00:00Z'), by: 'staff', event: 'draft' }],
  customer: { name: 'SAMPLE CUSTOMER' }, vehicle: { make: 'Synthetic', model: 'Car', registrationNumber: 'SAMPLE-ONLY' }, service: { name: 'SAMPLE BRAKE SERVICE' },
};
const mount = async () => {
  let r: any;
  await act(async () => { r = create(<Page />); });
  await act(async () => r.root.findAllByType('select')[0].props.onChange({ target: { value: 's' } }));
  return r;
};
const input = (r: any, placeholder: string) => r.root.findAllByType('input').find((n: any) => n.props.placeholder === placeholder);
const press = async (r: any, label: string) => act(async () => r.root.findAllByType('button').find((b: any) => b.props.children === label).props.onClick());
const last = () => h.calls.filter((c) => c.name === 'updateServiceQuote').at(-1).input;

beforeEach(() => { h.calls = []; h.rows = []; });

it('the office sends the exact staff quote and its total, never a retyped price', async () => {
  h.rows = [{ ...base }];
  const r = await mount();
  expect(textOf(r)).toContain('Staff quote · version 1');
  expect(textOf(r)).toContain('Brake pads');
  expect(textOf(r)).toContain('Total before GST');
  await act(async () => input(r, 'For example 240').props.onChange({ target: { value: '240' } }));
  await act(async () => input(r, 'As agreed for garage quotes').props.onChange({ target: { value: 'v1' } }));
  await act(async () => r.root.findAllByType('textarea')[0].props.onChange({ target: { value: 'Pads and fitting' } }));
  await press(r, 'Send this price to the customer');
  expect(last().command).toEqual({ kind: 'offer', offer: { revision: 1, totalPaise: 150000, workingMinutes: 240, included: 'Pads and fitting', excluded: '', termsVersion: 'v1', lines } });
  await act(async () => r.unmount());
});

it('the office sends the quote back with the note staff read', async () => {
  h.rows = [{ ...base }];
  const r = await mount();
  await act(async () => input(r, 'What should staff change?').props.onChange({ target: { value: 'Add the alignment charge' } }));
  await press(r, 'Send back to staff');
  expect(last().command).toEqual({ kind: 'return_draft', draftRevision: 1, note: 'Add the alignment charge' });
  await act(async () => r.unmount());
});

it('the office records a yes from a phone call against the price the customer was shown', async () => {
  const offer = { revision: 1, totalPaise: 150000, workingMinutes: 240, included: 'Pads', excluded: '', termsVersion: 'v1', lines };
  h.rows = [{ ...base, phase: 'offered', offer, draft: { ...draft, state: 'sent' } }];
  const r = await mount();
  expect(textOf(r)).toContain('Customer not on the app?');
  await act(async () => input(r, 'Who said it and when').props.onChange({ target: { value: 'Rakesh said yes on a call at 4 pm' } }));
  await press(r, 'Customer said yes');
  expect(last().command).toEqual({ kind: 'office_answer', decision: 'accept', offerRevision: 1, channel: 'phone', note: 'Rakesh said yes on a call at 4 pm' });
  await act(async () => r.unmount());
});

it('a declined quote can be reopened for the customer and shows the whole history', async () => {
  const offer = { revision: 1, totalPaise: 150000, workingMinutes: 240, included: 'Pads', excluded: '', termsVersion: 'v1', lines };
  h.rows = [{ ...base, phase: 'declined', offer, draft: { ...draft, state: 'sent' }, history: [...base.history, { at: Date.parse('2026-12-10T10:00:00Z'), by: 'admin', event: 'offer' }, { at: Date.parse('2026-12-10T11:00:00Z'), by: 'customer', event: 'answer' }] }];
  const r = await mount();
  expect(textOf(r)).toContain('Staff quote sent to the office');
  expect(textOf(r)).toContain('Customer answered');
  await press(r, 'Reopen for the customer');
  expect(last().command).toEqual({ kind: 'reopen' });
  await act(async () => r.unmount());
});
