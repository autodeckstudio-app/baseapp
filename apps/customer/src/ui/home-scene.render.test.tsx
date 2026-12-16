import React from 'react';
import { it, expect, vi } from 'vitest';
import { create, act } from 'react-test-renderer';
import { Pressable, ScrollView, Text, View } from 'react-native';
vi.mock('react-native',async()=>({...await vi.importActual<any>('react-native'),Image:'Image'}));
vi.mock('../lib/imagery',()=>({detailingImage:4,serviceImagery:{washing:1,ceramic:2,ppf:5,garage:6,modifications:7},sceneImagery:{heroHome:3},vehicleImagery:{}}));
vi.mock('./Drift',()=>({KenBurns:'KenBurns',Rise:({children}:any)=>children}));
vi.mock('./CarThumb',()=>({CarThumb:'CarThumb'}));
vi.mock('./CategoryCarImage',()=>({CategoryCarImage:'CategoryCarImage'}));
vi.mock('./SideDrawer',()=>({SideDrawer:'SideDrawer'}));
vi.mock('./CampaignSlot',()=>({CampaignSlot:'CampaignSlot'}));
import { HomeView, type HomeViewProps } from './HomeView';
import { homeServiceTarget } from '../lib/home-service-navigation';
const noop=()=>{};
const base=():HomeViewProps=>({greeting:'Good afternoon',initial:'S',unread:2,cars:[{id:'car-a',title:'Sample car',plate:'SAMPLE',category:'sedan'}],services:[{id:'w',category:'washing',name:'Regular wash',price:'500'},{id:'c',category:'ceramic',name:'Ceramic coating',price:'Quote on request'},{id:'g',category:'garage',name:'Battery check',price:'500'},{id:'i',category:'inspection',name:'Inspection',price:'500'}],reminders:[],live:null,progress:null,membership:null,studio:{address:'HIDDEN',hours:'HOURS',openText:'OPEN'},onAvatar:noop,onSearch:noop,onBell:noop,onAllServices:noop,onCategory:noop,onService:noop,onCar:noop,onAddCar:noop,onGarage:noop,onReminders:noop,onBook:noop,onStudio:noop,onMembership:noop,onVisits:noop,onShare:noop});
const button=(r:any,label:string)=>r.root.findAllByType(Pressable).find((x:any)=>x.props.accessibilityLabel===label);
const tap=async(r:any,label:string)=>{const b=button(r,label);expect(b,label).toBeTruthy();await act(async()=>b.props.onPress())};
it('all five approved service areas use matching connected category choices, never a fabricated service',async()=>{
 const category=vi.fn(),service=vi.fn();let r:any;const p=base();p.onCategory=category;p.onService=service;await act(async()=>{r=create(<HomeView {...p}/>)});
 for(const title of ['Wash & care','Protection','Detailing','Garage','Modifications'])await tap(r,title);
 expect(category.mock.calls.map(x=>x[0])).toEqual(['washing','paint','detailing','garage','modifications']);expect(service).not.toHaveBeenCalled();await act(async()=>r.unmount());
});
it.each(['Needs your OK','Payment due','Live now','Next visit'])('one priority event owns the dock over reminders and rebook: %s',async(kicker)=>{
 const go=vi.fn(),reminder=vi.fn(),need=vi.fn(),rebook=vi.fn();let r:any;const p=base();p.live={kicker,title:'EVENT TITLE',detail:'EVENT DETAIL',onPress:go,ready:kicker==='Live now'?'FUTURE READY':null};p.reminders=[{title:'Insurance',detail:'Expired paper',chip:'Expired',danger:true}];p.need={title:'Wash due',detail:'Due',onPress:need};p.rebook={serviceName:'Old wash',onPress:rebook};p.onReminders=reminder;
 await act(async()=>{r=create(<HomeView {...p}/>)});const text=JSON.stringify(r.toJSON());expect(text).toContain('EVENT TITLE');expect(text).not.toContain('Expired paper');expect(text).not.toContain('Old wash');await tap(r,kicker==='Needs your OK'?'Review':kicker==='Live now'?'Track':'View');expect(go).toHaveBeenCalledOnce();expect(reminder).not.toHaveBeenCalled();expect(need).not.toHaveBeenCalled();expect(rebook).not.toHaveBeenCalled();expect(r.root.findAllByType(View).filter((x:any)=>x.props.testID==='home-state-dock')).toHaveLength(1);await act(async()=>r.unmount());
});

