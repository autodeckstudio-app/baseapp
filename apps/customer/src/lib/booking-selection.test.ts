import{it,expect}from'vitest';import{bookingExtras,createServiceSelection,selectionOwnerKey}from'./booking-selection';
it('never truncates or deduplicates a changed booking scope silently',()=>{expect(bookingExtras('a,b')).toEqual(['a','b']);for(const v of['a,a','a,b,c,d,e','a,,b','a, b','a/<b'])expect(bookingExtras(v)).toBe(null);expect(bookingExtras(undefined)).toEqual([])});
it('clears scope on account/customer/tenant change and refuses stale callbacks',()=>{const s=createServiceSelection(),a=selectionOwnerKey({uid:'a',tenantId:'t',customerId:'c'}),b=selectionOwnerKey({uid:'a',tenantId:'t2',customerId:'c'});s.bind(a);expect(s.toggle(a,'service')).toBe(true);expect(s.read(a)).toEqual(['service']);s.bind(b);expect(s.read(a)).toEqual([]);expect(s.read(b)).toEqual([]);expect(s.toggle(a,'stale')).toBe(false);s.bind(null);expect(s.toggle(b,'stale')).toBe(false)});
it('retains choices through browsing, caps at5, reconciles withdrawn offers and removes without reselecting',()=>{const s=createServiceSelection();s.bind('owner');for(const id of['a','b','c','d','e'])expect(s.toggle('owner',id)).toBe(true);expect(s.toggle('owner','f')).toBe(false);s.reconcile('owner',new Set(['b','c']));expect(s.read('owner')).toEqual(['b','c']);s.toggle('owner','b');expect(s.read('owner')).toEqual(['c']);s.clear('owner');expect(s.read('owner')).toEqual([])});

it('consumes only booked services for the exact owner without losing newer choices',()=>{const s=createServiceSelection();s.bind('a');s.toggle('a','booked');s.toggle('a','newer');s.consume('b',['booked']);expect(s.read('a')).toEqual(['booked','newer']);s.consume('a',['booked']);expect(s.read('a')).toEqual(['newer']);s.bind('b');s.toggle('b','booked');s.consume('a',['booked']);expect(s.read('b')).toEqual(['booked'])});
it('carries a guest selection into the first account that signs in, and never further',async()=>{const {GUEST_SELECTION_SCOPE:g}=await import('./booking-selection');const s=createServiceSelection(),a=selectionOwnerKey({uid:'a',tenantId:'t',customerId:'c'}),b=selectionOwnerKey({uid:'b',tenantId:'t',customerId:'d'});s.bind(g);expect(s.toggle(g,'wash')).toBe(true);s.bind(null);expect(s.read(g)).toEqual(['wash']);s.bind(a);expect(s.read(a)).toEqual(['wash']);s.bind(b);expect(s.read(b)).toEqual([]);s.bind(g);expect(s.read(g)).toEqual([]);s.bind(a);expect(s.read(a)).toEqual([])});
it('a guest selection survives a full-page sign-in redirect, once, and only briefly',()=>{
 let saved:string|null=null;const store={get:()=>saved,set:(v:string)=>{saved=v},remove:()=>{saved=null}};let t=1_000_000;const now=()=>t;
 const g='guest',a=selectionOwnerKey({uid:'a',tenantId:'t',customerId:'c'});
 const before=createServiceSelection(store,now);before.bind(g);before.toggle(g,'wash');before.toggle(g,'wax');expect(saved).not.toBeNull();
 // Page reloads (redirect back from Google): a new store instance, owner bound straight to the account.
 const after=createServiceSelection(store,now);after.bind(a);expect(after.read(a)).toEqual(['wash','wax']);expect(saved).toBeNull();
 // Used once: another reload restores nothing.
 const again=createServiceSelection(store,now);again.bind(a);expect(again.read(a)).toEqual([]);
 // Stale picks (over 30 minutes) are ignored; tampered ids are dropped.
 const s1=createServiceSelection(store,now);s1.bind(g);s1.toggle(g,'wash');t+=31*60*1000;const s2=createServiceSelection(store,now);s2.bind(a);expect(s2.read(a)).toEqual([]);
 saved=JSON.stringify({ids:['ok','<bad>','ok'],at:t});const s3=createServiceSelection(store,now);s3.bind(a);expect(s3.read(a)).toEqual(['ok']);
});
it("a signed-in account never inherits picks that were not a guest's, and signing out forgets them",()=>{
 let saved:string|null=null;const store={get:()=>saved,set:(v:string)=>{saved=v},remove:()=>{saved=null}};
 const a=selectionOwnerKey({uid:'a',tenantId:'t',customerId:'c'});const s=createServiceSelection(store);s.bind(a);s.toggle(a,'wash');expect(saved).toBeNull();
 s.bind('guest');expect(s.read('guest')).toEqual([]);
});
