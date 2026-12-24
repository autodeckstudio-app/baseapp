import {addToVisit,visitClash,isFreeInspection,type Service} from '@autodeck/core';
import {servicePlacement} from './services-navigation';

/** Existing Customer cart rules, shared by the journey and its offline design preview.
 * Selection is intent only. This helper never prices, books, persists or submits work.
 */
/** A garage repair with no fixed price: the visit starts with a free check, then one total to approve (owner, 24 Dec). */
export function needsFreeCheck(s:Service):boolean{return isFreeInspection(s)&&servicePlacement(s)?.home==='garage';}
export function isCartEligible(s:Service):boolean{return needsFreeCheck(s)||s.active&&!s.customerMenu?.bookingMode&&!s.priceOnRequest&&s.basePrice>0&&(s.estimatedDurationMinutes>0||['ceramic','ppf'].includes(s.category));}
export type CartSelection={ids:readonly string[];toggle:(id:string)=>boolean};
export function cartSelectionState(services:readonly Service[],ids:readonly string[]){
 const selected=ids.map(id=>services.find(s=>s.id===id)).filter((s):s is Service=>!!s&&isCartEligible(s));
 const checks=selected.filter(needsFreeCheck);
 return{selected,
  // Repairs wait for the free check; only the rest has a price today. With a repair in it, the cart becomes one visit.
  checks,priced:selected.filter(s=>!checks.includes(s)),invalidSelection:selected.length!==ids.length,scopeIssue:visitClash(selected)};
}
export type CartToggle={ok:boolean;error:string|null;replacedIds:string[];note?:string;
 /** One service that does all of `instead` for about the same or less; the customer decides. */
 swap?:{better:Service;instead:Service[]}};
/** Add or remove one service. What an added one does to the rest is the shared rulebook's answer (core service-choice). */
export function toggleCartService(s:Service,services:readonly Service[],selection:CartSelection):CartToggle{
 if(!services.some(row=>row.id===s.id)||!isCartEligible(s))return{ok:false,error:'This option is not eligible for direct cart selection. Open its service details.',replacedIds:[]};
 const full='Choose up to five services. Remove one before adding another.';
 if(selection.ids.includes(s.id)){const ok=selection.toggle(s.id);return{ok,error:ok?null:full,replacedIds:[]}}
 const {selected}=cartSelectionState(services,selection.ids);
 const answer=addToVisit(selected,s,services.filter(isCartEligible));
 if(answer.kind==='swap')return{ok:false,error:answer.text,replacedIds:[],swap:{better:answer.better,instead:answer.instead}};
 if(answer.kind!=='added')return{ok:false,error:answer.text,replacedIds:[]};
 const replacedIds=answer.removed.map(x=>x.id);
 for(const id of replacedIds)selection.toggle(id);
 const ok=selection.toggle(s.id);
 return{ok,error:ok?null:full,replacedIds,...(ok&&answer.text?{note:answer.text}:{})};
}
