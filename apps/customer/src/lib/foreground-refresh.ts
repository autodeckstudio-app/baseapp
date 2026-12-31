/** Event coalescing for read-only foreground refresh. No polling runs in background. */
export function createForegroundRefresh({refresh,now=Date.now,minGapMs=1000}:{refresh:()=>void;now?:()=>number;minGapMs?:number}) {
  let focused=false,foreground=true,disposed=false,last=-Infinity;
  const request=()=>{if(disposed||!focused||!foreground)return;const at=now();if(at-last<minGapMs)return;last=at;refresh();};
  return {
    focus(){focused=true;request();},
    blur(){focused=false;},
    foreground(active:boolean){const resumed=!foreground&&active;foreground=active;if(resumed)request();},
    stale(){request();},
    dispose(){disposed=true;focused=false;},
  };
}

/** A refresh that brings the same answer keeps the old one, so the page is not drawn again for nothing. */
export function sameAnswer<T>(before:T,next:T):T{return JSON.stringify(before)===JSON.stringify(next)?before:next;}

/** How long a public read stays fresh. Content expiry is filtered separately. */
export const PUBLIC_READ_STALE_MS=5*60_000;
export function nextContentBoundary(values:readonly(string|null|undefined)[],now=Date.now()):number|null {
  const future=values.map(v=>v?Date.parse(v):NaN).filter(t=>Number.isFinite(t)&&t>now);
  return future.length?Math.min(...future):null;
}

/** Bound the wait for read-only discovery; late source completion cannot win the race. */
export function withReadDeadline<T>(read:()=>Promise<T>,timeoutMs=15_000):Promise<T>{
 let timer:ReturnType<typeof setTimeout>;
 return Promise.race([Promise.resolve().then(read),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Details could not refresh in time.')),timeoutMs)})]).finally(()=>clearTimeout(timer));
}
