import React from 'react';
import { create, act } from 'react-test-renderer';
import { it, expect, vi } from 'vitest';

vi.mock('./QuoteSchedule', () => ({ QuoteSchedule: () => null }));
vi.mock('../lib/service-quote', () => ({ getQuoteInspectionTerms: vi.fn(), updateServiceQuote: vi.fn(), quoteOperationId: () => 'operation', SERVICE_QUOTE_JOURNEY_READY: true }));

import { CustomerQuotePanel } from './CustomerQuotePanel';
import { SentQuoteLines } from './SentQuoteLines';
import { Button } from './kit';
import { updateServiceQuote } from '../lib/service-quote';

const lines = [{ kind: 'part', label: 'Brake pads', amountPaise: 90000 }, { kind: 'labour', label: 'Fitting', amountPaise: 60000 }];
const offer = { revision: 2, totalPaise: 150000, workingMinutes: 240, included: 'Pads and fitting', excluded: 'Existing damage', termsVersion: 'v1', lines };
const quote: any = {
  id: 'q', scope: { coverage: 'Brake work' }, phase: 'offered', offer, findings: 'Pads worn to 2 mm',
  history: [{ at: Date.parse('2026-12-10T09:00:00Z'), by: 'customer', event: 'requested' }, { at: Date.parse('2026-12-10T10:00:00Z'), by: 'studio', event: 'offer' }],
};

const flatten = (node: any): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(flatten).join('') : node && node.children ? flatten(node.children) : '');
const textOf = (r: any) => flatten(r.toJSON());

it('the customer sees each part and labour line and every step of the history, with no GST claim on an untaxed offer', async () => {
  let r: any;
  await act(async () => { r = create(<CustomerQuotePanel quote={quote} onChange={() => {}} />); });
  const text = textOf(r);
  expect(text).toContain('What the price covers');
  expect(text).toContain('Brake pads');
  expect(text).toContain('Fitting');
  expect(text).toContain('₹900');
  // A quote offer total is the sum of its lines: no tax is added, so nothing about GST is shown.
  expect(text).not.toContain('GST');
  expect(text).toContain('History');
  expect(text).toContain('Your price is ready');
  expect(text).toContain('Quote requested');
  // No internal terms slug or staff-only step ever reaches the customer screen.
  expect(text).not.toContain('garage-quote-v1');
  expect(text).not.toContain('Terms:');
  expect(text).not.toContain('Staff quote sent to the office');
  await act(async () => r.unmount());
});

it('a staff-only step or an internal note in the record is never printed on the customer timeline', async () => {
  const withInternal = { ...quote, history: [...quote.history, { at: Date.parse('2026-12-10T10:30:00Z'), by: 'staff', event: 'draft' }, { at: Date.parse('2026-12-10T10:40:00Z'), by: 'admin', event: 'return_draft', note: 'Add the alignment charge' }] };
  let r: any;
  await act(async () => { r = create(<CustomerQuotePanel quote={withInternal} onChange={() => {}} />); });
  const text = textOf(r);
  expect(text).not.toContain('Staff quote sent to the office');
  expect(text).not.toContain('Quote sent back to staff');
  expect(text).not.toContain('Add the alignment charge');
  expect(text).toContain('Your price is ready');
  await act(async () => r.unmount());
});

it('a declined quote offers the customer a reopen, which sends only the reopen step', async () => {
  const declined = { ...quote, phase: 'declined' };
  vi.mocked(updateServiceQuote).mockResolvedValue({ ...declined, phase: 'offered' });
  const onChange = vi.fn();
  let r: any;
  await act(async () => { r = create(<CustomerQuotePanel quote={declined} onChange={onChange} />); });
  expect(textOf(r)).toContain('Either side can reopen it.');
  await act(async () => r.root.findAllByType(Button).find((b: any) => b.props.label === 'Ask the studio to reopen this quote').props.onPress());
  expect(updateServiceQuote).toHaveBeenCalledWith(declined, 'operation', { kind: 'reopen' });
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ phase: 'offered' }));
  await act(async () => r.unmount());
});

const sent: any = { revision: 1, findings: 'Pads worn to 2 mm', sentAt: '2026-12-10T10:00:00Z', lines: [{ kind: 'part', label: 'Brake pads', amountPaise: 240000 }, { kind: 'labour', label: 'Fitting', amountPaise: 60000 }] };

it('studio quote lines: with tax in the server breakdown, the GST sentence shows', async () => {
  let r: any;
  await act(async () => { r = create(<SentQuoteLines quote={sent} taxPaise={54000} />); });
  expect(textOf(r)).toContain('Line prices are before GST. The total includes GST.');
  await act(async () => r.unmount());
});

it('studio quote lines: with zero tax, no GST text appears', async () => {
  let r: any;
  await act(async () => { r = create(<SentQuoteLines quote={sent} taxPaise={0} />); });
  const text = textOf(r);
  expect(text).toContain('Brake pads');
  expect(text).not.toContain('GST');
  await act(async () => r.unmount());
});
