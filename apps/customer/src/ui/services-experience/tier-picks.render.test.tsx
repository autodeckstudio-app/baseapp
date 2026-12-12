import React from 'react';import {act,create} from 'react-test-renderer';import {expect,it,vi} from 'vitest';
import {TierPicks} from './TierPicks';import {tierPicks,type MenuService} from './model';
const svc=(id:string,basePrice:number)=>({id,name:'Coat '+id,active:true,basePrice,currency:'INR',estimatedDurationMinutes:60,vehicleCategoryPricing:[],customerMenu:{home:'paint',family:'Ceramic',priceMode:'fixed'}} as MenuService);
it('marks the middle option as our pick and adds with one tap',async()=>{
 const onAction=vi.fn(),onDetails=vi.fn();
 const picks=tierPicks([svc('a',100),svc('b',200),svc('c',300)]);
 let r:any;await act(async()=>{r=create(<TierPicks title="Quick picks for Ceramic" picks={picks} price={s=>'₹'+s.basePrice} selected={s=>s.id==='a'} actionText={()=>'Add to cart'} onAction={onAction} onDetails={onDetails}/>)});
 const text=JSON.stringify(r.toJSON());
 expect(text).toContain('Our pick');expect(text).toContain('Essential');expect(text).toContain('Premium');expect(text).toContain('Ready in 1-2 days');expect(text).toContain('Added');
 const pick=r.root.findAll((n:any)=>n.type==='article'&&String(n.props.className).includes('tier-pick'));
 expect(pick).toHaveLength(1);expect(pick[0].props['data-service-id']).toBe('b');
 await act(async()=>r.root.findByProps({'aria-label':'Add to cart Coat b'}).props.onClick());
 expect(onAction).toHaveBeenCalledWith(picks[1]!.service);
 await act(async()=>r.root.findByProps({'aria-label':'Details for Coat c'}).props.onClick());
 expect(onDetails).toHaveBeenCalledWith(picks[2]!.service);
});
it('shows nothing with fewer than three priced options',async()=>{
 let r:any;await act(async()=>{r=create(<TierPicks title="x" picks={[]} price={()=>''} selected={()=>false} actionText={()=>''} onAction={()=>{}} onDetails={()=>{}}/>)});
 expect(r.toJSON()).toBeNull();
});
