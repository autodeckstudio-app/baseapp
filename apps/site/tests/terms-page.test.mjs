import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const terms=fs.readFileSync(new URL('../src/data/redesign/terms.html',import.meta.url),'utf8');
const core=fs.readFileSync(new URL('../../../packages/core/src/cancellation-policy.ts',import.meta.url),'utf8');
test('terms page publishes the same cancellation numbers the app enforces',()=>{
  const short=core.match(/CANCEL_SHORT = \{ freeUntilHours: (\d+), feePaise: ([\d_]+)/),big=core.match(/CANCEL_BIGGER = \{ freeUntilHours: (\d+), feePercent: (\d+)/);
  assert(short&&big);
  assert(terms.includes(`free until ${short[1]} hours before`));
  assert(terms.includes(`&#8377;${Number(short[2].replace(/_/g,""))/100} fee`));
  assert(terms.includes(`free until ${big[1]} hours before`));
  assert(terms.includes(`${big[2]}% of the service total`));
});
test('terms page is a real page, not a contact-us placeholder',()=>{
  assert(!terms.includes('please contact AutoDeck before confirming'));
  assert(terms.includes('href="tel:+919898679711"'));
  for(const h of ['Cancelling','Refunds','Warranties','AutoDeck Club','Gifts'])assert(terms.includes(`<h3>${h}</h3>`),h);
});
test('terms page publishes the reschedule limits and advance rules the app enforces',()=>{
  const resched=fs.readFileSync(new URL('../../../packages/core/src/reschedule-policy.ts',import.meta.url),'utf8');
  const consts=fs.readFileSync(new URL('../../../packages/core/src/constants.ts',import.meta.url),'utf8');
  const advance=fs.readFileSync(new URL('../../../packages/core/src/advance-split.ts',import.meta.url),'utf8');
  const washCut=resched.match(/RESCHEDULE_WASH_CUTOFF_HOURS = (\d+)/)[1],washMax=resched.match(/RESCHEDULE_WASH_MAX_COUNT = (\d+)/)[1];
  const max=consts.match(/MAX_CUSTOMER_RESCHEDULES = (\d+)/)[1],cut=consts.match(/CANCELLATION_FREE_WINDOW_HOURS = (\d+)/)[1];
  assert.equal(washMax,'1');assert.equal(max,'1');
  assert(terms.includes(`Every booking can be moved once from the booking screen: washes up to ${washCut} hours before the slot, other bookings up to ${cut} hours before`));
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
  const pct=policy.match(/NO_SHOW_RETAIN_PERCENT = (\d+)/)[1],second=Number(policy.match(/SECOND_APPROVAL_ABOVE_PAISE = ([\d_]+)/)[1].replace(/_/g,''))/100,days=policy.match(/REFUND_START_WORKING_DAYS = (\d+)/)[1];
  assert(terms.includes(`the studio keeps ${pct}% of the service price and refunds the rest`));
  assert(!terms.includes('keeps any advance you paid'));
  assert(terms.includes(`Refunds above &#8377;${second.toLocaleString('en-IN')} are checked by a second person`));
  assert(terms.includes(`within ${days} working days of approval`));
  assert(terms.includes('call the studio or message us on WhatsApp'));
});
