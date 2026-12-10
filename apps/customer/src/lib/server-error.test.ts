import {it,expect} from 'vitest';
import {customerErrorCopy} from './server-error';

const fallback='We could not do that. Try again, or call the studio.';

it('a car or customer record refusal becomes one plain sentence, never the server wording',()=>{
 const copy=customerErrorCopy('Current customer or car needs review.',fallback);
 expect(copy).toBe('The studio needs to check this record before it can go through. Call or WhatsApp us and we will fix it.');
 expect(copy).not.toContain('Current customer');
 expect(customerErrorCopy('Car type changed. Ask for a fresh estimate.',fallback)).toContain('studio needs to check');
 expect(customerErrorCopy('Set the saved car type before preparing its estimate.',fallback)).toContain('studio needs to check');
});

it('expiry, stale records, access and transport each get their own sentence',()=>{
 expect(customerErrorCopy('Review the current complete estimate: expired',fallback)).toBe('This expired. Ask the studio to send it again.');
 expect(customerErrorCopy('Estimate changed. Reload.',fallback)).toBe('This changed while you were looking. Refresh and check it again.');
 expect(customerErrorCopy('This car already has open work. Review its existing visit before creating another.',fallback)).toBe('This changed while you were looking. Refresh and check it again.');
 expect(customerErrorCopy('Missing or insufficient permissions.',fallback)).toBe('We could not open this. Sign in again, or contact the studio.');
 expect(customerErrorCopy('Failed to fetch',fallback)).toBe('We could not reach the studio. Check your connection and try again.');
});

it('an unknown or empty reason falls back to the screen sentence, and no raw text ever passes through',()=>{
 expect(customerErrorCopy('INTERNAL: transaction 0x8f2 aborted',fallback)).toBe(fallback);
 expect(customerErrorCopy('',fallback)).toBe(fallback);
 expect(customerErrorCopy(null,fallback)).toBe(fallback);
 expect(customerErrorCopy(undefined,fallback)).toBe(fallback);
 for(const raw of ['Current customer or car needs review.','Review the current complete estimate: expired','Missing or insufficient permissions.','INTERNAL: transaction 0x8f2 aborted'])
  expect(customerErrorCopy(raw,fallback)).not.toContain(raw);
});
