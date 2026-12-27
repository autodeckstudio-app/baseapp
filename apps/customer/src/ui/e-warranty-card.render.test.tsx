import React from 'react';
import { beforeEach, it, expect, vi } from 'vitest';
import { act, create } from 'react-test-renderer';
const url = vi.fn(), openURL = vi.fn();
vi.mock('./kit', () => ({ T: 'T' }));
vi.mock('./floor', () => ({ Tube: 'Tube' }));
vi.mock('@autodeck/ui/native', () => ({ WarrantyCard: 'WarrantyCard' }));
vi.mock('../lib/warranty-service', () => ({ warrantyCertificateUrl: (id: string) => url(id) }));
vi.mock('react-native', async (load) => ({ ...(await load<object>()), Linking: { openURL: (u: string) => openURL(u) } }));
import { EWarrantyCard } from './EWarrantyCard';
import type { EWarrantyCard as Card } from '../lib/protection-plan';

const card: Card = { key: 'w-j1', type: 'Ceramic coating', product: 'Koch Chemie Cb0.01', detail: 'Full car', covered: '3 years', dates: '26 Dec 2026 to 26 Dec 2029', left: 1, status: '3 yr left', active: true, certificateFor: null, source: 'autodeck' };
const button = (r: any) => r.root.findAll((n: any) => n.props.accessibilityLabel === "Open the brand's warranty" && typeof n.props.onPress === 'function')[0];
beforeEach(() => { url.mockReset(); openURL.mockReset(); });

it('is one card with the car on it, and opens the brand file only when there is one', async () => {
  let r: any;
  await act(async () => { r = create(<EWarrantyCard card={card} car="Hyundai Creta, GJ 01 AB 1234" />); });
  expect(r.root.findByType('WarrantyCard').props).toMatchObject({ product: 'Koch Chemie Cb0.01', car: 'Hyundai Creta, GJ 01 AB 1234', covered: '3 years', dates: '26 Dec 2026 to 26 Dec 2029' });
  expect(JSON.stringify(r.toJSON())).toContain('3 yr left');
  expect(button(r)).toBeUndefined();
  url.mockResolvedValueOnce('https://file').mockRejectedValueOnce(new Error('offline'));
  await act(async () => r.update(<EWarrantyCard card={{ ...card, certificateFor: 'j1' }} car="Hyundai Creta" />));
  await act(async () => { await button(r).props.onPress(); });
  expect([url.mock.calls, openURL.mock.calls]).toEqual([[['j1']], [['https://file']]]);
  await act(async () => { await button(r).props.onPress(); });
  expect(JSON.stringify(r.toJSON())).toContain('It did not open');
  await act(async () => r.unmount());
});
