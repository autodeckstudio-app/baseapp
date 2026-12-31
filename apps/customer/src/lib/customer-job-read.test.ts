import { priceCache } from "./price-cache";
import{it,expect,vi,afterEach}from'vitest';const h=vi.hoisted(()=>({auth:{currentUser:{uid:'owner'}as null|{uid:string}},calls:[]as any[],pages:[]as any[],opts:[]as any[],release:(_e:Error)=>{}}));vi.mock('./firebase',()=>({functions:{},auth:h.auth}));vi.mock('firebase/functions',()=>({httpsCallable:(_f:unknown,_n:string,opts?:unknown)=>{h.opts.push(opts);return async(input:any)=>{h.calls.push(input);const p=h.pages.shift();if(p instanceof Error)throw p;if(p&&typeof p==='object'&&'hang' in p)return new Promise(()=>{});if(p&&typeof p==='object'&&'defer' in p)return new Promise((_r,j)=>{h.release=j});return{data:p}}}}));import{listenToSafeJobs,SAFE_CUSTOMER_JOBS_READY,safeJobIdForBooking}from'./customer-job-read';afterEach(()=>{priceCache.setScope(null,null);priceCache.setScope('owner','tenant');vi.unstubAllGlobals();vi.useRealTimers();h.auth.currentUser={uid:'owner'};h.calls=[];h.pages=[];h.opts=[]});
it('safe job reads follow all server pages and exact filters, stop cancels polling',async()=>{vi.useFakeTimers();h.pages=[{jobs:[{id:'a'}],limited:true,nextCursor:{id:'a',createdAt:'later'}},{jobs:[{id:'b'}],limited:false,nextCursor:null}];const data=vi.fn(),error=vi.fn(),stop=listenToSafeJobs({vehicleId:'car'},data,error);await vi.advanceTimersByTimeAsync(1);expect(h.calls).toEqual([{vehicleId:'car'},{vehicleId:'car',cursor:{id:'a',createdAt:'later'}}]);expect(data).toHaveBeenCalledWith([{id:'a'},{id:'b'}]);stop();await vi.advanceTimersByTimeAsync(120000);expect(h.calls).toHaveLength(2);expect(error).not.toHaveBeenCalled();expect(SAFE_CUSTOMER_JOBS_READY).toBe(true)});
it('late response after account switch never paints old customer data',async()=>{vi.useFakeTimers();h.pages=[{jobs:[{id:'private-old'}],limited:false,nextCursor:null}];const data=vi.fn(),stop=listenToSafeJobs({},data,vi.fn());h.auth.currentUser={uid:'other'};await vi.advanceTimersByTimeAsync(1);expect(data).not.toHaveBeenCalled();stop()});
it('broken repeating cursor fails closed rather than loops forever',async()=>{vi.useFakeTimers();const page={jobs:[{id:'a'}],limited:true,nextCursor:{id:'a',createdAt:'now'}};h.pages=[page,page];const data=vi.fn(),error=vi.fn(),stop=listenToSafeJobs({},data,error);await vi.advanceTimersByTimeAsync(1);expect(data).not.toHaveBeenCalled();expect(error).toHaveBeenCalledTimes(1);expect(h.calls).toHaveLength(2);stop()});

it('one-shot booking navigation uses the same private-safe server read',async()=>{h.pages=[{jobs:[{id:'safe-job'}]}];expect(await safeJobIdForBooking('booking')).toBe('safe-job');expect(h.calls).toEqual([{bookingId:'booking'}])});

const ok=(id:string)=>({jobs:[{id}],limited:false,nextCursor:null});
const fail=(code='functions/deadline-exceeded')=>Object.assign(Error('read failed'),{code});

it('each page call fails after 8 seconds instead of the 70 second SDK default',async()=>{vi.useFakeTimers();h.pages=[ok('a')];const stop=listenToSafeJobs({},vi.fn(),vi.fn());await vi.advanceTimersByTimeAsync(1);expect(h.opts).toEqual([{timeout:8000}]);stop()});

