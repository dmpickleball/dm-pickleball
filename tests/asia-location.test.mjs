import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import {handleAsiaTrip} from '../lib/asia-trip.mjs';
import {approximatePosition, nearestCity, checkinOpen, locationStore, ASIA_LOCATION_ROW} from '../lib/asia-location.mjs';

test('location precision, city label and trip window',()=>{
 assert.deepEqual(approximatePosition(10.812345,106.654321),{lat:10.81,lng:106.65});
 assert.equal(nearestCity(10.81,106.65),'Ho Chi Minh City area');
 assert.equal(nearestCity(0,0),'Travel location'); 
 for(const [a,b] of [[null,1],[1,'2'],[91,0],[0,181],[NaN,1]])assert.equal(approximatePosition(a,b),null);
 assert.equal(checkinOpen(Date.parse('2027-01-04T00:00:00Z')),true);
 assert.equal(checkinOpen(Date.parse('2027-01-20T00:00:00Z')),false);
});
test('separate single location row and no cross-trip writes',async()=>{
 let data=null;
 const fake={from(table){assert.equal(table,'italy_location');return {
  select(){return {eq(k,v){assert.equal(k,'id');assert.equal(v,ASIA_LOCATION_ROW);return {maybeSingle:async()=>({data,error:null})}}}},
  upsert:async(row,opts)=>{assert.notEqual(row.id,1);assert.equal(row.id,2027);assert.equal(opts.onConflict,'id');data=row;return {error:null}},
  delete(){return {eq:async(k,v)=>{assert.equal(v,2027);data=null;return {error:null}}}}
 }}};
 const store=locationStore(fake);assert.equal(await store.get(),null);
 await store.put({lat:37.57,lng:126.98});assert.equal((await store.get()).city,'Seoul area');
 await store.put({lat:35.68,lng:139.69});assert.equal((await store.get()).city,'Tokyo area');
 await store.clear();assert.equal(await store.get(),null);
});
test('only approved traveler can update, family can read, storage is rounded, and consent is required',async()=>{
 const oldNow=Date.now;Date.now=()=>Date.parse('2027-01-04T01:00:00Z');
 process.env.ASIA_2027_SESSION_SECRET='test-secret-for-location-validation';
 const salt='b'.repeat(32);process.env.ASIA_2027_FAMILY_PASSWORD_HASH=salt+':'+scryptSync('fixture-pass',salt,32).toString('hex');
 let loc=null;
 const mock={get:async()=>loc,put:async x=>(loc={...x,city:nearestCity(x.lat,x.lng),updated_at:'2027-01-04T01:00:00Z'}),clear:async()=>{loc=null}};
 const authClient={verifyIdToken:async()=>({getPayload:()=>({email:'traveler@example.com',email_verified:true})})};
 async function invoke(action,method='GET',cookie='',body){
  let code=200,data,headers={};
  const req={method,headers:{cookie,origin:'https://dmpickleball.com'},body};
  const res={setHeader:(k,v)=>{headers[k]=v},status:c=>(code=c,res),json:d=>(data=d,res)};
  await handleAsiaTrip(req,res,action,['traveler@example.com'],authClient,mock);
  return {code,data,headers};
 }
 try{
 const body={lat:10.812345,lng:106.654321,consent:true};
 assert.equal((await invoke('asia-location-update','POST','',body)).code,401);
 assert.equal((await invoke('asia-family-location')).code,401);
 const family=(await invoke('asia-family-auth','POST','',{password:'fixture-pass'})).headers['Set-Cookie'].split(';')[0];
 const traveler=(await invoke('asia-auth','POST','',{googleToken:'fixture'})).headers['Set-Cookie'].split(';')[0];
 assert.equal((await invoke('asia-location-update','POST',family,body)).code,401);
 assert.equal((await invoke('asia-location-update','POST',traveler,{...body,consent:false})).code,400);
 assert.equal((await invoke('asia-location-update','POST',traveler,body)).code,200);
 const visible=await invoke('asia-family-location','GET',family);
 assert.equal(visible.code,200);assert.deepEqual(visible.data.location,{lat:10.81,lng:106.65,city:'Ho Chi Minh City area',updated_at:'2027-01-04T01:00:00Z'});
 assert.equal((await invoke('asia-location-clear','POST',family)).code,401);
 assert.equal((await invoke('asia-location-clear','POST',traveler)).code,200);
 assert.equal((await invoke('asia-family-location','GET',family)).data.location,null);
 }finally{Date.now=oldNow;}
});
