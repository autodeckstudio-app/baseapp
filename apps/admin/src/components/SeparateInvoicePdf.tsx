"use client";
import{useAdminAuth}from'../lib/auth-context';import{useSeparateInvoicePdf}from'../lib/use-separate-invoice-pdf';
export function SeparateInvoicePdf({jobId,kind}:{jobId:string;kind:'retained'|'cancellation'}){const{user,claims}=useAdminAuth(),scope=user&&claims&&['admin'].includes(claims.role)?JSON.stringify([user.uid,claims.tenantId,claims.role]):null,p=useSeparateInvoicePdf(jobId,kind,scope);return<div><button className="of-btn" disabled={p.disabled} onClick={()=>void p.press()}>{p.label}</button>{p.error?<div className="of-soft">{p.error}</div>:null}</div>}
