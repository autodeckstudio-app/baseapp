import React from 'react';
import { create, act } from 'react-test-renderer';
import { it, expect, vi } from 'vitest';

// Interactive TextInput: the shared studio harness stubs TextInput as static text, so typing is
// replaced here to prove the quote form actually reaches the server command.
vi.mock('react-native', async () => {
  const actual: any = await vi.importActual('react-native');
  const R: any = await vi.importActual('react');
  return { ...actual, TextInput: (p: any) => R.createElement('input', { value: p.value ?? '', 'aria-label': p.accessibilityLabel, onChange: (e: any) => p.onChangeText?.(e.target.value) }) };
});
vi.mock('@autodeck/ui', async () => ({ ...(await vi.importActual<any>('@autodeck/ui')), Button: (p: any) => React.createElement('button', { onClick: p.onPress, disabled: p.disabled }, p.label) }));
vi.mock('../lib/firebase', () => ({ functions: {} }));

import { QuoteJourneyPanel } from './QuoteJourneyPanel';

const flatten = (node: any): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(flatten).join('') : node && node.children ? flatten(node.children) : '');
const textOf = (r: any) => flatten(r.toJSON());


const lines = [{ kind: 'part' as const, label: 'Brake pads', amountPaise: 90000 }, { kind: 'labour' as const, label: 'Fitting', amountPaise: 60000 }];
const base: any = { id: 'q', version: 1, phase: 'inspection_completed', scope: { coverage: 'SAMPLE BRAKE WORK' }, offer: null, findings: 'SAMPLE FINDINGS', draft: null, history: [], officeAnswer: null };

it('staff write the lines and findings and send the quote to the office', async () => {
  const onCommand = vi.fn();
  let r: any;
  await act(async () => { r = create(<QuoteJourneyPanel quote={base} busy={false} onCommand={onCommand} />); });
  const button = (label: string) => r.root.findAllByType('button').find((b: any) => b.props.children === label);
  const input = (label: string) => r.root.findAllByType('input').find((b: any) => b.props['aria-label'] === label);
    await act(async () => button('Write price').props.onClick());
  await act(async () => input('What we found').props.onChange({ target: { value: 'Pads worn to 2 mm' } }));
  await act(async () => input('Line 1 description').props.onChange({ target: { value: 'Brake pads' } }));
  await act(async () => input('Line 1 amount in rupees').props.onChange({ target: { value: '900' } }));
  expect(textOf(r)).toContain('Total');
  expect(textOf(r)).not.toContain('GST');
  await act(async () => r.root.findAll((n: any) => n.props.accessibilityLabel === 'We must order a part' && n.props.onPress)[0].props.onPress());
  await act(async () => button('Send to office').props.onClick());
  expect(onCommand).toHaveBeenCalledWith({ kind: 'draft', draftRevision: 0, lines: [{ kind: 'part', label: 'Brake pads', amountPaise: 90000 }], findings: 'Pads worn to 2 mm', mustOrder: true });
  await act(async () => r.unmount());
});

it('a quote the office sent back reopens the form with the office note and the same lines', async () => {
  const onCommand = vi.fn();
  const quote = { ...base, draft: { revision: 2, state: 'returned', lines, findings: 'Pads worn', returnNote: 'Add the alignment charge', submittedAt: 1 } };
  let r: any;
  await act(async () => { r = create(<QuoteJourneyPanel quote={quote} busy={false} onCommand={onCommand} />); });
  const text = textOf(r);
  expect(text).toContain('The office sent this back');
  expect(text).toContain('Add the alignment charge');
  const input = (label: string) => r.root.findAllByType('input').find((b: any) => b.props['aria-label'] === label);
  expect(input('Line 1 description').props.value).toBe('Brake pads');
  await act(async () => r.root.findAllByType('button').find((b: any) => b.props.children === 'Send to office').props.onClick());
  expect(onCommand).toHaveBeenCalledWith({ kind: 'draft', draftRevision: 2, lines, findings: 'Pads worn' });
  await act(async () => r.unmount());
});

it('the staff view shows the sent price and every step of the history', async () => {
  const quote = {
    ...base,
    phase: 'offered',
    draft: { revision: 1, state: 'sent', lines, findings: 'Pads worn', returnNote: null, submittedAt: 1 },
    offer: { revision: 1, totalPaise: 150000, workingMinutes: 240, included: 'Both', excluded: '', termsVersion: 'v1', lines },
    history: [{ at: Date.parse('2026-12-10T09:00:00Z'), by: 'staff', event: 'draft' }, { at: Date.parse('2026-12-10T10:00:00Z'), by: 'admin', event: 'offer' }],
  };
  let r: any;
  await act(async () => { r = create(<QuoteJourneyPanel quote={quote} busy={false} onCommand={() => {}} />); });
  await act(async () => r.root.findAll((n: any) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function')[0].props.onPress());
  const text = textOf(r);
  expect(text).toContain('Price the customer has');
  expect(text).toContain('₹1,500');
  expect(text).toContain('4 h of work');
  expect(text).toContain('Staff quote sent to the office');
  expect(text).not.toContain('Write price');
  await act(async () => r.unmount());
});

it('says no in two taps while the check is ours, and never once the office has the price', async () => {
  const onCommand = vi.fn();
  let r: any;
  await act(async () => { r = create(<QuoteJourneyPanel quote={{ ...base, phase: 'inspection_arrived' }} busy={false} onCommand={onCommand} />); });
  const link = () => r.root.findAll((n: any) => n.props.accessibilityLabel === 'We cannot do this' && typeof n.props.onPress === 'function')[0];
  const button = (label: string) => r.root.findAllByType('button').find((b: any) => b.props.children === label);
  await act(async () => link().props.onPress());
  expect(onCommand).not.toHaveBeenCalled();
  await act(async () => button('Keep it').props.onClick());
  await act(async () => link().props.onPress());
  await act(async () => button('Yes, say no').props.onClick());
  expect(onCommand).toHaveBeenCalledWith({ kind: 'close' });
  await act(async () => r.update(<QuoteJourneyPanel quote={{ ...base, draft: { revision: 1, state: 'with_office', lines, findings: 'x', returnNote: null, submittedAt: 1 } }} busy={false} onCommand={onCommand} />));
  expect(link()).toBeUndefined();
  await act(async () => r.unmount());
});

it('can send only what was found, and leave the price for later', async () => {
  const onCommand = vi.fn();
  let r: any;
  await act(async () => { r = create(<QuoteJourneyPanel quote={{ ...base, phase: 'inspection_arrived', findings: null }} busy={false} onCommand={onCommand} />); });
  const button = (label: string) => r.root.findAllByType('button').find((b: any) => b.props.children === label);
  await act(async () => button('Write price').props.onClick());
  expect(button('Send what we found, price later').props.disabled).toBe(true);
  await act(async () => r.root.findAllByType('input').find((b: any) => b.props['aria-label'] === 'What we found').props.onChange({ target: { value: 'Battery is weak' } }));
  await act(async () => button('Send what we found, price later').props.onClick());
  expect(onCommand).toHaveBeenCalledWith({ kind: 'findings', text: 'Battery is weak' });
  await act(async () => r.unmount());
});
