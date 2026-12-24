import React from 'react';import{act,create,type ReactTestRenderer}from'react-test-renderer';import{describe,it,expect,vi,beforeEach}from'vitest';
const h=vi.hoisted(()=>({push:vi.fn(),navigate:vi.fn(),params:{serviceId:'svc-check'} as any,catalogue:vi.fn(),bookings:vi.fn()}));
vi.mock('../../ui/PageScene',()=>({PageScene:'PageScene',ObjectHeader:'ObjectHeader'}));vi.mock('../../ui/ExploreNext',()=>({ExploreNext:'ExploreNext'}));vi.mock('react-native',()=>({View:(p:any)=>React.createElement('View',p),Pressable:(p:any)=>React.createElement('Pressable',p)}));
vi.mock('expo-router',()=>({useRouter:()=>({push:h.push,navigate:h.navigate}),useLocalSearchParams:()=>h.params,useFocusEffect:(f:any)=>React.useEffect(f,[])}));
vi.mock('@autodeck/ui/native',()=>({useExperienceTheme:()=>({colors:{}})}));
vi.mock('../../hooks/useAuth',()=>({useAuth:()=>({status:'ready',user:{uid:'u'},customerDocId:'c1',claims:{role:'customer',tenantId:'t'}})}));
vi.mock('../../lib/catalogue-service',()=>({getServiceCatalogue:()=>h.catalogue()}));
vi.mock('../../lib/vehicle-size',()=>({servicePriceText:(s:any)=>'₹'+s.price/100}));
vi.mock('../../lib/firebase',()=>({db:{},functions:{},auth:{}}));
vi.mock('../../lib/booking-service',()=>({getMyBookings:()=>h.bookings()}));
vi.mock('../../ui/kit',()=>Object.fromEntries(['Button','Field','Kicker','Loading','Notice','PageHeader','Pane','Row','Screen','SectionTitle','T'].map(n=>[n,(p:any)=>React.createElement(n,p,p.children)])));
import Garage from './repairs';
import Checkup from './checkup';
const svc=(id:string,name:string,extra:any={})=>({id,name,category:'garage',active:true,priceOnRequest:false,price:100000,...extra});
const byType=(r:ReactTestRenderer,t:string)=>r.root.findAll(n=>(n.type as any)===t);
beforeEach(()=>{h.push.mockReset();h.navigate.mockReset();h.catalogue.mockResolvedValue([svc('svc-check','Multi-point inspection'),svc('svc-align','Wheel alignment'),svc('svc-rep','Repairs',{priceOnRequest:true})]);h.bookings.mockResolvedValue([{priceOnRequest:true,quoteStatus:'quoted',status:'CONFIRMED'}]);});
describe('Garage page',()=>{
 it('leads with the check-up, lists fixed prices and counts quotes waiting on the customer',async()=>{
  let r!:ReactTestRenderer;await act(async()=>{r=create(<Garage/>);});
  const main=byType(r,'Button').find(b=>String(b.props.label).startsWith('Book a check-up'))!;
  expect(main).toBeTruthy();
  const rows=byType(r,'Row').map(x=>x.props.title);
  expect(rows).toContain('Wheel alignment');expect(rows).not.toContain('Repairs');expect(rows).toContain('1 quote needs you');
  await act(async()=>{main.props.onPress();});
  expect(h.push).toHaveBeenCalledWith({pathname:'/(tabs)/checkup',params:{serviceId:'svc-check'}});
 });
 it('says so when prices cannot load',async()=>{
  h.catalogue.mockRejectedValue(new Error('offline'));
  let r!:ReactTestRenderer;await act(async()=>{r=create(<Garage/>);});
  expect(byType(r,'Notice')[0]!.props.title).toBe('Garage prices could not load');
 });
});
describe('Check-up',()=>{
 it('sends what the customer picked and wrote to the booking screen',async()=>{
  let r!:ReactTestRenderer;await act(async()=>{r=create(<Checkup/>);});
  const chip=(l:string)=>byType(r,'Pressable').find(p=>p.props.accessibilityLabel===l)!;
  await act(async()=>{chip('Brakes').props.onPress();});
  expect(chip('Brakes').props.accessibilityState).toEqual({checked:true});
  await act(async()=>{byType(r,'Field')[0]!.props.onChangeText('Squeak');});
  await act(async()=>{byType(r,'Button')[0]!.props.onPress();});
  expect(h.push).toHaveBeenCalledWith({pathname:'/(tabs)/book/[serviceId]',params:{serviceId:'svc-check',notes:'Check-up: Brakes. Squeak'}});
 });
});
