import React from 'react';
import type {MenuService} from './model';
import {presentationTitle,presentationSummary} from '../../lib/service-presentation';
import {choiceMediaURLs,brandLogoURL} from '../../lib/choice-media-web';
import {media as appMedia} from './assets';
import {cardIdentity,displayBrand} from './display-labels';
export function ServiceChoiceCard({service:s,price,compareAllowed,compared,selected,actionLabel,actionText,care,contextFamily,onDetails,onCompare,onAction}:{service:MenuService;price:string;compareAllowed:boolean;compared:boolean;selected:boolean;actionLabel:string;actionText:string;care?:string|undefined;contextFamily?:string|undefined;onDetails:()=>void;onCompare:()=>void;onAction:()=>void}){
 const media=choiceMediaURLs(s.id);
 const mark=media?.logo?{logo:media.logo,background:media.background,brand:media.brand}:brandLogoURL(s.brand??null);
 // One image pattern: the product shot when there is one, else the brand logo in the same frame.
 const sideLogo=!media?.product&&mark?mark:null;
 const brand=displayBrand(s);
 const title=contextFamily?cardIdentity(s,contextFamily).title:presentationTitle(s);
 // Brand sits above the product name, so the name drops a repeated brand prefix.
 const eyebrow=brand!=='AutoDeck'&&title.toLowerCase()!==brand.toLowerCase()?brand:'';
 const shownTitle=eyebrow&&title.toLowerCase().startsWith(brand.toLowerCase()+' ')?title.slice(brand.length+1):title;
 return <article className={'service-row choice-card'+(media?.product||sideLogo?' choice-has-image':'')+(s.customerMenu.family==='Window tint'?' choice-tint':'')} data-service-id={s.id}>
 <div className="choice-content"><div className="choice-top">{media?.product?<div className="choice-side-media"><img className="choice-product" src={media.product} alt={s.name+' product'}/></div>:sideLogo?<div className="choice-side-media choice-side-logo" style={{background:sideLogo.background}}><img className="choice-product" src={sideLogo.logo} alt={sideLogo.brand+' logo'}/></div>:null}<div className="choice-copy">{eyebrow?<span className="choice-eyebrow">{eyebrow}</span>:null}<h3 data-original-name={s.name}>{shownTitle}</h3><p>{presentationSummary(s)}</p>{care?<p className="choice-care">{care}</p>:null}</div><button className="choice-details" aria-label={'Details for '+s.name} title={'Details for '+s.name} onClick={()=>onDetails()}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/></svg></button></div>
 <div className="choice-bottom"><div className="choice-actions">{sideLogo?null:mark?<span className="choice-brand" style={{background:mark.background}}><img src={mark.logo} alt={mark.brand+' logo'}/></span>:<span className="choice-brand choice-ad" aria-label="AutoDeck standard service"><img className="ad-day" src={appMedia.adDay} alt="AD logo"/><img className="ad-night" src={appMedia.adNight} alt="AD logo"/></span>}{compareAllowed?<button className={'secondary '+(compared?'is-on':'')} aria-label={'Compare '+s.name} aria-pressed={compared} onClick={()=>onCompare()}>Compare</button>:null}<button className={'cart-row-action '+(selected?'is-on':'')} aria-label={actionLabel} aria-pressed={selected} onClick={()=>onAction()}>{actionText}</button></div><strong className="choice-price">{price}</strong></div></div></article>;
}
