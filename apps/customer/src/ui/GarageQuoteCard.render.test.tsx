import React from 'react';
import { create, act } from 'react-test-renderer';
import { it, expect, vi } from 'vitest';
import { GarageQuoteCard, type GarageQuoteCardProps } from './GarageQuoteCard';
import { Button } from './kit';

const sent: any = { revision: 1, findings: 'Pads worn to 2 mm', sentAt: '2026-12-10T10:00:00Z', lines: [{ kind: 'part', label: 'Brake pads', amountPaise: 240000 }, { kind: 'labour', label: 'Fitting', amountPaise: 60000 }] };
const flatten = (node: any): string => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(flatten).join('') : node && node.children ? flatten(node.children) : '');

function render(over: Partial<GarageQuoteCardProps> = {}) {
  const props: GarageQuoteCardProps = { title: 'Garage quote', carLine: 'GJ01AB1234', quote: sent, totalPaise: 354000, taxPaise: 54000, validity: 'Valid until 20 Dec', blockedReason: null, canAnswer: true, busy: null, onApprove: vi.fn(), onDecline: vi.fn(), onAskChange: vi.fn(), ...over };
  let r: any;
  act(() => { r = create(<GarageQuoteCard {...props} />); });
  const link = (label: string) => r.root.findAll((x: any) => x.props.accessibilityLabel === label && typeof x.props.onPress === 'function')[0];
  const button = (label: string) => r.root.findAllByType(Button).find((x: any) => x.props.label === label);
  return { r, props, link, button, text: () => flatten(r.toJSON()) };
}

it('shows findings, each line, the total and the GST sentence, with one approve button for the exact total', () => {
  const { r, props, button, text } = render();
  expect(text()).toContain('Pads worn to 2 mm');
  expect(text()).toContain('Brake pads');
  expect(text()).toContain('Line prices are before GST. The total includes GST.');
  const approve = r.root.findAllByType(Button);
  expect(approve).toHaveLength(1);
  act(() => button(approve[0].props.label).props.onPress());
  expect(approve[0].props.label).toMatch(/^Approve ₹/);
  expect(props.onApprove).toHaveBeenCalledOnce();
});

it('with zero tax, no GST text appears', () => {
  expect(render({ taxPaise: 0 }).text()).not.toContain('GST');
});

it('declining asks first, and can go back to the quote', () => {
  const { props, link, button, text } = render();
  act(() => link("Not now, I'll collect my car").props.onPress());
  expect(text()).toContain("We won't do this work");
  expect(props.onDecline).not.toHaveBeenCalled();
  act(() => link('Keep the quote').props.onPress());
  act(() => link("Not now, I'll collect my car").props.onPress());
  act(() => button("Yes, I'll collect my car").props.onPress());
  expect(props.onDecline).toHaveBeenCalledOnce();
});

it('ask for a change stays open even when the quote cannot be answered', () => {
  const { props, link, r } = render({ canAnswer: false, blockedReason: 'This quote expired.' });
  expect(r.root.findAllByType(Button)[0].props.disabled).toBe(true);
  expect(link("Not now, I'll collect my car").props.disabled).toBe(true);
  act(() => link('Ask for a change').props.onPress());
  expect(props.onAskChange).toHaveBeenCalledOnce();
});
