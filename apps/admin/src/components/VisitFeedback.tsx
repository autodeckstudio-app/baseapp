'use client';
import{useEffect,useState}from'react';
import{Stars}from'../experience/office-kit';import{useAdminAuth}from'../lib/auth-context';
import{getVisitFeedback,type VisitFeedback as Feedback,type VisitFeedbackTarget}from'../lib/visit-feedback';
export function VisitFeedback({target}:{target:VisitFeedbackTarget}){const{user,claims}=useAdminAuth();const scope=user&&claims&&['admin'].includes(claims.role)?`${user.uid}|${claims.tenantId}|${target.jobId??target.bookingId}`:'';return scope?<ScopedFeedback key={scope} target={target}/>:null;}
function ScopedFeedback({target}:{target:VisitFeedbackTarget}){const[review,setReview]=useState<Feedback|null>(null),[state,setState]=useState<'loading'|'ready'|'error'>('loading'),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let alive=true;setReview(null);setState('loading');void getVisitFeedback(target).then(r=>{if(alive){setReview(r);setState('ready')}}).catch(()=>{if(alive)setState('error')});return()=>{alive=false}},[target.jobId,target.bookingId,attempt]);
 return <VisitFeedbackCard review={review} state={state} onRetry={()=>setAttempt(n=>n+1)}/>;
}
export function VisitFeedbackCard({review,state,onRetry}:{review:Feedback|null;state:'loading'|'ready'|'error';onRetry:()=>void}){return <section className="of-card of-block" aria-label="Customer feedback"><p className="of-label">What they said</p>{state==='loading'?<p role="status">Loading</p>:state==='error'?<><p role="alert">Their rating could not load.</p><button className="of-btn" onClick={onRetry}>Try again</button></>:review?<><Stars n={review.rating}/><p style={{whiteSpace:'pre-wrap'}}>{review.comment||'They wrote nothing.'}</p></>:<p className="of-soft">No rating yet.</p>}</section>}
