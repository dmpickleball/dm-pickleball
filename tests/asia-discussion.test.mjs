import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import {discussionStore,encryptComment,decryptComment,validateComment} from '../lib/asia-discussion.mjs';
import {handleAsiaTrip,familyProgress,tripDayCounter} from '../lib/asia-trip.mjs';
process.env.ASIA_2027_SESSION_SECRET='fixture-secret-long-enough-discussion';
test('encrypted discussion rows cannot expose comments or touch Italy cache',async()=>{
 const rows=new Map([['italy2026',{id:'italy2026',photos:[{public:'Italy fixture'}]}]]);
 const fake={from(table){assert.equal(table,'photo_cache');return {
  select(){return {like(k,v){assert.equal(k,'id');assert.equal(v,'asia2027-discussion-%');return {order(){return{limit:async()=>({data:[...rows.values()].filter(x=>x.id.startsWith('asia2027-discussion-')),error:null})}}}},eq(k,id){return {maybeSingle:async()=>({data:rows.get(id)||null,error:null})}}}},
  insert:async row=>{assert.ok(row.id.startsWith('asia2027-discussion-'));rows.set(row.id,row);return {error:null}},
  update:row=>({eq:async(k,id)=>{assert.ok(id.startsWith('asia2027-discussion-'));rows.set(id,row);return {error:null}}}),
  delete:()=>({eq:async(k,id)=>{assert.ok(id.startsWith('asia2027-discussion-'));rows.delete(id);return {error:null}}})
 }}};
 const store=discussionStore(fake);const a=await store.add({name:'Relative fixture',message:'hello encrypted',guid:null}),b=await store.add({name:'Photo fixture',message:'photo note',guid:'test-photo'});
 assert.equal((await store.list(null)).length,1);assert.equal((await store.list('test-photo')).length,1);assert.equal((await store.list(null,true)).length,2);
 const record=rows.get('asia2027-discussion-'+a.id);assert.ok(!JSON.stringify(record).includes('hello encrypted'));assert.equal(decryptComment(record).message,'hello encrypted');
 assert.equal(decryptComment({...record,id:'asia2027-discussion-'+b.id}),null);
 await store.reply(a.id,'reply fixture','David');assert.equal((await store.list(null))[0].reply,'reply fixture');
 await store.reply(a.id,null,null);assert.equal((await store.list(null))[0].reply,null);
 await store.remove(a.id);assert.equal((await store.list(null)).length,0);
 await assert.rejects(()=>store.remove('italy2026'));assert.ok(rows.has('italy2026'));
});
test('comment API separates family posts from private traveler moderation and rejects anonymous access',async()=>{
 const salt='c'.repeat(32);process.env.ASIA_2027_FAMILY_PASSWORD_HASH=salt+':'+scryptSync('fixture-pass',salt,32).toString('hex');
 let items=[];const store={list:async(g,all)=>items.filter(x=>all||x.guid===(g||null)),add:async d=>{let c={id:'abcd',...d,created_at:new Date().toISOString()};items.push(c);return c},reply:async(id,reply,by)=>{const c=items.find(x=>x.id===id);if(!c)return null;Object.assign(c,{reply,reply_by:by});return c},remove:async id=>{items=items.filter(x=>x.id!==id);return true}};
 const allowed=['david@example.com'];const oauth={verifyIdToken:async()=>({getPayload:()=>({email:allowed[0],email_verified:true})})};
 async function req(action,method='GET',cookie='',body,query={}){
  let code=200,data,headers={};const request={method,headers:{cookie,origin:'https://dmpickleball.com','x-forwarded-for':'fixture-discussion'},body,query};
  const res={setHeader:(k,v)=>{headers[k]=v},status:c=>(code=c,res),json:d=>(data=d,res)};
  await handleAsiaTrip(request,res,action,allowed,oauth,null,store);return {code,data,headers};
 }
 assert.equal((await req('asia-family-comments')).code,401);assert.equal((await req('asia-family-comment-add','POST','',{name:'X',message:'hi'})).code,401);
 const family=(await req('asia-family-auth','POST','',{password:'fixture-pass'})).headers['Set-Cookie'].split(';')[0];
 const priv=(await req('asia-auth','POST','',{googleToken:'fixture'})).headers['Set-Cookie'].split(';')[0];
 assert.equal((await req('asia-family-comment-add','POST',family,{name:'X',message:'  '})).code,400);
 assert.equal((await req('asia-family-comment-add','POST',family,{name:'X',message:'Hello!'})).code,200);
 assert.equal((await req('asia-family-comments','GET',family)).data.comments.length,1);
 assert.equal((await req('asia-family-comment-add','POST',family,{name:'X',message:'Photo!',guid:'image-1'})).code,200);
 assert.equal((await req('asia-family-comments','GET',family,undefined,{guid:'image-1'})).data.comments.length,1);
 assert.equal((await req('asia-comments','GET',priv)).data.comments.length,2);
 assert.equal((await req('asia-comment-reply','POST',family,{id:'abcd',reply:'no'})).code,401);
 assert.equal((await req('asia-comment-delete','POST',family,{id:'abcd'})).code,401);
 assert.equal((await req('asia-comment-reply','POST',priv,{id:'abcd',reply:'Thanks!'})).code,200);
 assert.equal((await req('asia-family-comments','GET',family)).data.comments[0].reply_by,'David');
 assert.equal((await req('asia-comment-delete','POST',priv,{id:'abcd'})).code,200);
});
test('family trip progress provides scheduled day and correct phase without private data',()=>{
 const schedule={phases:[{id:'start',city:'San Francisco',icon:'✈️',label:'Departure',start:'2027-01-02T07:50:00Z',end:'2027-01-03T02:15:00Z',tz:'America/Los_Angeles'},{id:'vietnam',city:'Ho Chi Minh City',icon:'🇻🇳',label:'Vietnam',start:'2027-01-03T02:15:00Z',end:'2027-01-07T00:00:00Z',tz:'Asia/Ho_Chi_Minh'}],days:[{date:'2027-01-01',day:1,secret:'hotel fixture'},{date:'2027-01-02',day:2},{date:'2027-01-03',day:3},{date:'2027-01-04',day:4}]};
 const pre=familyProgress(schedule,Date.parse('2027-01-01T20:00:00Z'));assert.equal(pre.day,0);assert.equal(pre.progress,0);
 const during=familyProgress(schedule,Date.parse('2027-01-03T17:30:00Z'));assert.equal(during.day,4);assert.equal(during.route[1].stage,'current');assert.ok(during.progress>0);assert.ok(!JSON.stringify(during).includes('hotel fixture'));
 const post=familyProgress(schedule,Date.parse('2027-01-08T00:00:00Z'));assert.equal(post.day,7);assert.equal(post.progress,100);
});

test('trip day counter uses the actual return day and excludes prep or duplicate itinerary cards',()=>{
 const phases=[{id:'depart',start:'2027-01-02T07:50:00Z',end:'2027-01-03T02:15:00Z',tz:'America/Los_Angeles'},{id:'vietnam',start:'2027-01-03T02:15:00Z',end:'2027-01-13T04:00:00Z',tz:'Asia/Ho_Chi_Minh'},{id:'home',start:'2027-01-13T22:30:00Z',end:'2027-01-15T08:00:00Z',tz:'America/Los_Angeles'}];
 assert.deepEqual(tripDayCounter(phases,Date.parse('2026-12-30T20:00:00Z')),{day:0,totalDays:13});
 assert.deepEqual(tripDayCounter(phases,Date.parse('2027-01-03T17:30:00Z')),{day:4,totalDays:13});
 assert.deepEqual(tripDayCounter(phases,Date.parse('2027-01-14T02:00:00Z')),{day:13,totalDays:13});
});