it('idle reminders lead the dock, and the car pager changes the canonical car',async()=>{
 let r:any;const p=base(),reminder=vi.fn();p.onReminders=reminder;p.onSelectCar=vi.fn();p.cars.push({id:'car-b',title:'Other car',plate:'OTHER'});p.reminders=[{title:'Insurance',detail:'Paper detail',chip:'Expired',danger:true}];
 await act(async()=>{r=create(<HomeView {...p}/>)});await tap(r,'Take a look');expect(reminder).toHaveBeenCalledOnce();
 await tap(r,'Car 1 of 2. Show the next car');expect(p.onSelectCar).toHaveBeenCalledWith('car-b');
 const hero=button(r,'Open Sample car');await act(async()=>hero.props.onAccessibilityAction({nativeEvent:{actionName:'decrement'}}));expect(p.onSelectCar).toHaveBeenLastCalledWith('car-b');await act(async()=>r.unmount());
});
it('with no car, one add action and no book button',async()=>{let r:any;const p=base(),add=vi.fn();p.onAddCar=add;p.book={label:'Book a wash',onPress:noop};await act(async()=>{r=create(<HomeView {...p} cars={[]}/>)});expect(r.root.findAllByType(Pressable).filter((x:any)=>x.props.accessibilityLabel==='Add a car')).toHaveLength(1);expect(button(r,'Book a wash')).toBeUndefined();await tap(r,'Add a car');expect(add).toHaveBeenCalledOnce();await act(async()=>r.unmount())});
it('header, car, book, Club, studio and extras each call their own action',async()=>{
 let r:any;const p=base(),calls:string[]=[];p.onAvatar=()=>calls.push('you');p.onBell=()=>calls.push('bell');p.onCar=c=>calls.push(c.id);p.book={label:'Book a wash \u00b7 \u20b9900',onPress:()=>calls.push('book')};p.onMembership=()=>calls.push('club');p.onStudio=()=>calls.push('studio');p.onAllServices=()=>calls.push('services');p.onGift=()=>calls.push('gift');p.onBuyCar=()=>calls.push('cars');
 await act(async()=>{r=create(<HomeView {...p}/>)});
 for(const t of ['Your account','Notifications, 2 unread','Open Sample car','Book a wash \u00b7 \u20b9900','Explore the Club','All services','Gift a wash','Buy or sell a car'])await tap(r,t);
 expect(calls).toEqual(['you','bell','car-a','book','club','services','gift','cars']);
 const studio=r.root.findAllByType(Pressable).find((x:any)=>x.props.accessibilityLabel?.startsWith('The studio,'));await act(async()=>studio.props.onPress());expect(calls.at(-1)).toBe('studio');await act(async()=>r.unmount());
});
it('an active plan shows washes left and Use a wash; no plan shows the Club invitation',async()=>{let r:any;const p=base(),use=vi.fn();p.club={left:4,total:6,detail:'until 22 Dec',tier:'Gold'};p.onUseWash=use;await act(async()=>{r=create(<HomeView {...p}/>)});const text=JSON.stringify(r.toJSON());expect(text).toContain('Gold');expect(text).toContain('until 22 Dec');await tap(r,'Use a wash');expect(use).toHaveBeenCalledOnce();expect(button(r,'View plan')).toBeTruthy();await act(async()=>r.update(<HomeView {...p} club={null}/>));expect(button(r,'Use a wash')).toBeUndefined();expect(button(r,'Explore the Club')).toBeTruthy();await act(async()=>r.unmount())});
it('care rings, story and reviews show only when their records exist',async()=>{let r:any;const p=base();await act(async()=>{r=create(<HomeView {...p}/>)});for(const id of ['home-care','home-week','home-reviews'])expect(r.root.findAllByProps({testID:id})).toHaveLength(0);const play=vi.fn();
 await act(async()=>r.update(<HomeView {...p} care={[{key:'shine',label:'Shine',value:.2,detail:'Washed 24 days ago',tone:'accent'}]} week={{title:'New at the studio today',sub:'2 stories',image:null,onPress:play}} reviews={{average:4.8,count:12,recent:[{rating:5,comment:'Came back better than new',date:'2026-12-01'}]}}/>));
 const text=JSON.stringify(r.toJSON());expect(text).toContain('Washed 24 days ago');expect(text).toContain('Came back better than new');expect(text).toContain('4.8 of 5');await tap(r,'Play New at the studio today');expect(play).toHaveBeenCalledOnce();await act(async()=>r.unmount())});
it('services rail shows the lowest real price per home and never a quote as a price',async()=>{let r:any;const p=base();p.services=[{id:'a',category:'washing',name:'A',price:'\u20b9900'},{id:'b',category:'washing',name:'B',price:'From \u20b9600'},{id:'c',category:'ppf',name:'C',price:'Quote on request'}];await act(async()=>{r=create(<HomeView {...p}/>)});const text=JSON.stringify(r.toJSON());expect(text).toContain('from \u20b9600');expect(text).not.toContain('Quote on request');await act(async()=>r.unmount())});
