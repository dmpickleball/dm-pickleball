import {test} from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { scryptSync } from 'node:crypto';
import { handleAsiaTrip } from '../lib/asia-trip.mjs';
import { documentsFromEnv } from '../lib/asia-documents.mjs';
const docs=[{id:'flight-one',kind:'flight',title:'Flight confirmation',date:'Jan 1',from:'Sender',emailDate:'Dec 1',subject:'Booking',body:'Booking PNR-TEST-SECRET <script>alert(1)</script>',summary:['PNR-TEST-SECRET'],sourceUrl:'https://mail.google.com/mail/u/0/#all/test'},{id:'hotel-one',kind:'hotel',title:'Hotel confirmation',body:'Private hotel reference'}];
const allowed=['traveler@example.test'];
const oauth={verifyIdToken:async()=>({getPayload:()=>({email:allowed[0],email_verified:true})})};
process.env.ASIA_2027_SESSION_SECRET='fixture-docs-session-only-secret';
process.env.ASIA_2027_DOCUMENTS='gzip:'+gzipSync(JSON.stringify(docs)).toString('base64');
process.env.ASIA_2027_PLANNING_LINK=JSON.stringify({url:'https://docs.google.com/spreadsheets/d/test-sheet/edit?gid=1',label:'Private planning'});
const salt='a'.repeat(32);process.env.ASIA_2027_FAMILY_PASSWORD_HASH=salt+':'+scryptSync('fixture-family-pass',salt,32).toString('hex');
async function invoke(action,{method='GET',cookie='',body,query={}}={}){
 let code=200,data,headers={};
 const req={method,headers:{cookie},body,query};
 const res={setHeader:(k,v)=>{headers[k]=v},status:c=>(code=c,res),json:d=>(data=d,res),send:d=>(data=d,res)};
 await handleAsiaTrip(req,res,action,allowed,oauth);return {code,data,headers};
}
async function session(){const auth=await invoke('asia-auth',{method:'POST',body:{googleToken:'fixture'}});assert.equal(auth.code,200);return auth.headers['Set-Cookie'].split(';')[0];}
test('bookings require full traveler sign-in, not anonymous or family password',async()=>{
 const family=await invoke('asia-family-auth',{method:'POST',body:{password:'fixture-family-pass'}});
 assert.equal(family.code,200);const f=family.headers['Set-Cookie'].split(';')[0];
 for(const cookie of ['',f]){
  assert.equal((await invoke('asia-documents',{cookie})).code,401);
  assert.equal((await invoke('asia-document',{cookie,query:{id:'all',download:'1'}})).code,401);
  assert.equal((await invoke('asia-document',{cookie,query:{id:'flight-one'}})).code,401);
 }
 assert.equal((await invoke('asia-family-documents',{cookie:f})).code,404);
});
test('authorized listing does not return bodies, returns metadata only',async()=>{
 const cookie=await session();const r=await invoke('asia-documents',{cookie});
 assert.equal(r.code,200);assert.equal(r.data.documents.length,2);assert.equal(r.data.documents[0].id,'flight-one');assert.equal(r.data.planningLink.label,'Private planning');assert.ok(!('body' in r.data.documents[0]));
 assert.match(r.headers['Cache-Control'],/no-store/);assert.equal(r.headers['CDN-Cache-Control'],'no-store');
});
test('authenticated printable copies escape user-provided HTML and download all',async()=>{
 const cookie=await session();const single=await invoke('asia-document',{cookie,query:{id:'flight-one'}});
 assert.equal(single.code,200);assert.match(single.data,/PNR-TEST-SECRET/);assert.ok(!single.data.includes('<script>'));assert.match(single.data,/&lt;script&gt;/);assert.match(single.headers['Content-Security-Policy'],/default-src 'none'/);
 assert.match(single.headers['Content-Disposition'],/^inline/);
 const all=await invoke('asia-document',{cookie,query:{id:'all',download:'1'}});
 assert.equal(all.code,200);assert.match(all.data,/Private hotel reference/);assert.match(all.headers['Content-Disposition'],/^attachment;.*asia2027-travel-confirmations\.html/);
 assert.equal((await invoke('asia-document',{cookie,query:{id:'../unsafe'}})).code,400);
 assert.equal((await invoke('asia-document',{cookie,query:{id:'missing'}})).code,404);
 assert.equal((await invoke('asia-document',{cookie,method:'POST',query:{id:'all'}})).code,405);
});
test('malformed environment entries fail closed and invalid original link is dropped',()=>{
 assert.throws(()=>documentsFromEnv('[{"id":"../invalid"}]'));
 assert.equal(documentsFromEnv(JSON.stringify([{...docs[0],sourceUrl:'https://unrelated.example/'}]))[0].sourceUrl,'');
 assert.deepEqual(documentsFromEnv(''),[]);
});
