import{onCall,HttpsError,type CallableRequest}from'firebase-functions/v2/https';
import{getFirestore}from'firebase-admin/firestore';
import{extractUser,assertRole}from'../../middleware/auth.js';
import{readScopedRetainedTransportList}from'../../lib/visit-retained-transport-batch.js';
import{shouldEnforceAppCheck}from'../../lib/environment.js';
/** What is really left to do on each pickup or drop. The reader only gets their own rows. */
export async function readLocalRetainedTransportList(request:CallableRequest){
 const user=extractUser(request);assertRole(user,'customer','studio','admin');
 return readScopedRetainedTransportList(getFirestore(),user,request.data);
}
export const getRetainedTransportList=onCall({region:'asia-south1',enforceAppCheck:shouldEnforceAppCheck()},readLocalRetainedTransportList);
