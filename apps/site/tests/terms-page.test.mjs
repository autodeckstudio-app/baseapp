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
