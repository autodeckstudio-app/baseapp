"use client";
import{useRetainedTransportOperation}from'../lib/use-retained-transport-operation';
export function RetainedTransportActions({requestId}:{requestId:string}){const o=useRetainedTransportOperation(requestId),selected=o.review?.actions.find(a=>a.action===o.choice);return <div className="of-acts" aria-label="Retained journey actions">
 {o.review?<span>Retained ₹{(o.review.returnSummary.retainedPaise/100).toFixed(2)} · Return review ₹{(o.review.returnSummary.returnPaise/100).toFixed(2)} · Returned ₹{(o.review.returnSummary.returnedPaise/100).toFixed(2)}</span>:null}
 {o.review?.physical.unusedLegs.length?<span>Unused: {o.review.physical.unusedLegs.map(l=>l==='pickup'?'Pickup':'Drop back').join(' · ')}</span>:null}
 {!o.review?<button type="button" className="of-btn" disabled={o.busy} onClick={()=>void o.read()}>Review journey</button>:o.choice?<><span>{selected?.label}?</span><button type="button" className="of-btn of-btn--main" disabled={o.busy} onClick={()=>void o.confirm()}>Confirm {selected?.label.toLowerCase()}</button><button type="button" className="of-btn" disabled={o.busy} onClick={()=>o.choose(null)}>Back</button></>:<><button type="button" className="of-btn" disabled={o.busy} onClick={()=>void o.read()}>Refresh review</button>{o.review.actions.map(a=><div key={a.action}><button type="button" className="of-btn" disabled={o.busy||!a.enabled} onClick={()=>o.choose(a.action)}>{a.label}</button>{a.reason?<span role="status">{a.reason}</span>:null}</div>)}</>}
 {o.message?<span role="status">{o.message}</span>:null}
 </div>}
