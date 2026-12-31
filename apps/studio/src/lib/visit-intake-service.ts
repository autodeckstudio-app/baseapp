import {httpsCallable} from 'firebase/functions';
import { parseStaffVisitIntakePage, parseVisitIntakeHistory, parseVisitIntakeRead, type VisitIntakeCursor } from '@autodeck/core';
import {functions} from './firebase';
export async function readVisitIntakePage(input:{studioId:string}|null,cursor?:VisitIntakeCursor){
 const{data}=await httpsCallable<unknown,unknown>(functions,input?'getStaffWalkinVisitIntakes':'getMyWalkinVisitIntakes',{timeout:15000})({...input,...(cursor?{cursor}:{})});return parseStaffVisitIntakePage(data);
}
export async function prepareVisitIntake(input:{operationId:string;customerId:string;vehicleId:string;studioId:string;serviceIds:string[];notes?:string}){
 const{data}=await httpsCallable<typeof input,unknown>(functions,'prepareWalkinVisitIntake',{timeout:30000})(input);return parseVisitIntakeRead(data);
}
export async function readVisitIntakeHistory(input:{studioId:string;customerId:string}){
 const{data}=await httpsCallable<typeof input,unknown>(functions,'getVisitIntakeHistory',{timeout:15000})(input);return parseVisitIntakeHistory(data);
}
