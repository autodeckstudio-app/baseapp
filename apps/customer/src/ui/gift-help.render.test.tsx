import React from 'react';
import { it, expect, vi } from 'vitest';
import { act, create } from 'react-test-renderer';
const openURL = vi.fn();
vi.mock('react-native', () => ({ Linking: { openURL: (u: string) => openURL(u) }, View: 'View' }));
vi.mock('@autodeck/ui/native', () => ({ useExperienceTheme: () => ({ name: 'light', colors: { textPrimary: '#1D1B26' } }) }));
vi.mock('./kit', () => ({ Pane: 'Pane', Row: 'Row', T: 'T' }));
vi.mock('./NavIcon', () => ({ NavIcon: 'NavIcon' }));
import { GiftHelp, giftHelpMessage } from './GiftHelp';
import { GIFT_TERMS } from '@autodeck/core';

it('explains gifts are not refunded and offers call and WhatsApp with only the code tail', async () => {
  let r: any;
  await act(async () => { r = create(<GiftHelp tail="2345" />); });
  const text = r.root.findAllByType('T').map((t: any) => [].concat(t.props.children).join('')).join(' ');
  expect(text).toContain('Problem with a gift?');
  expect(text).toContain(GIFT_TERMS.nonRefundable);
  expect(text).not.toMatch(/Cancel gift|Refund/);
  const rows = r.root.findAllByType('Row');
  expect(rows.map((x: any) => x.props.title)).toEqual(['Call the studio', 'WhatsApp']);
  await act(async () => rows[0].props.onPress());
  expect(openURL).toHaveBeenLastCalledWith(expect.stringMatching(/^tel:\+91\d{10}$/));
  await act(async () => rows[1].props.onPress());
  expect(openURL).toHaveBeenLastCalledWith(expect.stringContaining(encodeURIComponent('gift ending 2345')));
  expect(giftHelpMessage()).toBe('Hi AutoDeck, I need help with a gift I bought.');
});
