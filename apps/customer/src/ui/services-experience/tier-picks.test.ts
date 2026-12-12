import {it,expect} from 'vitest';
import {tierPicks,needs,homes,type MenuService} from './model';
const svc=(id:string,basePrice:number,extra:Partial<MenuService['customerMenu']>={},more:Partial<MenuService>={})=>({id,name:id,active:true,basePrice,currency:'INR',estimatedDurationMinutes:60,vehicleCategoryPricing:[],customerMenu:{home:'paint',family:'Ceramic',priceMode:'fixed',...extra},...more} as MenuService);
it('picks cheapest, middle and fullest fixed-price options',()=>{
 const p=tierPicks([svc('d',90),svc('a',10),svc('c',50),svc('b',30),svc('e',120)]);
 expect(p.map(x=>[x.tier,x.service.id])).toEqual([['Essential','a'],['Recommended','c'],['Premium','e']]);
});
it('never ranks quote-only, walk-in, inactive or unpriced services',()=>{
 const rows=[svc('a',10),svc('b',20),svc('q',5,{priceMode:'inspection'}),svc('w',6,{bookingMode:'walk_in'}),svc('r',7,{},{priceOnRequest:true}),svc('x',8,{},{active:false}),svc('z',0)];
 expect(tierPicks(rows)).toEqual([]);
 expect(tierPicks([...rows,svc('c',30)]).map(x=>x.service.id)).toEqual(['a','b','c']);
});
it('every need opens a real area',()=>{
 expect(needs.length).toBeGreaterThanOrEqual(4);
 for(const n of needs){expect(homes).toContain(n.home);expect(n.label.length).toBeLessThanOrEqual(18)}
});
