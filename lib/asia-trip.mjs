import { createHmac, timingSafeEqual, scryptSync } from 'node:crypto';
import { validateComment, validGuid } from './asia-discussion.mjs';
import { approximatePosition, checkinOpen } from './asia-location.mjs';
import { handleAsiaDocuments } from './asia-documents.mjs';
import { fetchCloudKitAlbum } from './asia-cloudkit.mjs';
const COOKIE = '__Host-asia2027';
const TTL = 30 * 24 * 60 * 60 * 1000;
const CLIENT_ID = '708565807163-uu8teuc876ufboujut8vhdo34ro27v8s.apps.googleusercontent.com';
const key = () => process.env.ASIA_2027_SESSION_SECRET;
const signature = (email, ts, secret) => createHmac('sha256', secret).update('asia2027:'+email+':'+ts).digest();
const cookie = (value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;
export function verifySession(req, allowed, now = Date.now()) {
  try {
    const secret = key();
    if (!secret || secret.length < 16) return null;
    const raw = (req.headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
    if (!raw) return null;
    const {email,ts,sig} = JSON.parse(Buffer.from(raw,'base64url').toString());
    if (!allowed.includes(email) || !Number.isSafeInteger(ts) || ts > now || now-ts > TTL || typeof sig !== 'string' || !/^[0-9a-f]{64}$/.test(sig)) return null;
    return timingSafeEqual(Buffer.from(sig,'hex'), signature(email,ts,secret)) ? email : null;
  } catch { return null; }
}
function issueSession(email) {
  const ts=Date.now();
  return Buffer.from(JSON.stringify({email,ts,sig:signature(email,ts,key()).toString('hex')})).toString('base64url');
}
let photoCache = null;
let photoTs = 0;
let photoToken = null;
async function fetchAlbum(token) {
  const now = Date.now();
  if (photoToken === token && photoCache && now - photoTs < 90_000) return photoCache;
  // New Apple Photos links have a longer CloudKit share key.
  if (/^[A-Za-z0-9_-]{20,40}$/.test(token)) {
    const fresh=await fetchCloudKitAlbum(token);
    photoCache=fresh;photoToken=token;photoTs=now;return fresh;
  }
  const signal=AbortSignal.timeout(6900);
  const headers={'Content-Type':'application/json','Accept':'application/json','Origin':'https://www.icloud.com','User-Agent':'Mozilla/5.0'};
  const get = async (host, path, body) => fetch(`https://${host}/${token}/sharedstreams/${path}`,{method:'POST',headers,body:JSON.stringify(body),signal,redirect:'manual'});
  const initial = await get('p01-sharedstreams.icloud.com','webstream',{streamCtag:null});
  const redirect = await initial.json();
  const host = redirect['X-Apple-MMe-Host'] || 'p01-sharedstreams.icloud.com';
  if (typeof host !== 'string' || !/^p\d+-sharedstreams\.icloud\.com$/i.test(host)) throw new Error('Invalid album host');
  const response=host==='p01-sharedstreams.icloud.com' && initial.ok ? redirect : await (async()=>{const r=await get(host,'webstream',{streamCtag:null});if(!r.ok)throw new Error('Album unavailable');return r.json()})();
  if (!Array.isArray(response.photos)) throw new Error('Invalid album response');
  const photos=response.photos.sort((a,b)=>String(b.dateCreated||b.batchDateCreated||'').localeCompare(String(a.dateCreated||a.batchDateCreated||''))).slice(0,1000);
  if (!photos.length) return [];
  const assets={};
  for(let i=0;i<photos.length;i+=200) {
    const r=await get(host,'webasseturls',{photoGuids:photos.slice(i,i+200).map(p=>p.photoGuid)});
    if(!r.ok)throw new Error('Media unavailable');
    Object.assign(assets,(await r.json()).items||{});
  }
  function url(d) {
    const a=assets[d?.checksum];if(!a?.url_location||!a.url_path)return '';
    try {const u=new URL('https://'+a.url_location+a.url_path);return u.protocol==='https:' && !u.username && !u.password && /(?:^|\.)(?:icloud\.com|icloud-content\.com|apple\.com)$/i.test(u.hostname) ? u.href : '';}catch{return '';}
  }
  photoCache=photos.map(p=>{
    const derivatives=Object.values(p.derivatives||{}).map(d=>({...d,url:url(d)})).filter(d=>d.url);
    const image=derivatives.filter(d=>/\.(?:jpe?g|png|heic|webp)(?:\?|$)/i.test(d.url)).sort((a,b)=>(b.width||0)*(b.height||0)-(a.width||0)*(a.height||0));
    const isVideo=/video/i.test(p.mediaAssetType||'');
    const video=derivatives.find(d=>/\.(?:mov|mp4|m4v)(?:\?|$)/i.test(d.url));
    const primary=isVideo?video:image[0]||derivatives[0]; if(!primary)return null;
    return {guid:p.photoGuid,type:isVideo?'video':'photo',url:primary.url,thumb:image.at(-1)?.url || (isVideo?'':primary.url),date:String(p.dateCreated||p.batchDateCreated||''), caption:String(p.caption||'').slice(0,1000)};
  }).filter(Boolean);
  photoToken=token;photoTs=now;
  return photoCache;
}
const FAMILY_COOKIE = '__Host-asia2027family';
const FAMILY_TTL = 14 * 24 * 60 * 60 * 1000;
const familyRate = new Map();
function familyCheck(req, now=Date.now()) {
  try {
    const secret=key(), hash=process.env.ASIA_2027_FAMILY_PASSWORD_HASH;
    if(!secret || !hash) return false;
    const raw=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(FAMILY_COOKIE+'='))?.slice(FAMILY_COOKIE.length+1);
    const {ts,sig}=JSON.parse(Buffer.from(raw,'base64url').toString());
    if(!Number.isSafeInteger(ts)||ts>now||now-ts>FAMILY_TTL || typeof sig!=='string'||!/^[0-9a-f]{64}$/.test(sig)) return false;
    const expected=createHmac('sha256',secret).update('asia-family:'+ts+':'+hash).digest();
    return timingSafeEqual(expected,Buffer.from(sig,'hex'));
  }catch{return false;}
}
function familyCookie(value,age){return `${FAMILY_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;}
function verifyPassword(password,hash){
  try{
    if(typeof password!=='string'||password.length>100)return false;
    const [salt,digest]=hash.split(':');
    if(!/^[a-f0-9]{32}$/.test(salt)||!/^[a-f0-9]{64}$/.test(digest))return false;
    return timingSafeEqual(scryptSync(password.trim(),salt,32),Buffer.from(digest,'hex'));
  }catch{return false;}
}
function familyAllowedAttempt(req){
  const now=Date.now(),ip=(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim();
  if(familyRate.size>5000)for(const [k,v] of familyRate)if(now-v.start>900000)familyRate.delete(k);
  if(familyRate.size>10000)return false;
  let v=familyRate.get(ip);
  if(!v||now-v.start>900000){v={start:now,count:0};familyRate.set(ip,v);}
  if(v.count>=8)return false;v.count++;return true;
}
export function tripDayCounter(phases,now=Date.now()){
 if(!phases?.length)return {day:0,totalDays:0};
 const first=phases[0],last=phases.at(-1),start=Date.parse(first.start),end=Date.parse(last.end);
 const serial=(value,tz)=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:tz||'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(value);const nums=['year','month','day'].map(k=>Number(parts.find(p=>p.type===k)?.value));return Date.UTC(nums[0],nums[1]-1,nums[2])/86400000;};
 const firstDay=serial(start,first.tz),lastDay=serial(last.id==='home'?Date.parse(last.start):end-1,last.tz),totalDays=Math.max(1,lastDay-firstDay+1);
 const active=phases.find(p=>now>=Date.parse(p.start)&&now<Date.parse(p.end))||last;
 return {totalDays,day:now<start?0:now>=end?totalDays:Math.min(totalDays,Math.max(1,serial(now,active.tz)-firstDay+1))};
}
export function familyProgress(data, now=Date.now()){
  if(!data?.phases?.length)return null;
  const phases=data.phases;
  const start=Date.parse(phases[0].start),end=Date.parse(phases.at(-1).end);
  const current=now<start?null:now>=end?phases.at(-1):phases.find(p=>now>=Date.parse(p.start)&&now<Date.parse(p.end));
  const duration=end-start;
  const offset=t=>Math.max(0,Math.min(100,(Date.parse(t)-start)/duration*100));
  const route=phases.map(p=>({id:p.id,city:p.city,icon:p.icon,label:p.label,timelineStart:Number(offset(p.start).toFixed(3)),timelineWidth:Number(Math.max(0,offset(p.end)-offset(p.start)).toFixed(3)),stage:now>=Date.parse(p.end)?'complete':current?.id===p.id?'current':'upcoming'}));
  const {day,totalDays}=tripDayCounter(phases,now);
  return {day,totalDays,status:now<start?'Upcoming':now>=end?'Home':'Traveling',city:now<start?'Trip begins soon':now>=end?'Home again':current?.city||'In transit',tz:current?.tz||'America/Los_Angeles',progress:Math.round(Math.max(0,Math.min(1,(now-start)/(end-start)))*100),daysUntil:now<start?Math.ceil((start-now)/86400000):0,route};
}
async function albumResponse(send){
  const token=process.env.ASIA_2027_ALBUM_TOKEN;
  if(!token)return send(200,{ok:true,configured:false,photos:[]});
  if(!/^[A-Za-z0-9_-]{8,128}$/.test(token))return send(503,{ok:false,error:'Album is not configured correctly.'});
  try{return send(200,{ok:true,configured:true,photos:await fetchAlbum(token)});}catch{return send(502,{ok:false,error:'iCloud album is temporarily unavailable. Try again.'});}
}

const discussionRate=new Map();
function discussionAllowed(req){
 const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim(),now=Date.now();
 if(discussionRate.size>5000)for(const [k,v] of discussionRate)if(now-v.start>600000)discussionRate.delete(k);
 if(discussionRate.size>10000)return false;
 let v=discussionRate.get(ip);if(!v||now-v.start>600000){v={start:now,count:0};discussionRate.set(ip,v);}
 if(v.count>=8)return false;v.count++;return true;
}
async function listDiscussion(req,send,store,all){
 const guid=req.query?.guid||null;
 if(!validGuid(guid))return send(400,{ok:false,error:'Invalid photo.'});
 try{return send(200,{ok:true,comments:await store.list(guid,all&&!guid)});}
 catch{return send(503,{ok:false,error:'Comments are temporarily unavailable.'});}
}
async function addDiscussion(req,send,store){
 const data=validateComment(req.body);if(!data)return send(400,{ok:false,error:'Enter a name and a message (up to 800 characters).'});
 if(!discussionAllowed(req))return send(429,{ok:false,error:'Too many comments. Try again in a few minutes.'});
 try{return send(200,{ok:true,comment:await store.add(data)});}
 catch{return send(503,{ok:false,error:'Could not post your comment. Try again.'});}
}
export async function handleAsiaTrip(req,res,action,allowed,oauthClient,locationStore,discussionStore) {
  res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Cookie');res.setHeader('X-Content-Type-Options','nosniff');
  const send=(status,data)=>res.status(status).json(data);
  if (!key() || key().length < 16) return send(503,{ok:false,error:'Trip sign-in is not configured.'});
  if(req.method==='POST' && req.headers.origin && req.headers.origin!=='https://dmpickleball.com' && req.headers.origin!=='https://www.dmpickleball.com') return send(403,{ok:false,error:'Invalid origin'});
  if(action.startsWith('asia-family-')){
    const hash=process.env.ASIA_2027_FAMILY_PASSWORD_HASH;
    if(!hash)return send(503,{ok:false,error:'Family page is not configured.'});
    if(action==='asia-family-auth'&&req.method==='POST'){
      if(!familyAllowedAttempt(req))return send(429,{ok:false,error:'Too many attempts. Try again in 15 minutes.'});
      if(!verifyPassword(req.body?.password,hash))return send(401,{ok:false,error:'Incorrect family password.'});
      const ts=Date.now(),sig=createHmac('sha256',key()).update('asia-family:'+ts+':'+hash).digest('hex');
      res.setHeader('Set-Cookie',familyCookie(Buffer.from(JSON.stringify({ts,sig})).toString('base64url'),Math.floor(FAMILY_TTL/1000)));
      return send(200,{ok:true});
    }
    if(action==='asia-family-logout'&&req.method==='POST'){res.setHeader('Set-Cookie',familyCookie('',0));return send(200,{ok:true});}
    if(!familyCheck(req))return send(401,{ok:false,error:'Enter the family password.'});
    if(action==='asia-family-comment-add'&&req.method==='POST')return addDiscussion(req,send,discussionStore);
    if(req.method!=='GET')return send(405,{ok:false,error:'Method not allowed'});
    if(action==='asia-family-comments')return listDiscussion(req,send,discussionStore,false);
    if(action==='asia-family-progress'){
      try{return send(200,{ok:true,progress:familyProgress(JSON.parse(process.env.ASIA_2027_ITINERARY||'null'))});}
      catch{return send(503,{ok:false,error:'Trip progress unavailable.'});}
    }
    if(action==='asia-family-photos')return albumResponse(send);
    if(action==='asia-family-location'){
      if(!checkinOpen())return send(200,{ok:true,location:null,closed:true});
      try{return send(200,{ok:true,location:await locationStore.get()});}
      catch{return send(503,{ok:false,error:'Location temporarily unavailable.'});}
    }
    return send(404,{ok:false,error:'Unknown family action'});
  }
  if(action==='asia-auth' && req.method==='POST') {
    const token=req.body?.googleToken;
    if(typeof token!=='string'||token.length>8192) return send(400,{ok:false,error:'Missing Google credential'});
    try {
      const ticket=await oauthClient.verifyIdToken({idToken:token,audience:CLIENT_ID});
      const p=ticket.getPayload();const email=String(p?.email||'').toLowerCase();
      if(p?.email_verified!==true || !allowed.includes(email)) return send(403,{ok:false,error:'This Google account is not authorized for the trip.'});
      res.setHeader('Set-Cookie',cookie(issueSession(email),Math.floor(TTL/1000)));
      return send(200,{ok:true});
    }catch{return send(401,{ok:false,error:'Google sign-in could not be verified.'});}
  }
  if(action==='asia-logout' && req.method==='POST') {res.setHeader('Set-Cookie',cookie('',0));return send(200,{ok:true});}
  const traveler=verifySession(req,allowed);
  if(!traveler)return send(401,{ok:false,error:'Sign in first.'});
  if(action==='asia-documents'||action==='asia-document')return handleAsiaDocuments(req,res,action);
  if(action==='asia-comments'&&req.method==='GET')return listDiscussion(req,send,discussionStore,true);
  if(action==='asia-comment-add'&&req.method==='POST')return addDiscussion(req,send,discussionStore);
  if((action==='asia-comment-reply'||action==='asia-comment-delete-reply')&&req.method==='POST'){
    const id=req.body?.id,reply=action==='asia-comment-delete-reply'?null:typeof req.body?.reply==='string'?req.body.reply.trim():'';
    if(typeof id!=='string'||(reply!==null&&(!reply||reply.length>800)))return send(400,{ok:false,error:'Invalid reply.'});
    const by=traveler.startsWith('amanda')?'Amanda':traveler.startsWith('david')?'David':'Traveler';
    try{const comment=await discussionStore.reply(id,reply,by);return comment?send(200,{ok:true,comment}):send(404,{ok:false,error:'Comment not found.'});}
    catch{return send(503,{ok:false,error:'Could not save your reply.'});}
  }
  if(action==='asia-comment-delete'&&req.method==='POST'){
    const id=req.body?.id;if(typeof id!=='string')return send(400,{ok:false,error:'Invalid comment.'});
    try{await discussionStore.remove(id);return send(200,{ok:true});}
    catch{return send(503,{ok:false,error:'Could not delete the comment.'});}
  }
  if(action==='asia-location'&&req.method==='GET'){
    if(!checkinOpen())return send(200,{ok:true,location:null,closed:true});
    try{return send(200,{ok:true,location:await locationStore.get()});}
    catch{return send(503,{ok:false,error:'Location temporarily unavailable.'});}
  }
  if(action==='asia-location-update'&&req.method==='POST'){
    if(!checkinOpen())return send(403,{ok:false,error:'Trip location sharing is closed.'});
    if(req.body?.consent!==true)return send(400,{ok:false,error:'Location sharing requires consent.'});
    const position=approximatePosition(req.body?.lat,req.body?.lng);
    if(!position)return send(400,{ok:false,error:'Invalid coordinates.'});
    try{return send(200,{ok:true,location:await locationStore.put(position)});}
    catch{return send(503,{ok:false,error:'Location temporarily unavailable.'});}
  }
  if(action==='asia-location-clear'&&req.method==='POST'){
    try{await locationStore.clear();return send(200,{ok:true});}
    catch{return send(503,{ok:false,error:'Location temporarily unavailable.'});}
  }
  if(req.method!=='GET')return send(405,{ok:false,error:'Method not allowed'});
  if(action==='asia-itinerary'){
    try {
      const data=JSON.parse(process.env.ASIA_2027_ITINERARY||'null');
      return data && Array.isArray(data.days) && Array.isArray(data.phases) ? send(200,{ok:true,itinerary:data}) : send(200,{ok:true,itinerary:null});
    }catch{return send(503,{ok:false,error:'Trip data is not configured correctly.'});}
  }
  if(action==='asia-photos')return albumResponse(send);
  return send(404,{ok:false,error:'Unknown trip action'});
}
