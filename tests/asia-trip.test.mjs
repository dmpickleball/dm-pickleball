import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleAsiaTrip} from '../lib/asia-trip.mjs';
process.env.ASIA_2027_SESSION_SECRET='test-secret-for-session-validation-only';
process.env.ASIA_2027_ITINERARY=JSON.stringify({days:[{date:'fixture'}],phases:[]});
const allowed=['test@example.com'];
const oauth=(payload)=>({verifyIdToken:async ({audience})=>{assert.equal(audience,'708565807163-uu8teuc876ufboujut8vhdo34ro27v8s.apps.googleusercontent.com'); return {getPayload:()=>payload}}});
async function invoke(action,{method='GET',cookie='',origin,body}={},client=oauth({email:allowed[0],email_verified:true})){
 let code=200,data,headers={};
 const req={method,headers:{cookie,origin},body};
 const res={setHeader:(k,v)=>{headers[k]=v},status:c=>(code=c,res),json:d=>(data=d,res)};
 await handleAsiaTrip(req,res,action,allowed,client);
 return {code,data,headers};
}
test('private itinerary and photos deny anonymous requests',async()=>{
 assert.equal((await invoke('asia-itinerary')).code,401);
 assert.equal((await invoke('asia-photos')).code,401);
});
test('Google sign-in requires verified authorized email and correct audience',async()=>{
 const body={googleToken:'mock'};const r=await invoke('asia-auth',{method:'POST',body},oauth({email:'other@example.com',email_verified:true}));assert.equal(r.code,403);
 assert.equal((await invoke('asia-auth',{method:'POST',body},oauth({email:allowed[0],email_verified:false}))).code,403);
 assert.equal((await invoke('asia-auth',{method:'POST',body,origin:'https://example.net'})).code,403);
});
test('authorized session gets only separately configured Asia itinerary and album',async()=>{
 const auth=await invoke('asia-auth',{method:'POST',body:{googleToken:'mock'},origin:'https://dmpickleball.com'});assert.equal(auth.code,200);
 const raw=auth.headers['Set-Cookie']; assert.match(raw,/HttpOnly; Secure; SameSite=Lax/);
 const cookie=raw.split(';')[0];const r=await invoke('asia-itinerary',{cookie});assert.equal(r.code,200);assert.equal(r.data.itinerary.days[0].date,'fixture');assert.match(r.headers['Cache-Control'],/no-store/);
 const p=await invoke('asia-photos',{cookie});assert.equal(p.data.configured,false);
 const bad=cookie.slice(0,-3)+'___';assert.equal((await invoke('asia-itinerary',{cookie:bad})).code,401);
 const out=await invoke('asia-logout',{method:'POST',cookie});assert.match(out.headers['Set-Cookie'],/Max-Age=0/);
});
test('fails closed when no new session signing secret',async()=>{const old=process.env.ASIA_2027_SESSION_SECRET;delete process.env.ASIA_2027_SESSION_SECRET;try{assert.equal((await invoke('asia-itinerary')).code,503)}finally{process.env.ASIA_2027_SESSION_SECRET=old}});
