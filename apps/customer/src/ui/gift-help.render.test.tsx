import React from 'react';
import { it, expect, vi } from 'vitest';
import { act, create } from 'react-test-renderer';
const openURL = vi.fn();
vi.mock('react-native', async (load) => ({ ...(await load<any>()), Linking: { openURL: (u: string) => openURL(u) } }));
import { GiftHelp, giftHelpMessage } from './GiftHelp';
import { GIFT_TERMS } from '@autodeck/core';
import { control, words } from '../../test/stubs/find';

it('explains gifts are not refunded and offers call and WhatsApp with only the code tail', async () => {
  let r: any;
  await act(async () => { r = create(<GiftHelp tail="2345" />); });
  const text = words(r.toJSON());
  expect(text).toContain('Problem with a gift?');
  expect(text).toContain(GIFT_TERMS.nonRefundable);
  expect(text).not.toMatch(/Cancel gift|Refund/);
  await act(async () => control(r, 'Call')!.props.onPress());
  expect(openURL).toHaveBeenLastCalledWith(expect.stringMatching(/^tel:\+91\d{10}$/));
  await act(async () => control(r, 'WhatsApp')!.props.onPress());
  expect(openURL).toHaveBeenLastCalledWith(expect.stringContaining(encodeURIComponent('gift ending 2345')));
  expect(giftHelpMessage()).toBe('Hi AutoDeck, I need help with a gift I bought.');
});
