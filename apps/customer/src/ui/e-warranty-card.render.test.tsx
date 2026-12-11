import React from 'react';
import { it, expect, vi } from 'vitest';
import { act, create } from 'react-test-renderer';
vi.mock('./kit', () => ({ Pane: 'Pane', T: 'T', Chip: 'Chip', Button: 'Button' }));
import { EWarrantyCard } from './EWarrantyCard';
import { eWarrantyCards } from '../lib/protection-plan';

const now = Date.parse('2026-12-11T06:00:00Z');
const base = { id: 'j1', label: 'Garware Plus PPF warranty', serviceName: 'Garware Plus PPF', category: 'ppf', startDate: '2026-06-11', endDate: '2029-06-11', revokedAt: null };

it('shows the brand card button only when a certificate exists, and says what happens otherwise', async () => {
  let r: any;
  const [pending] = eWarrantyCards({ warranties: [{ ...base, hasCertificate: false }], declared: [], now });
  await act(async () => { r = create(<EWarrantyCard card={pending!} />); });
  const text = JSON.stringify(r.toJSON());
  expect(text).toContain('PPF e-warranty');
  expect(text).toContain('2 yr 5 mo left');
  expect(text).toContain('shows here once it');
  expect(text).not.toContain('Open brand e-warranty');
  const [ready] = eWarrantyCards({ warranties: [{ ...base, hasCertificate: true }], declared: [], now });
  await act(async () => r.update(<EWarrantyCard card={ready!} onOpen={async () => {}} />));
  expect(JSON.stringify(r.toJSON())).toContain('Open brand e-warranty');
  await act(async () => r.unmount());
});
