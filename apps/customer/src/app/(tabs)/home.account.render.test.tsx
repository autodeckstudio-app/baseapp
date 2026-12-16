// referral-register reaches the Firebase client at import; these screens only need its hook to be inert here.
vi.mock("../../lib/referral-register",()=>({useRegisterReferralCode:()=>undefined}));
vi.mock('../../hooks/useCataloguePublication',()=>({useCataloguePublication:(cb:any)=>{h.publication=cb;return 0}}));
import React from'react';import{it,expect,vi}from'vitest';import{act,create}from'react-test-renderer';const h=vi.hoisted(()=>({auth:{status:'ready',customerDocId:'profile-old',claims:{tenantId:'t'},user:{uid:'auth-old',displayName:'Test'}},publication:null as any,stories:vi.fn(async()=>[]as any[]),cars:vi.fn(async()=>[]as any[]),info:vi.fn(async()=>({})),listeners:[]as any[],bookings:[]as any[],catalogue:vi.fn(async()=>[]as any[]),offers:vi.fn(async()=>[]as any[])}));vi.mock('../../hooks/useAuth',()=>({useAuth:()=>h.auth}));vi.mock('../../hooks/useCustomerHome',()=>({useCustomerHome:()=>({model:{heroState:'idle',customer:{firstName:'Test'},activeVehicle:{id:'same-car',make:'Test',model:'Car'},otherVehicles:[],primaryAction:{kind:'book',label:'Book'}},bookings:[],error:null,refresh:vi.fn()})}));vi.mock('../../lib/vehicle-size',()=>({usePricingVehicle:()=>({category:null}),useVehiclePrices:()=>({}),servicePriceText:()=>null}));vi.mock('../../lib/imagery',()=>({sceneImagery:{},serviceImagery:{}}));vi.mock('../../lib/review-service',()=>({getServiceReviews:async()=>({average:null,count:0,recent:[]})}));vi.mock('../../lib/catalogue-service',()=>({getServiceCatalogue:()=>h.catalogue()}));vi.mock('../../lib/booking-service',()=>({getStudioInfo:()=>h.info(),getMyBookings:(id:any,t:any)=>new Promise(r=>h.bookings.push({id,t,r}))}));vi.mock('../../lib/notification-service',()=>({listenToMyNotifications:(t:any,id:any,fn:any)=>{h.listeners.push({kind:'notifications',t,id,fn});return()=>{}}}));vi.mock('../../lib/job-service',()=>({listenToJobsForVehicle:(car:any,t:any,id:any,fn:any)=>{h.listeners.push({kind:'jobs',car,t,id,fn});return()=>{}}}));vi.mock('../../lib/paper-service',()=>({daysUntil:()=>1,listenToVehiclePapers:(car:any,t:any,id:any,fn:any)=>{h.listeners.push({kind:'papers',car,t,id,fn});return()=>{}}}));vi.mock('../../lib/warranty-service',()=>({listenToVehicleWarranties:(car:any,t:any,id:any,fn:any)=>{h.listeners.push({kind:'warranties',car,t,id,fn});return()=>{}}}));vi.mock('../../lib/story-service',()=>({getStories:()=>h.stories(),groupStories:()=>[]}));vi.mock('../../lib/carsale-service',()=>({getCarListings:()=>h.cars()}));vi.mock('../../lib/offer-service',()=>({getOffers:()=>h.offers(),offerToCampaign:()=>null}));vi.mock('../../ui/HomeView',()=>({HomeView:'HomeView'}));vi.mock('../../ui/RateCard',()=>({RateCard:'RateCard'}));vi.mock('../../ui/StoryViewer',()=>({StoryViewer:'StoryViewer'}));vi.mock('../../ui/StoryCircles',()=>({StoryCircles:'StoryCircles'}));vi.mock('../../ui/kit',()=>({HeroImage:'HeroImage',Button:'Button',Chip:'Chip',Kicker:'Kicker',Notice:'Notice',Pane:'Pane',Plate:'Plate',Row:'Row',Screen:'Screen',Skeleton:'Skeleton',T:'T',rupees:String}));vi.mock('@autodeck/ui',()=>({formatDateShort:(x:any)=>x}));import Home from'./index';
it('rebinds Home private sources on same-car account switch and blocks old callbacks',async()=>{let r:any;await act(async()=>{r=create(<Home/>)});const old=h.listeners.slice();expect(old).toHaveLength(4);await act(async()=>old.find(x=>x.kind==='notifications').fn([{readAt:null}]));expect(r.root.findByType('HomeView').props.unread).toBe(1);h.auth={...h.auth,customerDocId:'profile-next',user:{uid:'auth-next',displayName:'Next'}};await act(async()=>r.update(<Home/>));expect(h.bookings).toHaveLength(0);const latest=h.listeners.slice(4);expect(latest).toHaveLength(4);expect(latest.find(x=>x.kind==='notifications').id).toBe('auth-next');expect(latest.filter(x=>x.kind!=='notifications').every(x=>x.id==='profile-next')).toBe(true);await act(async()=>{old.find(x=>x.kind==='notifications').fn([{readAt:null},{readAt:null}]);old.find(x=>x.kind==='papers').fn([{kind:'puc',expiresOn:'2099-01-01'}]);old.find(x=>x.kind==='warranties').fn([{warrantyLabel:'PRIVATE',endDate:'2099-01-01'}]);});expect(r.root.findByType('HomeView').props.unread).toBe(0);expect(r.root.findByType('HomeView').props.reminders).toEqual([]);await act(async()=>r.unmount())});

