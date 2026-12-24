import {visitClash,includedWork,isFreeInspection,type Service} from '@autodeck/core';
import {detailingServiceFor} from './detailing-services';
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
export function toggleCartService(s:Service,services:readonly Service[],selection:CartSelection):{ok:boolean;error:string|null;replacedIds:string[];note?:string}{
 let note:string|undefined;
 if(!services.some(row=>row.id===s.id)||!isCartEligible(s))return{ok:false,error:'This option is not eligible for direct cart selection. Open its service details.',replacedIds:[]};
 const ids=selection.ids,{selected}=cartSelectionState(services,ids);const replacedIds:string[]=[];
 if(!ids.includes(s.id)){
  const choice=detailingServiceFor(s,services);const alternatives:string[]=choice?.options.filter(x=>x.id!==s.id).map(x=>x.id)??[];
  // The new service already does the work of one in the cart (ceramic after a wash): that one comes out, and we say so.
  let rest=selected.filter(x=>!alternatives.includes(x.id));
  for(let hit=includedWork([s,...rest]);hit&&hit.big.id===s.id;hit=includedWork([s,...rest])){const out=hit.small.id;alternatives.push(out);rest=rest.filter(x=>x.id!==out);note=[note,hit.text].filter(Boolean).join(' ')}
  const problem=visitClash([...rest,s]);
  if(problem)return{ok:false,error:problem,replacedIds:[]};
  for(const id of alternatives)if(ids.includes(id)){selection.toggle(id);replacedIds.push(id)}
 }
 const ok=selection.toggle(s.id);
 return{ok,error:ok?null:'Choose up to five services. Remove one before adding another.',replacedIds,...(ok&&note?{note}:{})};
}
