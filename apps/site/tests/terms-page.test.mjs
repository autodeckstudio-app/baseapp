import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const terms=fs.readFileSync(new URL('../src/data/redesign/terms.html',import.meta.url),'utf8');
const read=(p)=>fs.readFileSync(new URL(`../../../packages/core/src/${p}`,import.meta.url),'utf8');
const rules=read('booking-rule-set.ts').match(/BOOKING_RULES[^=]*= \{([\s\S]*?)\n\};/)[1],rule=(name)=>Number(rules.match(new RegExp(`${name}: ([\\d_]+)`))[1].replaceAll('_',''));
test('terms page publishes the same cancellation rules the app enforces',()=>{
  assert(terms.includes(`Free to move or cancel until ${rule('dailyFreeHours')} hours before. After that, a ${rule('dailyLatePercent')}% cancellation charge.`));
  assert(terms.includes(`Free to move or cancel until ${rule('bigFreeHours')} hours before. After that, a ${rule('bigLatePercent')}% cancellation charge, never more than &#8377;${(rule('bigLateMaxPaise')/100).toLocaleString('en-IN')}.`));
  assert(terms.includes(`waits up to ${rule('waitDays')} days`));
  assert(terms.includes('If AutoDeck cancels, everything you paid comes back.'));
  assert.equal(rule('freeMoves'),1);assert(terms.includes('Every booking can be moved once in the app within its free time'));
  assert.equal(rule('creditsForgiven'),1);assert(terms.includes('The first one cancelled late or missed is forgiven'));
  assert(terms.includes(`You pay ${rule('orderPercent')}% first, then we order.`));assert(terms.includes(`more than ${rule('orderLateDays')} days late`));assert(terms.includes(`pick your time within ${rule('waitDays')} days`));
  assert(!/we keep/i.test(terms));
});
test('terms page is a real page, not a contact-us placeholder',()=>{
  assert(!terms.includes('please contact AutoDeck before confirming'));
  assert(terms.includes('href="tel:+919898679711"'));
  for(const h of ['Cancelling','Refunds','Warranties','AutoDeck Club','Gifts'])assert(terms.includes(`<h3>${h}</h3>`),h);
});
test('terms page publishes the advance rules the app enforces',()=>{
  const advance=read('advance-split.ts');
  assert(terms.includes(`${advance.match(/ADVANCE_PERCENT = (\d+)/)[1]}% advance`));
  assert(terms.includes('Washes, detailing and garage work are paid in full online'));
  assert(terms.includes('The studio may set a different price for your car or your visit'));
  const policy=fs.readFileSync(new URL('../../../packages/core/src/full-payment-policy.ts',import.meta.url),'utf8');
  assert(policy.includes('"washing", "detailing", "garage"'),'Terms wording follows FULL_PAYMENT_HOMES');
  assert(!/GST/.test(terms),'no GST claim until a GSTIN is published');
});
test('terms page names the grievance officer, jurisdiction and brand-only warranty',()=>{
  assert(terms.includes('grievance officer, Shalin Sheth'));
  assert(terms.includes('courts of Ahmedabad'));
  assert(terms.includes('does not give a separate warranty of its own'));
  assert(terms.includes('There is no storage fee'));
  assert(terms.includes('within 48 hours of collecting it'));
});
test('terms page publishes the refund rules the backend enforces (refund-policy.ts, rules A to E)',()=>{
  const terms=fs.readFileSync(new URL('../src/data/redesign/terms.html',import.meta.url),'utf8');
  const policy=fs.readFileSync(new URL('../../../packages/core/src/refund-policy.ts',import.meta.url),'utf8');
  const days=policy.match(/REFUND_START_WORKING_DAYS = (\d+)/)[1];
  assert(terms.includes('A booking keeps the terms you were shown when you made it.'));
  assert(terms.includes('Every refund is approved by the studio.'));assert(!terms.includes('second person'));
  assert(terms.includes(`within ${days} working days of approval`));
  assert(terms.includes('call the studio or message us on WhatsApp'));
});
