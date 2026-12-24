import React from 'react';
import { it, expect, vi } from 'vitest';
import { act, create } from 'react-test-renderer';
vi.mock('../lib/gift-share', () => ({ giftMessage: () => '', shareGift: async () => null }));
import { words } from '../../test/stubs/find';
import { GiftCard } from './GiftCard';
it('expired code never claims to end today, while positive remaining days stay exact', async () => {
  let r: any; const now = Date.parse('2026-11-19T04:00:00Z');
  await act(async () => { r = create(<GiftCard code="GW23456789" expiresAt="2026-11-18T04:00:00Z" buyerName={null} now={now} />); });
  expect(words(r.toJSON())).toContain('Expired');
  expect(words(r.toJSON())).not.toContain('Ends today');
  await act(async () => r.update(<GiftCard code="GW23456789" expiresAt="2026-11-20T04:00:00Z" buyerName={null} now={now} />));
  expect(words(r.toJSON())).toContain('1 day left');
  await act(async () => r.unmount());
});