it('public discovery failure is surfaced and an older account response cannot replace the current catalogue',async()=>{
 h.auth={...h.auth,customerDocId:'public-before',user:{uid:'public-before',displayName:'Before'}};let oldResolve:any;h.catalogue.mockImplementationOnce(()=>new Promise(r=>oldResolve=r));h.offers.mockResolvedValue([]);let r:any;
 await act(async()=>{r=create(<Home/>)});
 h.auth={...h.auth,customerDocId:'public-after',user:{uid:'public-after',displayName:'After'}};h.catalogue.mockResolvedValue([{id:'new-service',name:'New service',category:'washing'}]);h.offers.mockRejectedValue(new Error('offline'));
 await act(async()=>r.update(<Home/>));let p=r.root.findByType('HomeView').props;expect(p.services.map((s:any)=>s.id)).toEqual(['new-service']);expect(p.banner.props.children[0].props.title).toBe('Some studio details could not refresh');
 await act(async()=>oldResolve([{id:'PRIVATE-OLD',name:'Private old',category:'washing'}]));p=r.root.findByType('HomeView').props;expect(p.services.map((s:any)=>s.id)).toEqual(['new-service']);await act(async()=>r.unmount());h.catalogue.mockResolvedValue([]);h.offers.mockResolvedValue([]);
});


it('catalogue publication only refetches catalogue and does not cancel unrelated in-flight discovery',async()=>{
 h.auth={...h.auth,customerDocId:'discovery',user:{uid:'discovery',displayName:'Test'}};
 for(const f of [h.catalogue,h.stories,h.offers,h.cars,h.info])f.mockClear();
 let resolveStories:any;h.stories.mockImplementationOnce(()=>new Promise(r=>resolveStories=r));
 h.catalogue.mockResolvedValue([{id:'first',name:'First',category:'washing'}]);let r:any;await act(async()=>{r=create(<Home/>)});
 expect(h.catalogue).toHaveBeenCalledTimes(1);h.catalogue.mockResolvedValue([{id:'published',name:'Published',category:'washing'}]);
 await act(async()=>h.publication());expect(h.catalogue).toHaveBeenCalledTimes(2);
 for(const f of [h.stories,h.offers,h.cars,h.info])expect(f).toHaveBeenCalledTimes(1);
 await act(async()=>resolveStories([]));expect(r.root.findByType('HomeView').props.services.map((s:any)=>s.id)).toEqual(['published']);
 await act(async()=>r.unmount());
});

