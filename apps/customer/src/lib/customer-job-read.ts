import { onPriceCacheScopeChange, priceCache } from "./price-cache";
import{httpsCallable}from'firebase/functions';import{functions,auth}from'./firebase';
import{onCameBack}from'./came-back';
import type{CustomerJob}from'@autodeck/core';
type Filter = { jobId?: string; bookingId?: string; vehicleId?: string };
type Cursor = { createdAt: string; id: string };
type JobPage = { jobs: CustomerJob[]; limited: boolean; nextCursor: Cursor | null };
const pending = new Map<string, Promise<{ data: JobPage }>>();
let generation = 0;
onPriceCacheScopeChange(() => { generation++; pending.clear(); });

// Only share concurrent requests. A settled page is never used for a later refresh.
function readPage(filter: Filter, cursor: Cursor | null) {
  const key = JSON.stringify([generation, priceCache.scopeKey(), auth.currentUser?.uid,
    filter.jobId, filter.bookingId, filter.vehicleId, cursor?.createdAt, cursor?.id]);
  const existing = pending.get(key);
  if (existing) return existing;
  const request = httpsCallable<unknown, JobPage>(functions, "getCustomerJobs", { timeout: SAFE_JOBS_TIMEOUT_MS })({
    ...filter, ...(cursor ? { cursor } : {}),
  });
  pending.set(key, request);
  const release = () => { if (pending.get(key) === request) pending.delete(key); };
  void request.then(release, release);
  return request;
}

/** Activation is a coordinated old-client/rules cutover, not a UI-only privacy fix. */
export const SAFE_CUSTOMER_JOBS_READY=true;
/** A healthy read is 0.9s warm and 3.9s cold; 8s leaves room for a cold start and still fails inside 10s. */
export const SAFE_JOBS_TIMEOUT_MS=8000;
/** Bounded backoff after a failed read: 2s, 4s, 8s, then every 30s until a read succeeds. */
export const SAFE_JOBS_RETRY_MS=[2000,4000,8000,30000] as const;
// An auth or permission failure is not a slow read; a retry just repeats the denial.
const safeJobsDenied=(e:unknown)=>/unauthenticated|permission-denied|invalid-argument/.test(String((e as {code?:string}|null)?.code??''));
/**
 * Reads the customer's own jobs through the safe server view.
 * A stuck call fails after 8s (the SDK default is 70s), a failed read retries
 * after 2s, 4s, 8s, then every 30s, and the 60s poll is only the healthy refresh.
 * The returned stop function also carries retry(), for a screen's "Try again".
 */
export function listenToSafeJobs(filter:{jobId?:string;bookingId?:string;vehicleId?:string},onData:(j:CustomerJob[])=>void,onError:(e:Error)=>void){
 let stopped=false,inflight=false,reported=false,halted=false,again=false;
 const uid=auth.currentUser?.uid, session=generation;
 let retryTimer:ReturnType<typeof setTimeout>|null=null,retryAttempt=0;
 const clearRetry=()=>{if(retryTimer){clearTimeout(retryTimer);retryTimer=null}};
 // Cursor anomalies are server-data problems: retrying repeats them forever.
 const anomaly=(m:string)=>{const e=Error(m);(e as {permanent?:boolean}).permanent=true;return e};
 const scheduleRetry=()=>{if(stopped)return;clearRetry();const wait=SAFE_JOBS_RETRY_MS[Math.min(retryAttempt,SAFE_JOBS_RETRY_MS.length-1)]!;retryAttempt++;retryTimer=setTimeout(()=>{retryTimer=null;void read()},wait)};
 async function read(){
  if(stopped||inflight)return;
  if(auth.currentUser?.uid!==uid||generation!==session){stopped=true;return}
  inflight=true;
  try{
   const jobs:CustomerJob[]=[];
   let cursor:{createdAt:string;id:string}|null=null;
   const seen=new Set<string>(), cursors=new Set<string>();
   do{
    const r = await readPage(filter, cursor);
    if(stopped||auth.currentUser?.uid!==uid||generation!==session)return;
    for(const j of r.data.jobs)if(!seen.has(j.id)){seen.add(j.id);jobs.push(j)}
    const next=r.data.nextCursor;
    if(r.data.limited&&!next)throw anomaly('History cursor unavailable');
    if (next) {
      const position = JSON.stringify([next.createdAt, next.id]);
      if (cursors.has(position)) throw anomaly("History cursor did not advance");
      cursors.add(position);
    }
    cursor=next
   }while(cursor&&!stopped);
   if(!stopped&&auth.currentUser?.uid===uid){retryAttempt=0;reported=false;halted=false;clearRetry();onData(jobs)}
  }catch(e){
   if(stopped || generation !== session || auth.currentUser?.uid !== uid)return;
   // One notice per failed run: the retries that follow stay quiet until a read succeeds or the screen asks again.
   if(!reported){reported=true;onError(Error('Your visits could not load. Try again.'))}
   // A denial or a broken cursor will not fix itself: stop reading until the screen asks again.
   if((e as {permanent?:boolean}|null)?.permanent||safeJobsDenied(e)){halted=true;return}
   scheduleRetry()
  }finally{
   inflight=false;
   // "Try again" pressed while a slow call was out: read once more now, not after the backoff.
   if(again&&!stopped){again=false;retryAttempt=0;clearRetry();void read()}
  }
 }
 void read();
 // The poll refreshes a healthy list. While a retry is pending or reads are halted, it stays out of the way.
 const timer=setInterval(()=>{
   if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
   if(!retryTimer&&!halted)void read()
 },60_000);
 // Back on the page after looking away: read now, so "Bring it in" never stays up while the car is already done.
 const unwatch=onCameBack(()=>{if(!retryTimer&&!halted)void read()});
 const stop=()=>{stopped=true;clearInterval(timer);clearRetry();unwatch()};
 // The screen's "Try again" needs an immediate read, not a wait for the next poll.
 return Object.assign(stop,{retry:()=>{if(stopped)return;retryAttempt=0;reported=false;halted=false;clearRetry();if(inflight){again=true;return}void read()}});
}

/** One-shot counterpart used by booking-to-job navigation. Same server ownership boundary, same 8s ceiling: without it
 * a slow call held the caller for the SDK's 70s default. */
export async function safeJobIdForBooking(bookingId:string):Promise<string|null>{const uid=auth.currentUser?.uid, session=generation;if(!uid)return null;const r=await httpsCallable<unknown,{jobs:CustomerJob[]}>(functions,'getCustomerJobs',{timeout:SAFE_JOBS_TIMEOUT_MS})({bookingId});if(auth.currentUser?.uid!==uid||generation!==session)throw Error('Account changed. Open the booking again.');return r.data.jobs[0]?.id??null}
