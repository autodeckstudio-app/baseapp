import {it,expect}from 'vitest';
import type{Service}from'@autodeck/core';
import prices from'../../../../packages/core/src/catalogue-starting-prices.json';
import{alignedCustomerServices,servicePlacement,referenceChoices}from'@autodeck/core';
import{currentServices,referenceChoices as customerReferences}from'../../../customer/src/lib/services-navigation';
import{alignedCustomerPriceLabel,reviewedStartingPrice}from'../../../../packages/core/src/catalogue-price-display';
import{MENU_SEED}from'../../../../packages/core/src/menu';
it('Admin/Studio projection is exactly the frozen Customer classification, eligibility, ordering and references, excluding non-catalogue pickup',()=>{
 const rows=MENU_SEED.map(m=>({id:m.id,name:m.name,category:m.category,brand:m.brand,active:true,displayOrder:m.order,description:m.description,basePrice:m.rupees*100,currency:'INR'}as Service));
 expect(alignedCustomerServices(rows)).toEqual(currentServices(rows).filter(s=>servicePlacement(s)!==null));
 const menu=alignedCustomerServices(rows);expect(referenceChoices(menu)).toEqual(customerReferences(menu));
});
it('unconfirmed, inactive, pickup and similarly named invented IDs never enter final menu',()=>{const s={id:'menu-wash-exterior',name:'Ceramic wash',category:'washing',active:true,description:'',basePrice:200000}as Service;expect(alignedCustomerServices([s,s])).toEqual([s]);expect(alignedCustomerServices([{...s,id:'fake'}, {...s,active:false},{...s,id:'menu-pickup',category:'pickup'}])).toEqual([]);});
it('quote-only products never show zero rupees; approved From labels stay conditional on exact ID/category/value',()=>{expect(alignedCustomerPriceLabel({id:'unreviewed',basePrice:0,priceOnRequest:true})).toBe('Studio inspection');expect(alignedCustomerPriceLabel({basePrice:12300,priceFrom:true})).toBe('From ₹123');for(const[id,row]of Object.entries(prices)as [string,{basePrice:number;category:string}][]){const s={id,...row};expect(reviewedStartingPrice(s)?.label).toContain('From ₹');expect(reviewedStartingPrice({...s,basePrice:s.basePrice+1})).toBeNull();}});
