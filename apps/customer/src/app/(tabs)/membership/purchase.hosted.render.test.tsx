vi.mock("react-native",async()=>({...await vi.importActual<any>("react-native"),Modal:({visible,children}:any)=>visible?children:null}));
import React from "react";
import {it,expect,vi,beforeEach} from "vitest";
import {create,act,type ReactTestRenderer} from "react-test-renderer";
const h=vi.hoisted(()=>({snapshot:null as null|((s:unknown)=>void),owner:"canonical-profile",jobs:[] as any[],key:0,memberOwner:null as any,member:null as null|((s:unknown[])=>void),browser:vi.fn(async()=>({type:"opened"})),unsub:vi.fn(),purchase:vi.fn(async()=>({membershipId:"m",paymentId:"p",paymentUrl:"https://pay.example"}))}));
vi.mock("firebase/functions",()=>({httpsCallable:vi.fn()}));
vi.mock("firebase/firestore",()=>({doc:vi.fn((_db,_collection,id)=>id),getDoc:async(id:string)=>({exists:()=>true,data:()=>({id:"plan",name:"Gold",tier:"gold",priceInPaise:id==='old'?45000:90000,includedWashes:3,freePickups:0})}),onSnapshot:(_r:unknown,cb:(s:unknown)=>void)=>{h.snapshot=cb;return h.unsub;}}));
vi.mock("expo-web-browser",()=>({openBrowserAsync:()=>h.browser()}));
vi.mock("../../../lib/firebase",()=>({db:{},functions:{}}));
vi.mock("../../../hooks/useAuth",()=>({useAuth:()=>({status:"ready",customerDocId:h.owner,user:{uid:"auth-different"},claims:{tenantId:"t"}})}));
vi.mock("../../../lib/membership-service",()=>({purchaseMembership:(...args:any[])=>(h.purchase as any)(...args),upgradeMembership:vi.fn(),generateIdempotencyKey:()=>`key-${++h.key}`}));
vi.mock("../../../lib/home-service",()=>({listenToMyMemberships:(_t:unknown,_u:unknown,cb:(s:unknown[])=>void)=>{h.memberOwner=_u;h.member=cb;cb([]);return()=>{};},listenToMyJobs:(_t:unknown,_u:unknown,cb:(s:unknown[])=>void)=>{cb(h.jobs);return()=>{};}}));
vi.mock("../../../ui/kit",()=>({Screen:({children,header,dock}:any)=><section>{header}{children}{dock}</section>,Notice:({title,body,action}:any)=><article>{title}{body}{action}</article>,ButtonRow:({children}:any)=><div>{children}</div>,Button:({label,onPress,busy,disabled}:any)=><button onClick={onPress} data-busy={!!busy} disabled={!!(disabled||busy)}>{label}</button>,Field:({value,onChangeText}:any)=><input value={value} onChange={onChangeText as any}/>,Loading:()=>null,Kicker:({children}:any)=><span>{children}</span>,Pane:({children}:any)=><div>{children}</div>,Row:()=>null,T:({children}:any)=><span>{children}</span>,InformationFacts:({items}:any)=><div>{JSON.stringify(items)}</div>,rupees:(n:number)=>String(n)}));
vi.mock("../../../ui/Dock",()=>{const b=(a:any)=>a?<button onClick={a.onPress} data-busy={!!a.busy} disabled={!!(a.disabled||a.busy)}>{a.label}</button>:null;return {DOCK_ROOM: 152, STEP_ROOM: 92,Dock:({main,other,note}:any)=><footer>{note}{b(other)}{b(main)}</footer>};});
import {__params} from "../../../../test/stubs/expo-router";
import Screen from "./purchase";
beforeEach(()=>{__params.current={planId:"plan"};vi.clearAllMocks();});
it("mounted web membership uses hosted tab, browser-open is not success, server membership listener alone unlocks",async()=>{
 let tree!:ReactTestRenderer;await act(async()=>{tree=create(<Screen/>);});
 expect(h.memberOwner).toBe("canonical-profile");const button=tree.root.findAllByType("button").find(b=>String(b.props.children).includes("Pay online"));expect(button).toBeTruthy();
 let pending:unknown;await act(async()=>{pending=button!.props.onClick();await Promise.resolve();});
 expect(h.browser).toHaveBeenCalledTimes(1);expect(JSON.stringify(tree.toJSON())).not.toContain("Membership active");
 await act(async()=>{h.snapshot?.({exists:()=>true,data:()=>({status:"completed"})});await pending;});
 expect(JSON.stringify(tree.toJSON())).not.toContain("Membership active");
 await act(async()=>{h.member?.([{id:"m",planId:"plan",tier:"gold",status:"active"}]);});expect(JSON.stringify(tree.toJSON())).toContain("Membership active");await act(async()=>tree.unmount());
});

