"use client";
import {useAdminAuth}from'../lib/auth-context';
import {Sec}from'../experience/office-kit';
/** Private office aid, no submitted customer data and no promised response deadline. */
export function ComplaintLogPanel(){const{user,claims}=useAdminAuth();if(!user||!['admin'].includes(claims?.role??''))return null;return <Sec title="Complaint log"><div className="of-answer"><p className="of-soft">Shalin is the selected complaint contact. Use the existing studio contact channels. Record each complaint, owner and next follow-up in the private office log. No response deadline is promised here.</p><a className="of-btn" href="/templates/office-complaint-log.csv" download>Download blank complaint log</a><p className="of-soft">Keep the completed log private in the office. This blank template does not send a complaint or store customer details online.</p></div></Sec>}
