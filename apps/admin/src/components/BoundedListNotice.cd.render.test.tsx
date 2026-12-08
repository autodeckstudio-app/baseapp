import React from 'react';import {act,create} from 'react-test-renderer';import{expect,it}from'vitest';import{BoundedListNotice}from'./BoundedListNotice';
const text=(n:any):string=>typeof n==='string'?n:(n.children??[]).map(text).join('');
it('end of list: only a Load older button, no developer wording',async()=>{
 for(const kind of ['bookings','payments']as const){
  let r:any;await act(async()=>{r=create(<BoundedListNotice kind={kind} limit={300} onMore={()=>{}}/>)});
  const value=text(r.root).replace(/\s+/g,' ').trim();expect(value).toBe(`Load older ${kind}`);expect(value).not.toContain('loaded');await act(async()=>r.unmount());
  await act(async()=>{r=create(<BoundedListNotice kind={kind} limit={300}/>)});expect(r.toJSON()).toBeNull();await act(async()=>r.unmount());
 }
});
