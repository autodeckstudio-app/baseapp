import React from 'react';
import {presentationTitle} from '../../lib/service-presentation';
import {visitTime,type TierPick,type MenuService} from './model';

/** Three options side by side. The middle one is the studio's suggestion, so it is marked and raised. */
export function TierPicks({title,picks,price,selected,actionText,onAction,onDetails}:{title:string;picks:TierPick[];price:(s:MenuService)=>string;selected:(s:MenuService)=>boolean;actionText:(s:MenuService)=>string;onAction:(s:MenuService)=>void;onDetails:(s:MenuService)=>void}){
 if(picks.length<3)return null;
 return <section className="tier-picks" aria-label={title}>
  <h2 className="tier-title">{title}</h2>
  <div className="tier-row">{picks.map(({tier,service:s},i)=>{
   const on=selected(s),time=visitTime(s);
   return <article key={s.id} className={'tier-card'+(tier==='Recommended'?' tier-pick':'')+(on?' tier-on':'')} data-service-id={s.id} style={{animationDelay:`${i*60}ms`}}>
    <span className="tier-label">{tier==='Recommended'?'Our pick':tier}</span>
    <button className="tier-name" onClick={()=>onDetails(s)} aria-label={'Details for '+s.name}>{presentationTitle(s)}</button>
    <strong className="tier-price">{price(s)}</strong>
    {time?<span className="tier-time">{time}</span>:null}
    <button className={tier==='Recommended'?'primary':'secondary'} aria-pressed={on} aria-label={actionText(s)+' '+s.name} onClick={()=>onAction(s)}>{on?'Added':actionText(s)}</button>
   </article>;})}</div>
 </section>;
}

export const tierPicksCSS=`
.services-experience .tier-picks{margin:0 0 20px}
.services-experience .tier-title{font-size:17px;margin:0 0 10px}
.services-experience .tier-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;align-items:stretch}
.services-experience .tier-card{display:flex;flex-direction:column;gap:6px;min-width:0;padding:12px 10px;border:1px solid var(--line);border-radius:14px;background:var(--raised);animation:tier-in .32s cubic-bezier(.2,.8,.2,1) both;transition:border-color .2s,transform .2s}
.services-experience .tier-card.tier-pick{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent) inset;transform:translateY(-3px)}
.services-experience .tier-card.tier-on{background:var(--soft)}
.services-experience .tier-label{font-size:12px;font-weight:600;color:var(--muted)}
.services-experience .tier-pick .tier-label{color:var(--accent)}
.services-experience .tier-name{padding:0;min-height:44px;text-align:left;font-size:13px;line-height:1.35;font-weight:600;color:var(--ink);overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.services-experience .tier-price{font-size:14px;color:var(--accent);font-weight:600;line-height:1.3}
.services-experience .tier-time{font-size:12px;color:var(--muted)}
.services-experience .tier-card>.primary,.services-experience .tier-card>.secondary{margin-top:auto;width:100%;padding:10px 6px;font-size:12px}
@keyframes tier-in{from{opacity:0;transform:translateY(10px)}to{opacity:1}}
.services-experience .tier-card.tier-pick{animation-name:tier-in-pick}
@keyframes tier-in-pick{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(-3px)}}
.services-experience .need-chips{display:flex;flex-wrap:nowrap;gap:8px;margin:0 -20px 18px;padding:0 20px;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;-webkit-overflow-scrolling:touch}.services-experience .need-chips::-webkit-scrollbar{display:none}.services-experience .need-chips>*{flex-shrink:0;white-space:nowrap}
.services-experience .need-chips button{min-height:44px;padding:10px 14px;border:1px solid var(--line);border-radius:999px;background:var(--raised);font-size:13px;color:var(--ink);transition:border-color .2s,background .2s}
.services-experience .need-chips button:hover{border-color:var(--accent)}
.services-experience .need-title{font-size:15px;margin:0 0 10px;color:var(--muted);font-weight:600}

.services-experience .area-chips{display:flex!important;flex-wrap:nowrap;gap:8px;padding:14px 16px 6px;border:0!important;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.services-experience .area-chips::-webkit-scrollbar{display:none}
/* Consistency audit 15 Dec 2026 (P9): sideways rows fade at the right edge and snap, so a cut-off chip reads as "more". */
.services-experience :is(.need-chips,.area-chips,.service-area-shortcuts){scroll-snap-type:x proximity;-webkit-mask-image:linear-gradient(90deg,black calc(100% - 36px),transparent);mask-image:linear-gradient(90deg,black calc(100% - 36px),transparent);scroll-padding-left:20px}
.services-experience :is(.need-chips,.area-chips,.service-area-shortcuts)>*{scroll-snap-align:start}
.services-experience :is(.need-chips,.area-chips,.service-area-shortcuts)::after{content:"";flex:0 0 28px}
.services-experience .area-chips button{flex:0 0 auto;min-height:44px!important;padding:10px 16px!important;border:1px solid var(--line);border-radius:999px;background:var(--raised)!important;color:var(--ink)!important;font-size:13px!important;white-space:nowrap}
.services-experience .area-chips button[aria-pressed=true]{border-color:var(--accent);background:var(--soft)!important;color:var(--accent)!important;font-weight:600}
.services-experience .area-chips button[aria-pressed=true]:after{display:none}
.services-experience .option-steps button>span.tier-step-pick{color:var(--accent);font-weight:600}
@media(min-width:760px){.services-experience .tier-row{gap:14px}.services-experience .tier-card{padding:16px 14px}.services-experience .tier-name{font-size:15px}.services-experience .tier-price{font-size:17px}}
@media(prefers-reduced-motion:reduce){.services-experience .tier-card{animation:none;transition:none}}
`;