it('a failed read retries after 2s, 4s, 8s, then every 30s, and reports once per failed run',async()=>{vi.useFakeTimers();h.pages=[fail(),fail(),fail(),fail(),fail(),ok('back')];const data=vi.fn(),error=vi.fn(),stop=listenToSafeJobs({},data,error);
 await vi.advanceTimersByTimeAsync(1);expect(h.calls).toHaveLength(1);expect(error).toHaveBeenCalledTimes(1);expect(error.mock.calls[0]?.[0].message).toBe('Your visits could not load. Try again.');
 await vi.advanceTimersByTimeAsync(1998);expect(h.calls).toHaveLength(1);await vi.advanceTimersByTimeAsync(1);expect(h.calls).toHaveLength(2);
 await vi.advanceTimersByTimeAsync(4000);expect(h.calls).toHaveLength(3);
 await vi.advanceTimersByTimeAsync(8000);expect(h.calls).toHaveLength(4);
 await vi.advanceTimersByTimeAsync(29999);expect(h.calls).toHaveLength(4);await vi.advanceTimersByTimeAsync(1);expect(h.calls).toHaveLength(5);
 await vi.advanceTimersByTimeAsync(30000);expect(h.calls).toHaveLength(6);expect(data).toHaveBeenCalledWith([{id:'back'}]);expect(error).toHaveBeenCalledTimes(1);
 // Healthy again: only the 60s poll reads, no retry timer left behind.
 h.pages=[ok('later')];await vi.advanceTimersByTimeAsync(10000);expect(h.calls).toHaveLength(6);stop()});

it('a stalled call is not mistaken for an empty list: the error comes, and the retry recovers without a reload',async()=>{vi.useFakeTimers();h.pages=[fail(),ok('in-studio')];const data=vi.fn(),error=vi.fn(),stop=listenToSafeJobs({},data,error);await vi.advanceTimersByTimeAsync(1);expect(error).toHaveBeenCalledTimes(1);expect(data).not.toHaveBeenCalled();await vi.advanceTimersByTimeAsync(2000);expect(data).toHaveBeenCalledWith([{id:'in-studio'}]);stop()});

it('success resets the backoff, and the next failed run reports again',async()=>{vi.useFakeTimers();h.pages=[fail(),fail(),ok('a'),fail(),ok('b')];const data=vi.fn(),error=vi.fn(),stop=listenToSafeJobs({},data,error);
 await vi.advanceTimersByTimeAsync(6001);expect(h.calls).toHaveLength(3);expect(data).toHaveBeenCalledTimes(1);expect(error).toHaveBeenCalledTimes(1);
 await vi.advanceTimersByTimeAsync(54000);expect(h.calls).toHaveLength(4);expect(error).toHaveBeenCalledTimes(2);
 await vi.advanceTimersByTimeAsync(2000);expect(h.calls).toHaveLength(5);expect(data).toHaveBeenLastCalledWith([{id:'b'}]);stop()});

it('auth and permission denials are not retried',async()=>{for(const code of ['functions/unauthenticated','functions/permission-denied','functions/invalid-argument']){vi.useFakeTimers();h.calls=[];h.pages=[fail(code)];const error=vi.fn(),stop=listenToSafeJobs({},vi.fn(),error);await vi.advanceTimersByTimeAsync(59000);expect(h.calls).toHaveLength(1);expect(error).toHaveBeenCalledTimes(1);stop();vi.useRealTimers()}});

it('a hung call never overlaps a second read',async()=>{vi.useFakeTimers();h.pages=[{hang:true}];const stop=listenToSafeJobs({},vi.fn(),vi.fn());await vi.advanceTimersByTimeAsync(130000);expect(h.calls).toHaveLength(1);stop()});

it('stop cancels a pending retry, and nothing reaches an unmounted screen',async()=>{vi.useFakeTimers();h.pages=[fail(),ok('late')];const data=vi.fn(),error=vi.fn(),stop=listenToSafeJobs({},data,error);await vi.advanceTimersByTimeAsync(1);stop();await vi.advanceTimersByTimeAsync(120000);expect(h.calls).toHaveLength(1);expect(data).not.toHaveBeenCalled();expect(error).toHaveBeenCalledTimes(1)});

it('retry() reads at once instead of waiting for the backoff',async()=>{vi.useFakeTimers();h.pages=[fail(),ok('now')];const data=vi.fn(),stop=listenToSafeJobs({},data,vi.fn());await vi.advanceTimersByTimeAsync(1);stop.retry();await vi.advanceTimersByTimeAsync(1);expect(h.calls).toHaveLength(2);expect(data).toHaveBeenCalledWith([{id:'now'}]);await vi.advanceTimersByTimeAsync(5000);expect(h.calls).toHaveLength(2);stop()});

