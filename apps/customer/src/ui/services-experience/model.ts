export type Home='washing'|'detailing'|'paint'|'garage'|'modifications';
export interface MenuService {id:string;comparisonScope?:string|undefined;name:string;active:boolean;basePrice:number;currency:string;brand?:string;description?:string;estimatedDurationMinutes:number;priceOnRequest?:boolean;priceEstimate?:boolean;priceFrom?:boolean;customerMenu:{home:Home;family:string;priceMode:string;priceCondition?:string;priceNote?:string;bookingMode?:string};warrantyLabel?:string|null;vehicleCategoryPricing:unknown[]}
export const homes:Home[]=['washing','detailing','paint','garage','modifications'];
export const labels:Record<Home,string>={washing:'Washing',detailing:'Detailing',paint:'Protection',garage:'Garage',modifications:'Modifications'};
export function inHome(all:MenuService[],h:Home){return all.filter(s=>s.active&&s.customerMenu.home===h)}
export function families(all:MenuService[],h:Home){return [...new Set(inHome(all,h).map(s=>s.customerMenu.family))]}
export function inFamily(all:MenuService[],h:Home,f:string){return inHome(all,h).filter(s=>s.customerMenu.family===f)}
export function qualifier(s:MenuService){return s.customerMenu.bookingMode==='walk_in'?'Walk-in only':s.customerMenu.bookingMode==='coordination'?'Done with our partner specialist':s.customerMenu.priceMode==='inspection'?'Inspect first. Agree the price before work.':s.customerMenu.priceCondition||''}
export const detailZones=[{id:'glass',label:'Glass',families:['Glass']},{id:'interior',label:'Interior',families:['Fabric','Leather']},{id:'wheels',label:'Wheels & trim',families:['Wheels & trim','Tyres & rubber','Trim restoration']},{id:'finish',label:'Finish & care',families:['Paint sealant','Maintenance','Film aftercare']},{id:'other',label:'Lights & underbody',families:['Headlight restoration','Underbody']}];
export const garageZones=[{id:'routine',label:'Routine & cooling',families:['Routine service','Cooling system']},{id:'ac',label:'AC care',families:['AC care']},{id:'brakes',label:'Brakes & wheels',families:['Brakes','Wheels & tyres']},{id:'battery',label:'Battery',families:['Battery & electrical']},{id:'checks',label:'Assessment',families:['Assessment']}];
export const protection={
 Ceramic:{title:'Deep gloss, easy washing',line:'Deep gloss and easier washing.',summary:'A hard, glossy layer on your paint. Dirt slides off and washing is easier.',scope:'Daily cars and dark colours. Long-lasting gloss.',care:'Use a gentle pH-neutral wash. Add a maintenance coat every 6 to 12 months.'},
 PPF:{title:'Clear film that takes the chips',line:'Clear film against chips and scuffs.',summary:'Clear film that takes everyday chips and scuffs for your paint.',scope:'New cars and highway drivers.',care:'Hand-wash or touchless wash. A Kovalent Overlay coat keeps it slick.'},
 PPS:{title:'Sprayed-on protection',line:'Sprayed on, follows every curve.',summary:'A protective film sprayed on, following every curve.',scope:'Protection without a fitted film.',care:'Hand-wash gently. Follow the cure guide. Ask us before polishing.'}};
export function compareSafe(all:MenuService[],ids:string[]){return ids.map(id=>all.find(s=>s.id===id)).filter((s):s is MenuService=>!!s).filter((s,_i,live)=>s.customerMenu.home===live[0]!.customerMenu.home&&s.customerMenu.family===live[0]!.customerMenu.family&&s.comparisonScope===live[0]!.comparisonScope).slice(0,2)}

export function alternatives(all:MenuService[],service:MenuService){return inFamily(all,service.customerMenu.home,service.customerMenu.family).filter(s=>s.comparisonScope===service.comparisonScope)}

export function focusedComparison(all:MenuService[],service:MenuService){const options=alternatives(all,service);const selected=options.find(s=>s.id===service.id);return(selected?[selected,...options.filter(s=>s.id!==service.id)]:options).slice(0,2).map(s=>s.id)}

/** Customer-facing time with us. Coatings and film need cure time, so show days, never bay hours. */
export function visitTime(s:Pick<MenuService,'estimatedDurationMinutes'|'customerMenu'>):string|null{
 const f=s.customerMenu.family,m=s.estimatedDurationMinutes;
 if(s.customerMenu.home==='paint')return f==='Ceramic'?'Ready in 1-2 days':'Ready in 2-3 days';
 if(!m)return null;
 if(m<90)return `About ${m} min`;
 if(m>=480)return 'Full day';
 return `About ${Math.round(m/60)} hr`;
}

export type Tier='Essential'|'Recommended'|'Premium';
export interface TierPick{tier:Tier;service:MenuService}
/** Three fixed-price options, cheapest to fullest, so a customer can choose without opening every brand.
 * Ranks by the catalogue's display price only; the server still prices the booking. Fewer than 3 fixed prices: no picks. */
export function tierPicks(list:MenuService[]):TierPick[]{
 const fixed=[...new Map(list.filter(s=>s.active&&s.basePrice>0&&!s.priceOnRequest&&s.customerMenu.priceMode!=='inspection'&&s.customerMenu.bookingMode!=='walk_in'&&s.customerMenu.bookingMode!=='coordination').map(s=>[s.id,s])).values()]
  .sort((a,b)=>a.basePrice-b.basePrice||a.name.localeCompare(b.name));
 if(fixed.length<3)return [];
 const mid=fixed[Math.floor((fixed.length-1)/2)]!;
 return [{tier:'Essential',service:fixed[0]!},{tier:'Recommended',service:mid},{tier:'Premium',service:fixed[fixed.length-1]!}];
}
