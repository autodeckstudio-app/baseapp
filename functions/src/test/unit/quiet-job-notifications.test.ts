import {describe,it,expect} from 'vitest';
import {buildNotification} from '../../lib/notification-events.js';
import {visitNotification} from '../../lib/visit-notification.js';
import {fakeFirestore} from './fake-firestore.js';

describe('quiet job-stage notifications',()=>{
 it.each(['PENDING_VEHICLE','STANDBY','VEHICLE_RECEIVED','IN_PROGRESS','QUALITY_CHECK','DELIVERED','CANCELLED',undefined])('%s is app-only without any recipient/data reads',async status=>{
  const noReads={collection:()=>{throw Error('unexpected read')},runTransaction:()=>{throw Error('unexpected transaction')}} as never;
  expect(await buildNotification(noReads,{action:'job.status_advanced',entityId:'j',after:{status}} as never)).toBeNull();
  expect(await visitNotification(noReads,{} as never,String(status),'Car')).toBeNull();
 });
 it('keeps the ready notification and its booking target',async()=>{
  const {db}=fakeFirestore({jobs:{j:{customerId:'c',vehicleId:'v',bookingId:'b',status:'READY_FOR_DELIVERY'}},vehicles:{v:{model:'Nexon'}}});
  expect(await buildNotification(db,{action:'job.status_advanced',entityId:'j',after:{status:'READY_FOR_DELIVERY'}} as never)).toMatchObject({type:'job_completed',userId:'c',entityType:'Booking',entityId:'b'});
 });
 it('a car that came late is told its new ready time, or the day it goes home',async()=>{
  const late={action:'job.status_advanced',entityId:'j',after:{status:'VEHICLE_RECEIVED',readyAt:'2026-12-28T11:30:00.000Z'}} as never;
  const say=async(job:object)=>(await buildNotification(fakeFirestore({jobs:{j:{customerId:'c',vehicleId:'v',bookingId:'b',status:'VEHICLE_RECEIVED',...job}},vehicles:{v:{model:'Nexon'}}}).db,late))?.body;
  expect(await say({})).toMatch(/Nexon will be ready .*28 Dec at 05:00/);
  expect(await say({stay:{days:3,until:'2026-12-30'}})).toMatch(/goes home .*30 Dec/);
 });
 it('a missed visit is told the last day to pick a new time, 60 days on',async()=>{
  const booking={id:'b',customerId:'c',vehicleId:'v',status:'CONFIRMED',scheduledAt:'2026-12-20T06:30:00.000Z',waitingSince:'2026-12-20T15:30:00.000Z',missCount:1};
  const said=await buildNotification(fakeFirestore({bookings:{b:booking},vehicles:{v:{model:'Nexon'}}}).db,{action:'booking.missed',entityId:'b'} as never);
  expect(said).toMatchObject({type:'booking_missed',userId:'c'});
  expect(said?.body).toMatch(/Nexon did not come in on .*20 Dec.*Pick a new time by .*18 Feb/);
 });
 it('keeps unrelated bill notifications',async()=>{
  const {db}=fakeFirestore({invoices:{i:{id:'i',customerId:'c',invoiceNumber:'1',total:100}}});
  expect(await buildNotification(db,{action:'invoice.issued',entityId:'i'} as never)).toMatchObject({type:'invoice_issued'});
 });
});