it('retry() during a slow call reads again as soon as that call settles, not after the backoff',async()=>{vi.useFakeTimers();h.pages=[{defer:true},ok('fresh')];const data=vi.fn(),error=vi.fn(),stop=listenToSafeJobs({},data,error);await vi.advanceTimersByTimeAsync(1);expect(h.calls).toHaveLength(1);
 stop.retry();await vi.advanceTimersByTimeAsync(1);expect(h.calls).toHaveLength(1);
 // The SDK gives up on the slow call (8s timeout): the queued retry runs at once.
 h.release(fail());await vi.advanceTimersByTimeAsync(1);expect(h.calls).toHaveLength(2);expect(data).toHaveBeenCalledWith([{id:'fresh'}]);expect(error).toHaveBeenCalledTimes(1);
 await vi.advanceTimersByTimeAsync(5000);expect(h.calls).toHaveLength(2);stop()});

it.each([25,100,500,1000])("two readers share concurrent pages for %i visits without retaining completed responses", async size => {
  vi.useFakeTimers();
  const pages = Array.from({length: size / 25}, (_, i) => ({
    jobs: Array.from({length: 25}, (_row, j) => ({id: String(i*25 + j)})),
    nextCursor: (i+1)*25 < size ? {createdAt:"date",id:String(i)} : null,
    limited: (i+1)*25 < size,
  }));
  h.pages = [...pages, ...pages];
  const data = vi.fn(), error = vi.fn();
  const a = listenToSafeJobs({}, data, error);
  const b = listenToSafeJobs({}, data, error);
  await vi.advanceTimersByTimeAsync(1);
  expect(h.calls).toHaveLength(size / 25);
  expect(data).toHaveBeenCalledTimes(2);
  expect(data.mock.calls[0]![0]).toHaveLength(size);
  a();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(h.calls).toHaveLength(2 * size / 25);
  expect(data).toHaveBeenCalledTimes(3);
  expect(error).not.toHaveBeenCalled();
  b();
});
it("never combines different vehicle filters or an old session after re-login", async () => {
  vi.useFakeTimers();
  h.pages = [ok("first"),ok("second"),ok("after")];
  const stale = vi.fn(), current = vi.fn();
  const a = listenToSafeJobs({vehicleId:"one"},stale,vi.fn());
  const b = listenToSafeJobs({vehicleId:"two"},stale,vi.fn());
  priceCache.setScope(null,null);
  priceCache.setScope("owner","tenant");
  const c = listenToSafeJobs({vehicleId:"one"},current,vi.fn());
  await vi.advanceTimersByTimeAsync(1);
  expect(h.calls).toHaveLength(3);
  expect(stale).not.toHaveBeenCalled();
  expect(current).toHaveBeenCalledWith([{id:"after"}]);
  a(); b(); c();
});
it("stops an alternating cursor cycle without publishing partial history", async () => {
  vi.useFakeTimers();
  h.pages = ["a","b","a"].map(id => ({jobs:[{id}],limited:true,nextCursor:{createdAt:"date",id}}));
  const data = vi.fn(), error = vi.fn();
  const stop = listenToSafeJobs({},data,error);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(h.calls).toHaveLength(3);
  expect(data).not.toHaveBeenCalled();
  expect(error).toHaveBeenCalledOnce();
  stop();
});
it("skips healthy polls while the browser is hidden and refreshes on return", async () => {
  vi.useFakeTimers();
  const browser = {visibilityState:"visible",addEventListener:vi.fn(),removeEventListener:vi.fn()};
  vi.stubGlobal("document",browser);
  h.pages = [ok("first"),ok("after")];
  const stop = listenToSafeJobs({},vi.fn(),vi.fn());
  await vi.advanceTimersByTimeAsync(1);
  browser.visibilityState = "hidden";
  await vi.advanceTimersByTimeAsync(120_000);
  expect(h.calls).toHaveLength(1);
  browser.visibilityState = "visible";
  browser.addEventListener.mock.calls[0]![1]();
  await vi.advanceTimersByTimeAsync(1);
  expect(h.calls).toHaveLength(2);
  stop();
});
