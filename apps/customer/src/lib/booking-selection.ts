/** Selection is intent only. It never supplies money, slot duration or booking authority. */
export function bookingExtras(value:string|undefined):string[]|null{
 if(value===undefined||value==='')return[];
 const ids=value.split(',');
 if(ids.length>4||ids.some(id=>!/^[A-Za-z0-9_-]{1,120}$/.test(id))||new Set(ids).size!==ids.length)return null;
 return ids;
}
export type SelectionOwner={uid:string;tenantId:string;customerId:string};
export function selectionOwnerKey(owner:SelectionOwner|null):string|null{return owner?JSON.stringify([owner.uid,owner.tenantId,owner.customerId]):null;}
/** A signed-out visitor's selection. It carries over once, into the first account that signs in on this tab. */
export const GUEST_SELECTION_SCOPE='guest';
/** Where a guest's picks survive a full-page sign-in redirect (iPhone Safari). Tab-scoped, short-lived, ids only. */
export type GuestPickStore={get():string|null;set(v:string):void;remove():void};
const GUEST_PICKS_TTL_MS=30*60*1000;
const ID=/^[A-Za-z0-9_-]{1,120}$/;
function readGuestPicks(store:GuestPickStore|null,now:number):string[]{
 if(!store)return[];
 try{const raw=store.get();if(!raw)return[];const v=JSON.parse(raw) as {ids?:unknown;at?:unknown};
  if(typeof v.at!=='number'||now-v.at>GUEST_PICKS_TTL_MS||now<v.at||!Array.isArray(v.ids))return[];
  const ids=v.ids.filter((x):x is string=>typeof x==='string'&&ID.test(x));return [...new Set(ids)].slice(0,5);
 }catch{return[]}
}
/**
 * One in-memory owner only. An account change discards selection, never caches it for a later person.
 * The only exception: a guest's picks move into the account they sign in with on this tab, once
 * (kept in tab storage so a full-page sign-in redirect does not lose them).
 */
export function createServiceSelection(store:GuestPickStore|null=null,now:()=>number=Date.now){let owner:string|null=null,ids:readonly string[]=[],fresh=true;const listeners=new Set<()=>void>();const emit=()=>listeners.forEach(f=>f());
 const persist=()=>{if(!store||owner!==GUEST_SELECTION_SCOPE)return;try{if(ids.length)store.set(JSON.stringify({ids,at:now()}));else store.remove()}catch{/* storage blocked: in-memory only */}};
 const forget=()=>{try{store?.remove()}catch{/* ignore */}};
 return{
 subscribe(f:()=>void){listeners.add(f);return()=>{listeners.delete(f)}},
 bind(next:string|null){
  if(next===owner)return;
  if(next===null&&owner===GUEST_SELECTION_SCOPE)return;/* session resolving after a guest signs in: keep the guest picks */
  const handOver=owner===GUEST_SELECTION_SCOPE&&!!next&&next!==GUEST_SELECTION_SCOPE;
  // First owner after a page load (e.g. back from a sign-in redirect): restore picks a guest left in this tab.
  const restore=fresh&&owner===null&&!!next;
  const wasGuest=owner===GUEST_SELECTION_SCOPE;owner=next;if(next!==null)fresh=false;
  if(handOver){forget()}
  else if(restore){ids=readGuestPicks(store,now());if(next===GUEST_SELECTION_SCOPE)persist();else forget()}
  else{ids=[];if(!wasGuest||next!==GUEST_SELECTION_SCOPE)forget()}
  emit()},
 read(scope:string|null):readonly string[]{return scope&&scope===owner?ids:EMPTY},
 toggle(scope:string|null,id:string){if(!scope||scope!==owner||!ID.test(id))return false;if(ids.includes(id)){ids=ids.filter(v=>v!==id);persist();emit();return true}if(ids.length>=5)return false;ids=[...ids,id];persist();emit();return true},
 consume(scope:string|null,booked:readonly string[]){if(!scope||scope!==owner)return;const used=new Set(booked),next=ids.filter(id=>!used.has(id));if(next.length!==ids.length){ids=next;persist();emit()}},
 clear(scope:string|null){if(scope&&scope===owner){ids=[];persist();emit()}},
 reconcile(scope:string|null,currentIds:ReadonlySet<string>){if(!scope||scope!==owner)return;const next=ids.filter(id=>currentIds.has(id));if(next.length!==ids.length){ids=next;persist();emit()}}
}}
const EMPTY:readonly string[]=Object.freeze([]);
const GUEST_PICKS_KEY='autodeck.guestPicks.v1';
function tabStore():GuestPickStore|null{
 try{const w=(globalThis as {window?:{sessionStorage?:Storage}}).window;const ss=w?.sessionStorage;if(!ss)return null;
  return{get:()=>ss.getItem(GUEST_PICKS_KEY),set:(v)=>ss.setItem(GUEST_PICKS_KEY,v),remove:()=>ss.removeItem(GUEST_PICKS_KEY)};
 }catch{return null}
}
export const serviceSelection=createServiceSelection(tabStore());
