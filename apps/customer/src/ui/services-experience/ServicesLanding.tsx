import React from 'react';
import {Asset} from 'expo-asset';
import {media} from './assets';
import detailing from '../../../assets/imagery/category/detailing.jpg';
import paint from '../../../assets/imagery/category/paint-protection.jpg';
import garage from '../../../assets/imagery/category/garage.jpg';
import modifications from '../../../assets/imagery/category/modifications.jpg';
const uri=(source:string|number)=>typeof source==='string'?source:Asset.fromModule(source).uri;
const scenes={washing:media.washing,detailing:uri(detailing),paint:uri(paint),garage:uri(garage),modifications:uri(modifications)};
import type {Home} from "./model";

const categoryTabs:[Home|null,string][]=[[null,'All'],['washing','Wash & care'],['paint','Paint protection'],['detailing','Detailing'],['garage','Garage'],['modifications','Modifications']];
export function ServiceCategoryTabs({selected,onBrowse}:{selected:Home|null;onBrowse:(home:Home|null)=>void}){
 return <nav className="service-area-shortcuts" aria-label="Service areas">{categoryTabs.map(([home,label])=><button type="button" key={home??'all'} aria-current={selected===home?'page':undefined} onClick={()=>onBrowse(home)}>{label}</button>)}</nav>;
}
/** Photo-led entry only. All routes continue through the existing catalogue flow. */
export function ServicesLanding({onBrowse}:{onBrowse:(home:Home)=>void}){
 const tile=(home:Home,title:string,kind:string)=><button type="button" className={'service-scene '+kind} onClick={()=>onBrowse(home)} aria-label={'Browse '+title}><img src={scenes[home as keyof typeof scenes]} alt=""/><span className="service-scene-shade"/><span className="service-scene-copy">{kind==='service-scene-hero'?<small>MOST BOOKED</small>:null}<strong>{title}</strong></span></button>;
 return <div className="services-editorial"><div className="service-scene-grid">{tile('washing','Wash & care','service-scene-hero')}{tile('paint','Paint protection','service-scene-half')}{tile('detailing','Detailing','service-scene-half')}{tile('garage','Garage','service-scene-half')}{tile('modifications','Modifications','service-scene-half')}</div><p className="service-scene-note">Service illustrations</p></div>;
}
export const servicesLandingCSS=`
.services-experience .root-screen{max-width:1280px;margin:0 auto;padding:0 20px 30px}
.services-experience .service-area-shortcuts{display:flex;flex-wrap:nowrap;gap:22px;align-items:center;margin:0 0 20px;min-height:44px;font-size:13px;max-width:100%;overflow-x:auto;overflow-y:hidden;touch-action:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch;white-space:nowrap;scrollbar-width:none}.services-experience .service-area-shortcuts::-webkit-scrollbar{display:none}.services-experience .service-area-shortcuts>*{flex-shrink:0}.services-experience .category-tabs-wrap{position:sticky;top:0;z-index:5;max-width:1280px;margin:0 auto;padding:0 20px;background:var(--bg)}
.services-experience .service-area-shortcuts{margin:0}
.services-experience .page-heading{align-items:center;flex-wrap:nowrap}
.services-experience .page-heading h1{margin:0;flex:1 1 auto;min-width:0;font-size:clamp(21px,5.6vw,30px);line-height:1.15}
.services-experience .page-heading .search-field{margin:0;flex:0 0 clamp(128px,34vw,300px)}
.services-experience .page-heading .search-field input{min-height:44px;padding:10px 14px 10px 36px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%23888' stroke-width='2' viewBox='0 0 24 24'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.5-3.5'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:13px center}
.services-experience .search-results{max-width:1280px;margin:0 auto;padding:0 20px 24px}
.services-experience .facts-title{font-size:13px;line-height:18px;font-weight:650;margin:14px 0 6px;color:var(--ink)}.services-experience .service-area-shortcuts button[aria-current="page"]{color:var(--ink);font-weight:650;border-bottom:2px solid var(--accent)}
.services-experience .service-area-shortcuts>span{align-self:stretch;display:flex;align-items:center;position:relative;color:var(--ink)}
.services-experience .service-area-shortcuts>span:after{content:'';position:absolute;height:2px;bottom:0;left:0;right:0;background:var(--accent)}
.services-experience .service-area-shortcuts button{padding:0;min-height:44px;border:0;background:transparent;color:var(--muted);font:inherit}
.services-experience .service-scene-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;perspective:1200px}
.services-experience .service-scene{position:relative;display:block;overflow:hidden;isolation:isolate;width:100%;border-radius:18px;border:1px solid var(--line);padding:0;background:var(--panel);text-align:left;box-shadow:var(--card-shadow);color:white;transform:translateZ(0);animation:service-scene-arrive .65s cubic-bezier(.2,.8,.2,1) both}
.services-experience .service-scene img{display:block;width:100%;height:100%;object-fit:cover;transition:transform .7s cubic-bezier(.2,.7,.3,1);filter:brightness(.91)}
.services-experience .service-scene-shade{position:absolute;inset:0;background:linear-gradient(180deg,transparent 30%,rgba(5,10,15,.16) 54%,rgba(5,10,15,.94));pointer-events:none}
.services-experience .service-scene-copy{position:absolute;left:16px;right:14px;bottom:17px;z-index:1;display:grid;gap:8px}
.services-experience .service-scene-copy strong{font-size:15px;line-height:1.25;font-weight:650;letter-spacing:-.2px;color:#fff}
.services-experience .service-scene-copy small{font-size:10px;letter-spacing:1.7px;color:#e2d0af}
.services-experience .service-scene-hero{grid-column:1/-1;height:300px;border-radius:25px}
.services-experience .service-scene-hero img{animation:service-photo-settle 7s ease-out both}
@keyframes service-photo-settle{from{transform:scale(1.065)}to{transform:scale(1)}}
.services-experience .service-scene-hero .service-scene-copy strong{font-size:25px}
.services-experience .service-scene-half{height:160px;animation-delay:.06s}
.services-experience .service-scene-half:nth-child(odd){animation-delay:.11s}
.services-experience .service-scene-note{font-size:10px;line-height:1.4;color:var(--muted);margin:14px 0 0}
.services-experience .service-scene:focus-visible{outline:2px solid var(--accent);outline-offset:4px}
@media(hover:hover){.services-experience .service-scene:hover img{transform:scale(1.035)}.services-experience .service-scene:hover{border-color:var(--accent)}}
@keyframes service-scene-arrive{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
@media(min-width:760px){.services-experience .service-scene-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.services-experience .service-scene-hero{grid-column:1/3;grid-row:1/3;height:420px}.services-experience .service-scene-half{height:204px}}
@media(prefers-reduced-motion:reduce){.services-experience .service-scene{animation:none}.services-experience .service-scene img{transition:none;animation:none}.services-experience .service-scene:hover img{transform:none}}
`;
