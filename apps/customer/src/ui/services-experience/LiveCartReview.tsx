import {presentationTitle} from '../../lib/service-presentation';
import React,{useEffect,useMemo,useState} from 'react';
import {previewSelectionPrice} from '../../lib/selection-price-preview';
import {useExperienceRuntime} from './runtime';
import {displayName,serviceCaption} from './display-labels';
import type {MenuService} from './model';
import {router} from 'expo-router';
import {requireSignIn} from '../../lib/require-sign-in';
import {GUEST_SELECTION_SCOPE} from '../../lib/booking-selection';
const money=(paisa:number)=>'₹'+(paisa/100).toLocaleString('en-IN');
export function LiveCartReview({onClose,onDetails}:{onClose:()=>void;onDetails:(service:MenuService)=>void}){
 const runtime=useExperienceRuntime(),{cart,pricingVehicle:car}=runtime;
 const {selected,priced:fixed,checks,invalidSelection,scopeIssue}=cart.state;
 // A signed-out visitor: prices are the public starting prices; booking starts with sign-in.
 const guest=runtime.selection.scope===GUEST_SELECTION_SCOPE;
 const key=JSON.stringify([runtime.selection.scope,cart.ids,car.category,fixed]);
 const [review,setReview]=useState<{key:string;total:number;minutes:number}|null>(null),[error,setError]=useState<string|null>(null),[attempt,setAttempt]=useState(0);
 useEffect(()=>{setReview(null);setError(null);if(!fixed.length||invalidSelection||scopeIssue||!car.category)return;let alive=true;void previewSelectionPrice(fixed,car.category).then(result=>{if(alive&&Number.isSafeInteger(result.total)&&result.total>=0)setReview({key,...result});else if(alive)setError('A current price could not be confirmed.')}).catch(()=>{if(alive)setError('The selected work needs review. Check the services or try again before choosing a time.')});return()=>{alive=false}},[key,attempt]);
 const priced=!fixed.length||review?.key===key;
 // A repair in the cart makes it one visit: pick a day, free check, one total to approve. No online slot or payment.
 const visit=checks.length>0;const isCheck=(id:string)=>checks.some(s=>s.id===id);
 const canBook=!!cart.ids.length&&!invalidSelection&&!scopeIssue&&!!car.category&&priced;
 return <div className="live-cart"><p className="mini-label">Nothing is booked or charged yet.</p><div className="cart-list">{cart.ids.map(id=>{const service=runtime.services.find(s=>s.id===id);return <article className="cart-review-row" key={id} data-service-id={id}><div>{service?<><h3><button className="text-btn" onClick={()=>onDetails(service)} data-original-name={service.name}>{presentationTitle(service)}</button></h3><p className="choice-description">{serviceCaption(service)}</p></>:<strong>Service no longer available</strong>}</div>{service?<strong>{isCheck(id)?'Free check':runtime.price(service)}</strong>:null}<button className="cart-remove" onClick={()=>cart.remove(id)} aria-label={'Remove from cart '+(service?.name||'unavailable service')}>Remove</button></article>})}</div>
 {!cart.ids.length?<p>Your cart is empty. Choose services to start a visit.</p>:null}
 {invalidSelection?<p role="alert">A selected service is no longer available. Remove it before continuing.</p>:scopeIssue?<p role="alert">{scopeIssue}</p>:null}
 {!!cart.ids.length&&!invalidSelection&&!scopeIssue? guest?<><p>Sign in to book. Your cart stays as it is, and you can add your car to see its exact price.</p><button className="primary" onClick={()=>requireSignIn(router)}>Sign in to book</button></>: !car.category?<><p>Choose a saved car with its car type before pricing and selecting a time.</p><button className="secondary" onClick={()=>{onClose();runtime.onChooseCar()}}>Choose your car</button></>:priced?<>{review?<div className="cart-total"><span>{visit?'Price today':'Service subtotal'}</span><strong>{money(review.total)}</strong></div>:null}{visit?<p>{fixed.length?'We check the repair for free, then send you one total. Work starts after you approve it.':'We check the car for free, then send you the price. Work starts after you approve it.'}</p>:null}</>:<p role="status">{error||'Checking the selected service price…'}{error?<button className="text-btn" onClick={()=>setAttempt(n=>n+1)}>Try again</button>:null}</p>:null}
 <div className="modal-actions">{canBook?<button className="primary" onClick={()=>{if(!canBook)return;if(visit)runtime.onCoordinate(cart.ids);else runtime.onBookSelection(cart.ids)}}>{visit?'Choose a day':'Proceed'}</button>:null}{scopeIssue?<button className="secondary" onClick={()=>runtime.onHelp(selected.map(s=>s.name).join(' + '))}>Ask the studio</button>:null}<button className="secondary" onClick={onClose}>Continue browsing</button></div></div>;
}

/** The cart as a short list: name, price and Remove on one line, then the total and one dark button. */
const C='.services-experience .live-cart ';
export const liveCartCSS=[
 C+'.cart-list{border:1px solid var(--line);border-radius:16px;background:var(--panel);padding:0 12px;margin:8px 0 0}',C+'.cart-review-row:last-child{border-bottom:0}',
 C+'.cart-review-row{display:flex;align-items:center;gap:12px;padding:8px 0;margin:0;border:0;border-bottom:1px solid var(--line);border-radius:0;background:transparent}',
 C+'.cart-review-row h3{margin:0;line-height:20px}',C+'.cart-review-row>div{flex:1;width:auto;min-width:0}',
 C+'.cart-review-row h3 .text-btn{display:block;width:100%;min-height:0;padding:0;font-size:15px;line-height:20px;font-weight:600;color:var(--ink);text-align:left}',
 C+'.cart-review-row .choice-description{margin:0;font-size:13px;line-height:18px;color:var(--muted)}',
 C+'.cart-review-row strong{margin:0;font-size:14px;color:var(--ink)}',C+'.cart-remove{min-width:44px;font-size:13px;padding:0}',
 C+'.cart-total{padding:12px 0;align-items:center;font-size:14px}',C+'p{font-size:13px;line-height:18px}',
 C+'.modal-actions{display:flex;align-items:center;gap:12px;margin:0;padding:0}',
 C+'.primary{flex:1;min-height:44px;border:0;border-radius:22px;background:var(--ink)!important;color:var(--bg);font-size:14px;font-weight:600}',C+'.primary:before,'+C+'.secondary:before{display:none}',
 C+'.secondary{flex:none;min-height:44px;padding:0 8px;border:0;background:transparent;font-size:14px;font-weight:600;color:var(--ink)}',
].join('');