it("mounted purchase singleflight and former plan result cannot open payment or overwrite new plan",async()=>{
 let resolve:any;h.purchase.mockImplementationOnce(()=>new Promise(r=>resolve=r));let tree!:ReactTestRenderer;await act(async()=>{tree=create(<Screen/>)});const pay=()=>tree.root.findAllByType("button").find(b=>String(b.props.children).includes("Pay online"))!;
 await act(async()=>{pay().props.onClick();pay().props.onClick()});expect(h.purchase).toHaveBeenCalledTimes(1);__params.current={planId:"other"};await act(async()=>tree.update(<Screen/>));await act(async()=>resolve({membershipId:"old",paymentId:"p",paymentUrl:"https://pay.example"}));expect(h.browser).not.toHaveBeenCalled();expect(JSON.stringify(tree.toJSON())).not.toContain("Payment pending");await act(async()=>tree.unmount());
});

it('actual plan and canonical account changes rotate purchase intent keys while retries keep one key',async()=>{h.owner='canonical-profile';h.purchase.mockResolvedValue({membershipId:'m',paymentId:'p',paymentUrl:'https://pay.example'});let tree!:ReactTestRenderer;await act(async()=>{tree=create(<Screen/>)});const cash=()=>tree.root.findAllByType('button').find(b=>String(b.props.children).includes('At studio'))!;const pay=()=>tree.root.findAllByType('button').find(b=>String(b.props.children).includes('Pay online'))!;
 h.purchase.mockRejectedValueOnce(Error('retry'));await act(async()=>pay().props.onClick());const key=(h.purchase.mock.calls[0]as any)[2];h.purchase.mockRejectedValueOnce(Error('retry'));await act(async()=>pay().props.onClick());expect((h.purchase.mock.calls[1]as any)[2]).toBe(key);__params.current={planId:'other'};await act(async()=>tree.update(<Screen/>));h.purchase.mockRejectedValueOnce(Error('retry'));await act(async()=>pay().props.onClick());const next=(h.purchase.mock.calls[2]as any)[2];expect(next).not.toBe(key);h.owner='other-profile';await act(async()=>tree.update(<Screen/>));h.purchase.mockRejectedValueOnce(Error('retry'));await act(async()=>pay().props.onClick());expect((h.purchase.mock.calls[3]as any)[2]).not.toBe(next);await act(async()=>tree.unmount())});

for(const method of ['cash','razorpay_payment_link'] as const)it(`only the selected membership action spins: ${method}`,async()=>{
 h.owner='canonical-profile';let reject!:(e:Error)=>void;h.purchase.mockImplementationOnce(()=>new Promise((_r,j)=>{reject=j}));let tree!:ReactTestRenderer;await act(async()=>{tree=create(<Screen/>)});
 const button=(label:string)=>tree.root.findAllByType('button').find(b=>b.props.children===label)!;
 const chosen=method==='cash'?'At studio':'Pay online',sibling=method==='cash'?'Pay online':'At studio';
 await act(async()=>{button(chosen).props.onClick();button(chosen).props.onClick()});
 expect(h.purchase).toHaveBeenCalledTimes(1);expect(button(chosen).props['data-busy']).toBe(true);expect(button(sibling).props['data-busy']).toBe(false);expect(button(chosen).props.disabled).toBe(true);expect(button(sibling).props.disabled).toBe(true);
 await act(async()=>reject(Error('sample retry')));expect(button(chosen).props['data-busy']).toBe(false);expect(button(sibling).props.disabled).toBe(false);await act(async()=>tree.unmount());
});

