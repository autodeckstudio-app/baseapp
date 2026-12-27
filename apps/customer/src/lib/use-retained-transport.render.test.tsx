import{it,expect,vi}from'vitest';import{createElement}from'react';import{act,create}from'react-test-renderer';
const h=vi.hoisted(()=>({paths:[]as string[],refuse:''}));
vi.mock('./firebase',()=>({db:{},functions:{}}));
vi.mock('firebase/firestore',()=>({doc:(_:unknown,c:string,id:string)=>`${c}/${id}`,onSnapshot:(path:string,next:()=>void,error:(e:{code:string})=>void)=>{h.paths.push(path);if(path.startsWith('customerBookings/')&&h.refuse)error({code:h.refuse});else next();return()=>{}}}));
vi.mock('firebase/functions',()=>({httpsCallable:()=>async()=>({data:{batch:{rows:[{requestId:'b',kind:'legacy'}]},bookings:[{requestId:'b',status:'CONFIRMED'}]}})}));
import{useRetainedTransport}from'./use-retained-transport';
it('the customer watches their own copy of the booking, because the studio record is closed to them',async()=>{let seen:any,tree:any;const Probe=()=>{seen=useRetainedTransport('me',['b']);return null};await act(async()=>{tree=create(createElement(Probe));await new Promise(r=>setTimeout(r,20))});expect(h.paths.sort()).toEqual(['customerBookings/b','pickupRequests/b']);expect(seen.status).toBe('ready');await act(async()=>tree.unmount())});
it.each([['permission-denied','ready'],['unavailable','unavailable']])('a booking read that ends in %s leaves the list %s',async(code,status)=>{h.refuse=code;let seen:any,tree:any;const Probe=()=>{seen=useRetainedTransport('me',['b']);return null};await act(async()=>{tree=create(createElement(Probe));await new Promise(r=>setTimeout(r,20))});expect(seen.status).toBe(status);await act(async()=>tree.unmount());h.refuse=''});
