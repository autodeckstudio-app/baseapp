import {it,expect} from 'vitest';
import {estimateSectionTitle,estimateView} from './visit-estimate-view';

const now=Date.parse('2026-12-10T12:00:00Z');

it('an offer inside its window is the only state with an answer',()=>{
 const v=estimateView({status:'offered',expiresAt:'2026-12-17T12:00:00Z'},now)!;
 expect(v.state).toBe('needs_you');expect(v.answer).toBe(true);expect(v.timingKind).toBe('valid_until');
 expect(v.timingAt).toBe('2026-12-17T12:00:00Z');expect(v.note).toContain('No payment now');
});

it('an expired offer is not rendered at all: no card, no badge, no banner',()=>{
 expect(estimateView({status:'offered',expiresAt:'2026-12-10T11:59:00Z'},now)).toBeNull();
 expect(estimateView({status:'offered',expiresAt:null},now)).toBeNull();
 expect(estimateView({status:'offered',expiresAt:'not-a-date'},now)).toBeNull();
 // The status the server may carry for an old record is not customer surface either.
 expect(estimateView({status:'expired',expiresAt:'2026-12-17T12:00:00Z'},now)).toBeNull();
});

it('decided and closed estimates never reach the customer screen',()=>{
 for(const status of ['accepted','declined','cancelled','anything-else'])
  expect(estimateView({status,expiresAt:'2026-12-17T12:00:00Z'},now)).toBeNull();
});

it('a draft is live and says it is being priced, with no answer',()=>{
 const v=estimateView({status:'draft',expiresAt:null},now)!;
 expect(v.state).toBe('pricing');expect(v.answer).toBe(false);expect(v.chip).toBe('Pricing');
 expect(v.timingKind).toBe('pricing');expect(v.timingAt).toBeNull();
});

it('the boundary is exact: the offer stops being live at its expiry instant',()=>{
 const at=Date.parse('2026-12-17T12:00:00Z');
 expect(estimateView({status:'offered',expiresAt:'2026-12-17T12:00:00Z'},at-1)?.answer).toBe(true);
 expect(estimateView({status:'offered',expiresAt:'2026-12-17T12:00:00Z'},at)).toBeNull();
});

it('one estimate or several',()=>{
 expect(estimateSectionTitle(1)).toBe('Your estimate');
 expect(estimateSectionTitle(2)).toBe('Your estimates');
});
