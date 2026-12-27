import{COLLECTIONS}from'@autodeck/database';
import{useEffect,useState}from'react';
import{doc,onSnapshot}from'firebase/firestore';
import{httpsCallable}from'firebase/functions';
import{watchCompleteRetainedTransportRows,type RetainedTransportList,type RetainedWatchState}from'@autodeck/core';
export function useRetainedTransport(scope:string|null,ids:readonly string[]|null):RetainedWatchState<RetainedTransportList>{
 const key=scope&&ids?JSON.stringify([scope,ids]):null;
 const[state,setState]=useState<{key:string;value:RetainedWatchState<RetainedTransportList>}|null>(null);
 useEffect(()=>{setState(null);if(!key||!ids)return;let alive=true;let stop:(()=>void)|undefined;
  void import('./firebase').then(({db,functions})=>{
   if(!alive)return;
   const read=async(requestIds:readonly string[])=>{if(!alive)throw Error('No longer on screen.');return(await httpsCallable(functions,'getRetainedTransportList')({requestIds})).data;};
   // The database refuses to read a booking that was removed. The server knows which it is, so it is asked either way.
   stop=watchCompleteRetainedTransportRows(ids,{read,waitForInitialSources:true,subscribe:(kind,id,change,error)=>onSnapshot(doc(db,kind==='request'?COLLECTIONS.pickupRequests():COLLECTIONS.customerBookings(),id),()=>change(),e=>kind==='booking'&&e.code==='permission-denied'?change():error())},value=>{if(alive)setState({key,value})});
  }).catch(()=>{if(alive)setState({key,value:{status:'unavailable'}})});
  return()=>{alive=false;stop?.()};
 },[key]);
 return key&&state?.key===key?state.value:{status:'loading'};
}
