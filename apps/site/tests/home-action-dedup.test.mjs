import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const h=fs.readFileSync(new URL('../src/data/redesign/home.html',import.meta.url),'utf8');
const header=fs.readFileSync(new URL('../src/data/redesign/header.html',import.meta.url),'utf8');
test('homepage booking is one plain link to the app catalogue, with no slider',()=>{
  assert(!h.includes('data-slide-book'));assert(!h.includes('Slide to'));
  assert.equal((h.match(/class="cta-primary" href="https:\/\/app\.autodeck\.in\/catalogue">Book a visit</g)||[]).length,1);
  assert(!h.includes('plain-book'));assert(!h.includes('Or book in the app'));
});
test('header Book goes straight to the app catalogue, not the install dialog',()=>{
  assert(header.includes('<a class="solid nav-book" href="https://app.autodeck.in/catalogue">Book</a>'));
  assert(!header.includes('data-book'));
});
test('install steps are offered from the app section only',()=>{assert(h.includes('data-download=""'));});
