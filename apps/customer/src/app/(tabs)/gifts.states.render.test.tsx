// referral-register reaches the Firebase client at import; these screens only need its hook to be inert here.
vi.mock('../../ui/OffersNow',()=>({OffersNow:'OffersNow'}));vi.mock('../../ui/Dock',()=>import('../../../test/stubs/dock'));vi.mock("../../lib/referral-register",()=>({useRegisterReferralCode:()=>undefined}));
vi.mock('../../ui/GiftHelp',()=>({GiftHelp:'GiftHelp'}));
import React from'react';import{it,expect,vi}from'vitest';import{create,act}from'react-test-renderer';
const h=vi.hoisted(()=>({list:vi.fn(),claim:vi.fn(),pending:vi.fn(),fetch:vi.fn(),renders:[] as string[],owner:'one'}));
vi.mock('../../hooks/useAuth',()=>({useAuth:()=>({status:'ready',claims:{tenantId:'t'},user:{uid:h.owner}})}));vi.mock('../../lib/gift',()=>({GIFT_LIVE:true,GIFT_SERVICE_ROUTE:'service',GIFT_STATE_LABEL:{unused:'Unused'},setPendingGiftCode:h.pending}));vi.mock('../../lib/gift-service',()=>({listMyGifts:()=>h.list(),claimGift:(c:string)=>h.claim(c),fetchGiftCode:(id:string)=>h.fetch(id),startGiftPurchase:vi.fn(),requestGiftPaymentLink:vi.fn()}));vi.mock('../../lib/razorpay-checkout',()=>({checkoutSupported:false,payOnline:vi.fn()}));vi.mock('../../lib/native-gift-availability',()=>({NATIVE_GIFT_PAYMENT_ENABLED:false}));vi.mock('../../ui/GiftCard',()=>({GiftCard:'GiftCard'}));vi.mock('../../ui/kit',()=>({...Object.fromEntries(['Button','Field','T'].map(k=>[k,k])),Screen:({children,header,dock,...p}:any)=>{h.renders.push(JSON.stringify(children,(key,value)=>key==='_owner'?undefined:value));return React.createElement('Screen',p,header,children,dock)},Notice:({action,...p}:any)=>React.createElement('Notice',p,action)}));import{control,words}from'../../../test/stubs/find';import Page from'./gifts';
/** The code box opens from its row, or is already open when a link brought a code. */
const codeField=async(r:any)=>{const row=control(r,'Enter');if(row)await act(async()=>row.props.onPress());return r.root.findByType('Field')};
const typeCode=async(r:any,v:string)=>{const f=await codeField(r);await act(async()=>f.props.onChangeText(v))};
it('distinguishes failed and empty gifts, retries, normalizes a mocked claim and refreshes without purchase',async()=>{h.owner='states';h.list.mockReset().mockRejectedValueOnce(Error('offline')).mockResolvedValue({gifts:[],offer:null});h.claim.mockResolvedValue({id:'fixture',expiresAt:'2026-12-01'});let r:any;await act(async()=>{r=create(<Page/>)});expect(r.root.findAll((n:any)=>typeof n.props.title==='string').map((n:any)=>n.props.title)).toContain('Could not load gifts');await act(async()=>r.root.findAllByType('Button').find((n:any)=>n.props.label==='Retry').props.onPress());expect(r.root.findAll((n:any)=>typeof n.props.title==='string').map((n:any)=>n.props.title)).not.toContain('Could not load gifts');await typeCode(r,' gw-abcd-2345 ');await act(async()=>r.root.findAllByType('Button').find((n:any)=>n.props.label==='Use this code').props.onPress());expect(h.claim).toHaveBeenCalledWith('GWABCD2345');expect(words(r.toJSON())).toContain('Gift added');expect(h.list).toHaveBeenCalledTimes(3);await act(async()=>r.unmount())});
it('old load does not replace the next owner list',async()=>{h.owner='old';let finish:any;h.list.mockReset().mockImplementationOnce(()=>new Promise(r=>finish=r)).mockResolvedValue({gifts:[],offer:null});let r:any;await act(async()=>{r=create(<Page/>)});h.owner='new';await act(async()=>r.update(<Page/>));await act(async()=>finish({gifts:[{id:'old',state:'unused',tail:'PRIVATE',expiresAt:'2026-12-01'}],offer:null}));expect(words(r.toJSON())).not.toContain('PRIVATE');await act(async()=>r.unmount())});

it('synchronously masks already-visible bought gifts, claim receipt and code on owner change; pending open cannot reappear',async()=>{
 h.owner='privacy-old';h.renders=[];h.pending.mockClear();h.list.mockReset().mockResolvedValue({gifts:[{id:'PRIVATE-BOUGHT',state:'unused',tail:'PRIV',expiresAt:'2026-12-01'}],offer:null});h.claim.mockResolvedValue({id:'PRIVATE-CLAIM',expiresAt:'2026-12-01'});h.fetch.mockResolvedValue({code:'PRIVATE-CODE',expiresAt:'2026-12-01'});
 let r:any;await act(async()=>{r=create(<Page/>)});
 const b=(name:string)=>r.root.findAllByType('Button').find((n:any)=>n.props.label===name);
 await typeCode(r,'GWABCD2345');await act(async()=>b('Use this code').props.onPress());
 const row=()=>control(r,'Code')!;
 await act(async()=>row().props.onPress());expect(words(r.toJSON())).toContain('PRIVATE-CODE');expect(words(r.toJSON())).toContain('Your gift is ready');
 let finish:any;h.fetch.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));await act(async()=>row().props.onPress());
 h.list.mockResolvedValue({gifts:[],offer:null});h.renders=[];h.owner='privacy-new';await act(async()=>r.update(<Page/>));
 expect(h.renders.join(' ')).not.toContain('PRIVATE');expect(h.renders.join(' ')).not.toContain('Your gift is ready');
 await act(async()=>finish({code:'PRIVATE-LATE',expiresAt:'2026-12-01'}));expect(words(r.toJSON())).not.toContain('PRIVATE');expect(words(r.toJSON())).not.toContain('Your gift is ready');
 await act(async()=>r.unmount());
});

it('old claim completion cannot stop the new owner selected-action spinner',async()=>{
 h.owner='spinner-old';h.list.mockReset().mockResolvedValue({gifts:[],offer:null});const finishes:((value:any)=>void)[]=[];h.claim.mockReset().mockImplementation(()=>new Promise(resolve=>finishes.push(resolve)));let r:any;await act(async()=>{r=create(<Page/>)});
 const button=()=>r.root.findAllByType('Button').find((n:any)=>n.props.label==='Use this code');
 await typeCode(r,'GWABCD2345');await act(async()=>button().props.onPress());
 await act(async()=>{h.owner='spinner-new';r.update(<Page/>)});
 await typeCode(r,'GWABCD2346');await act(async()=>button().props.onPress());expect(button().props.busy).toBe(true);
 await act(async()=>finishes[0]!({id:'old',expiresAt:'2026-12-01'}));expect(button().props.busy).toBe(true);
 await act(async()=>finishes[1]!({id:'new',expiresAt:'2026-12-01'}));expect(button().props.busy).toBe(false);await act(async()=>r.unmount());
});