it('upgrade keeps the tapped payment button visible and never spins the parent Upgrade action',async()=>{h.owner='canonical-profile';const service=await import('../../../lib/membership-service');let reject!:(e:Error)=>void;vi.mocked(service.upgradeMembership).mockImplementationOnce(()=>new Promise((_r,j)=>reject=j));let tree!:ReactTestRenderer;await act(async()=>{tree=create(<Screen/>)});await act(async()=>h.member?.([{id:'active',planId:'old',tier:'Silver',status:'active',washesUsed:1,pickupsUsed:0}]));const button=(label:string)=>tree.root.findAllByType('button').find(b=>b.props.children===label)!;await act(async()=>button('Upgrade').props.onClick());await act(async()=>button('At studio').props.onClick());expect(button('Upgrade').props['data-busy']).toBe(false);expect(button('At studio').props['data-busy']).toBe(true);expect(button('Pay online').props['data-busy']).toBe(false);expect(button('Pay online').props.disabled).toBe(true);await act(async()=>reject(Error('sample upgrade failure')));expect(button('At studio').props['data-busy']).toBe(false);await act(async()=>tree.unmount())});

it("today's paid wash comes off the price, and the server is told which wash and what was shown",async()=>{
 h.owner='canonical-profile';h.purchase.mockResolvedValue({membershipId:'m',paymentId:'p',paymentUrl:'https://pay.example'});const now=new Date().toISOString();
 h.jobs=[{id:'today',status:'DELIVERED',paymentStatus:'paid',sealedAt:now,createdAt:now,statusHistory:[],serviceId:'svc-wash-regular',totalAmount:60000,priceBreakdown:{basePrice:60000,scopeAdjustment:0,addOns:[],subtotal:60000,membershipDiscount:null,tax:0,taxRatePercent:0,pickupFee:0,dropFee:0,total:60000}}];
 let tree!:ReactTestRenderer;await act(async()=>{tree=create(<Screen/>)});
 const text=JSON.stringify(tree.toJSON());expect(text).toContain("Today's wash counts");expect(text).toContain('2 more washes wait for you');
 await act(async()=>tree.root.findAllByType('button').find(b=>String(b.props.children).includes('At studio'))!.props.onClick());
 expect((h.purchase.mock.calls[0]as any)[4]).toEqual({countWash:{jobId:'today',toPayPaise:30000}});h.jobs=[];await act(async()=>tree.unmount());
});
it("a friend's code is asked only from someone new, and a wrong one cannot be sent",async()=>{
 h.owner='canonical-profile';let tree!:ReactTestRenderer;await act(async()=>{tree=create(<Screen/>)});
 const field=()=>tree.root.findAllByType('input')[0];expect(field()).toBeTruthy();
 await act(async()=>field()!.props.onChange('NOPE'));expect(tree.root.findAllByType('button').filter(b=>b.props.disabled)).toHaveLength(2);
 await act(async()=>field()!.props.onChange('ad2k7qx'));await act(async()=>tree.root.findAllByType('button').find(b=>String(b.props.children).includes('At studio'))!.props.onClick());
 expect((h.purchase.mock.calls[0]as any)[4]).toEqual({friendCode:'AD2K7QX'});await act(async()=>tree.unmount());
 h.jobs=[{id:'old',status:'DELIVERED',paymentStatus:'paid',sealedAt:'2026-01-02T06:00:00Z',createdAt:'2026-01-02T06:00:00Z',statusHistory:[],serviceId:'x',totalAmount:1}];
 await act(async()=>{tree=create(<Screen/>)});expect(field()).toBeUndefined();h.jobs=[];await act(async()=>tree.unmount());
});