it('publication failure preserves same-owner catalogue with notice, retry refreshes all, and stale publication cannot replace newer response',async()=>{
 h.auth={...h.auth,customerDocId:'publish-race',user:{uid:'publish-race',displayName:'Test'}};h.stories.mockResolvedValue([]);h.catalogue.mockResolvedValue([{id:'start',name:'Start',category:'washing'}]);let r:any;await act(async()=>{r=create(<Home/>)});
 let oldResolve:any;h.catalogue.mockImplementationOnce(()=>new Promise(done=>oldResolve=done));await act(async()=>h.publication());h.catalogue.mockResolvedValue([{id:'latest',name:'Latest',category:'washing'}]);await act(async()=>h.publication());await act(async()=>oldResolve([{id:'stale',name:'Stale',category:'washing'}]));
 expect(r.root.findByType('HomeView').props.services.map((s:any)=>s.id)).toEqual(['latest']);
 h.catalogue.mockRejectedValueOnce(Error('offline'));await act(async()=>h.publication());let p=r.root.findByType('HomeView').props;expect(p.services.map((s:any)=>s.id)).toEqual(['latest']);expect(p.banner.props.children[0].props.title).toBe('Some studio details could not refresh');
 const counts=[h.catalogue,h.stories,h.offers,h.cars,h.info].map(f=>f.mock.calls.length);h.catalogue.mockResolvedValue([{id:'retry',name:'Retry',category:'washing'}]);await act(async()=>p.banner.props.children[0].props.action.props.onPress());
 [h.catalogue,h.stories,h.offers,h.cars,h.info].forEach((f,i)=>expect(f.mock.calls.length).toBe(counts[i]!+1));expect(r.root.findByType('HomeView').props.services.map((s:any)=>s.id)).toEqual(['retry']);await act(async()=>r.unmount());
});

it('renders studio hours and stories before a slower car listing settles',async()=>{
 h.auth={...h.auth,customerDocId:'progressive',user:{uid:'progressive',displayName:'Test'}};
 let resolveCars:any,resolveStories:any;h.cars.mockImplementationOnce(()=>new Promise(r=>resolveCars=r));h.stories.mockImplementationOnce(()=>new Promise(r=>resolveStories=r));
 h.info.mockResolvedValueOnce({operatingHours:[{day:2,open:'09:00',close:'18:00'}]} as any);let r:any;await act(async()=>{r=create(<Home/>)});
 let p=r.root.findByType('HomeView').props;expect(p.studio.hours).not.toBe('Opening hours unavailable');expect(p.carsList).toEqual([]);
 await act(async()=>resolveStories([{id:'quick-story',hidden:false,pinned:false,createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+86400000).toISOString(),mediaType:'image',url:'https://example.test/story.jpg'}]));
 p=r.root.findByType('HomeView').props;expect(p.week?.sub).toBe('1 story');expect(p.carsList).toEqual([]);
 await act(async()=>resolveCars([{id:'late-car',status:'live',source:'studio',photoUrls:['https://example.test/car.jpg']}]));expect(r.root.findByType('HomeView').props.carsList.map((c:any)=>c.id)).toEqual(['late-car']);await act(async()=>r.unmount());
});

it('keeps fast-source failure visible when another source succeeds and blocks all late old-owner public reads',async()=>{
 h.auth={...h.auth,customerDocId:'old-public',user:{uid:'old-public',displayName:'Old'}};let oldCars:any,oldInfo:any;h.cars.mockImplementationOnce(()=>new Promise(r=>oldCars=r));h.info.mockImplementationOnce(()=>new Promise(r=>oldInfo=r));h.offers.mockRejectedValueOnce(Error('offline'));let r:any;await act(async()=>{r=create(<Home/>)});
 expect(r.root.findByType('HomeView').props.banner.props.children[0].props.title).toBe('Some studio details could not refresh');
 h.auth={...h.auth,customerDocId:'new-public',user:{uid:'new-public',displayName:'New'}};h.info.mockResolvedValue({});h.cars.mockResolvedValue([]);await act(async()=>r.update(<Home/>));
 await act(async()=>{oldCars([{id:'old-car',status:'live',source:'studio',photoUrls:['https://example.test/old.jpg']}]);oldInfo({operatingHours:[{day:2,open:'09:00',close:'18:00'}]});});
 const p=r.root.findByType('HomeView').props;expect(p.carsList).toEqual([]);expect(p.studio.hours).toBe('Opening hours unavailable');expect(p.banner.props.children[0]).toBeNull();await act(async()=>r.unmount());
});
