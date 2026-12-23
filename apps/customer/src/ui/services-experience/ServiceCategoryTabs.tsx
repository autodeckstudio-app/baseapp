import React from 'react';
import type {Home} from './model';

const categoryTabs:[Home,string][]=[['washing','Wash & care'],['paint','Protection'],['detailing','Detailing'],['garage','Garage'],['modifications','Modifications']];
export function ServiceCategoryTabs({selected,onBrowse}:{selected:Home;onBrowse:(home:Home)=>void}){
 return <nav className="service-area-shortcuts" aria-label="Service areas">{categoryTabs.map(([home,label])=><button type="button" key={home} aria-current={selected===home?'page':undefined} onClick={()=>onBrowse(home)}>{label}</button>)}</nav>;
}
export const categoryTabsCSS=`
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
`;
