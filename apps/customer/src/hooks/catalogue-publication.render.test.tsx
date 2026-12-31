import React from'react';import{vi,it,expect}from'vitest';import{act,create}from'react-test-renderer';
const h=vi.hoisted(()=>({callback:null as any,stop:vi.fn(),invalidate:vi.fn(),auth:{status:'ready',user:{uid:'u'},claims:{tenantId:'automodz'}}as any}));
vi.mock('./useAuth',()=>({useAuth:()=>h.auth}));vi.mock('../lib/firebase',()=>({db:{}}));vi.mock('../lib/catalogue-service',()=>({invalidateCatalogueDisplayReads:h.invalidate}));vi.mock('firebase/firestore',()=>({doc:(_db:any,...p:any[])=>p.join('/'),onSnapshot:(_ref:any,_options:any,callback:any)=>{h.callback=callback;return h.stop}}));
import{useCataloguePublication}from'./useCataloguePublication';
it('push invalidates the whole display before refreshing, ignores cache snapshots, cleans up by scope',async()=>{const changed=vi.fn();function C(){useCataloguePublication(changed);return null}let r:any;await act(async()=>{r=create(<C/>)});await act(async()=>h.callback({metadata:{fromCache:true},exists:()=>true,data:()=>({publishId:'p1'})}));expect(changed).not.toHaveBeenCalled();await act(async()=>h.callback({metadata:{fromCache:false},exists:()=>true,data:()=>({publishId:'p1'})}));expect(h.invalidate).toHaveBeenCalledOnce();expect(changed).toHaveBeenCalledOnce();expect(h.invalidate.mock.invocationCallOrder[0]).toBeLessThan(changed.mock.invocationCallOrder[0]!);await act(async()=>h.callback({metadata:{fromCache:false},exists:()=>true,data:()=>({publishId:'p1'})}));expect(changed).toHaveBeenCalledOnce();h.auth={status:'unauthenticated'};await act(async()=>r.update(<C/>));expect(h.stop).toHaveBeenCalledOnce();await act(async()=>r.unmount())});

it("fans one publication out to mounted screens without repeating invalidation", async () => {
  h.auth = { status: "ready", user: { uid: "u" }, claims: { tenantId: "automodz" } };
  h.invalidate.mockClear();
  h.stop.mockClear();
  const changed = vi.fn();
  function Consumer() { useCataloguePublication(changed); return null; }
  const group = (count: number) => <>{Array.from({ length: count }, (_, i) => <Consumer key={i} />)}</>;
  let r!: ReturnType<typeof create>;
  await act(async () => { r = create(group(25)); });
  const publish = h.callback;
  const signal = (publishId: string) => ({ metadata: { fromCache: false }, exists: () => true, data: () => ({ publishId }) });
  await act(async () => publish(signal("one")));
  expect(h.invalidate).toHaveBeenCalledTimes(1);
  expect(changed).toHaveBeenCalledTimes(25);
  await act(async () => r.update(group(1)));
  expect(h.stop).not.toHaveBeenCalled();
  await act(async () => publish(signal("two")));
  expect(changed).toHaveBeenCalledTimes(26);
  await act(async () => r.unmount());
  expect(h.stop).toHaveBeenCalledTimes(1);
  await act(async () => publish(signal("late")));
  expect(h.invalidate).toHaveBeenCalledTimes(2);
});
