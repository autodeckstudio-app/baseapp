import React from'react';import{act,create}from'react-test-renderer';import{it,expect,vi,afterEach}from'vitest';
const h=vi.hoisted(()=>({owner:'u1',reads:[]as any[]}));
vi.mock('../hooks/useAuth',()=>({useAuth:()=>({status:'ready',claims:{tenantId:'t'},user:{uid:h.owner}})}));
vi.mock('../hooks/useForegroundRefresh',()=>({useForegroundRefresh:()=>{},useForegroundNow:()=>Date.parse('2026-11-14T05:00:00Z')}));
vi.mock('expo-router',()=>({useLocalSearchParams:()=>({}),useRouter:()=>({push:()=>{},back:()=>{},replace:()=>{}})}));vi.mock('react-native',()=>({View:'View',Pressable:'Pressable',Text:'Text',Platform:{OS:'android'},Linking:{openURL:()=>{}}}));vi.mock('@autodeck/ui/theme',()=>({space:{line:10}}));vi.mock('@autodeck/ui/native',()=>({useExperienceTheme:()=>({colors:{},name:'dark'})}));vi.mock('../ui/NavIcon',()=>({NavIcon:'NavIcon'}));vi.mock('./i18n',()=>({useLang:()=>({t:(s:string)=>s})}));vi.mock('./booking-service',()=>({getStudioInfo:()=>new Promise(resolve=>h.reads.push(resolve))}));vi.mock('../ui/kit',()=>({PageHeader:'PageHeader',Field:'Field',Kicker:'Kicker',Notice:'Notice',Pane:'Pane',Row:'Row',Screen:({header,children}:any)=>[header,children],SectionTitle:'SectionTitle',T:'T'}));vi.mock('../ui/stage',()=>({HeadRow:'HeadRow'}));vi.mock('../ui/floor',()=>({Panel:'Panel',PanelRow:'PanelRow',Section:'Section',panelBox:{}}));vi.mock('./glass-pane',()=>({glassPane:()=>({})}));vi.mock('../ui/StudioContactDetails',()=>({StudioContactDetails:'StudioContactDetails'}));
import Help from'../app/(tabs)/help';let r:any;
afterEach(async()=>{await act(async()=>r?.unmount());h.owner='u1';h.reads=[]});
it('actual Help uses config timezone and holidays; account switch cannot show prior owner hours',async()=>{
 const head=()=>r.root.findByType('HeadRow');await act(async()=>{r=create(<Help/>)});expect(r.root.findByType('StudioContactDetails').props.hours).toBe('Opening hours unavailable');
 const hours=Array.from({length:7},(_,dayOfWeek)=>({dayOfWeek,open:'10:00',close:'21:00',closed:false}));
 await act(async()=>h.reads[0]({timezone:'Asia/Kolkata',holidays:['2026-11-14'],operatingHours:hours}));expect(head().props.sub).toContain('Closed now');expect(r.root.findByType('StudioContactDetails').props.hours).toContain('10 am');
 h.owner='u2';await act(async()=>r.update(<Help/>));expect(head().props.sub).not.toContain('now');expect(r.root.findByType('StudioContactDetails').props.hours).toBe('Opening hours unavailable');
 await act(async()=>h.reads[0]({timezone:'Asia/Kolkata',holidays:[],operatingHours:hours}));expect(head().props.sub).not.toContain('now');
 await act(async()=>h.reads[1]({holidays:[],operatingHours:hours}));expect(head().props.sub).not.toContain('now');
});
