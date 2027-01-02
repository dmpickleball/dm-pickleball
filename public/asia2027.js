'use strict';
const CLIENT_ID='708565807163-uu8teuc876ufboujut8vhdo34ro27v8s.apps.googleusercontent.com';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
let trip=null,photos=[],shownPhotos=[],photoIndex=0,isSignedIn=false,googleReady=false,sessionChecked=false;
const api=async(action,options={})=>{const res=await fetch('/api/locations?action='+action,{credentials:'same-origin',cache:'no-store',...options});const data=await res.json();if(!res.ok)throw Object.assign(new Error(data.error||'Request failed'),{status:res.status});return data;};
const error=message=>{$('auth-error').textContent=message;$('auth-error').style.display='block';};
function signInButton(){if(!googleReady||!sessionChecked||isSignedIn)return;google.accounts.id.initialize({client_id:CLIENT_ID,callback:async response=>{try{$('auth-loading').style.display='block';$('auth-error').style.display='none';await api('asia-auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({googleToken:response.credential})});await loadTrip();}catch(e){error(e.message);}finally{$('auth-loading').style.display='none';}},auto_select:false,cancel_on_tap_outside:true});google.accounts.id.renderButton($('g-signin-btn'),{theme:'outline',size:'large',text:'signin_with',shape:'rectangular',width:Math.min(300,$('g-signin-btn').clientWidth||300)});}
window.onGoogleLibraryLoad=()=>{googleReady=true;signInButton();};
function safeLink(label,url){try{const u=new URL(url);if(u.protocol!=='https:')return null;const a=el('a','',label);a.href=u.href;a.rel='noopener noreferrer';a.target='_blank';return a;}catch{return null;}}
function activePhase(now=Date.now()){if(!trip?.phases.length)return null;return trip.phases.find(p=>now>=Date.parse(p.start)&&now<Date.parse(p.end))||(now<Date.parse(trip.phases[0].start)?trip.phases[0]:trip.phases.at(-1));}
let lastActivePhase=null;
function updateClock(){
 if(!trip?.phases.length)return;
 const now=Date.now(),first=Date.parse(trip.phases[0].start),last=Date.parse(trip.phases.at(-1).end),active=activePhase(now);
 $('clock-time').textContent=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:active.tz}).format(now);$('clock-city').textContent=active.city+' time';
 const before=now<first,after=now>=last,state=before?Math.ceil((first-now)/86400000)+' days to go':after?'Welcome home':active.city;
 const pct=Math.round(Math.max(0,Math.min(1,(now-first)/(last-first)))*100);
 $('countdown').textContent=state;$('trip-now').textContent=before?'Countdown · '+state:after?'Trip complete · Welcome home':'Scheduled location · '+active.city;
 window.AsiaTimeline?.update(pct,!before&&!after?active.id:null,trip.phases.filter(p=>now>=Date.parse(p.end)).map(p=>p.id));
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:active.tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now));
 const localDate=['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-');
 const serial=(n,tz)=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(n);const nums=['year','month','day'].map(k=>Number(parts.find(p=>p.type===k)?.value));return Date.UTC(nums[0], nums[1]-1, nums[2])/86400000;};
 const firstDay=serial(first,trip.phases[0].tz),home=trip.phases.at(-1),lastDay=serial(home.id==='home'?Date.parse(home.start):last-1,home.tz),totalDays=Math.max(1,lastDay-firstDay+1);
 const dayNumber=Math.min(totalDays,Math.max(1,serial(now,active.tz)-firstDay+1));
 $('trip-day-label').textContent=before?'START · '+totalDays+' travel days':after?'COMPLETE · '+totalDays+' travel days':'DAY '+dayNumber+' OF '+totalDays;
 for(const a of $('stations').children){const current=!before&&!after&&a.dataset.phase===active.id;a.classList.toggle('active',current);const badge=a.querySelector('.station-now');if(badge)badge.hidden=!current;const sec=$('phase-'+a.dataset.phase);if(sec)sec.dataset.current=String(current);}
 for(const card of document.querySelectorAll('.trip-day')){const current=!before&&!after&&card.id==='day-'+localDate;card.classList.toggle('current-day',current);const badge=card.querySelector('.day-current-badge');if(badge)badge.hidden=!current;}
 if(!before&&!after&&lastActivePhase!==active.id){const selected=$('stations').querySelector('.active');if(selected){const nav=$('stations');nav.scrollTo({left:selected.offsetLeft-nav.offsetLeft-(nav.clientWidth-selected.clientWidth)/2,behavior:'smooth'});}}
 lastActivePhase=active.id;
}
function renderTrip(){if(!trip){$('trip-title').textContent='Asia 2027';$('trip-message').hidden=false;$('trip-message').textContent='Your private itinerary is not configured yet. The itinerary and shared album will appear here when setup is complete.';return;}if(trip.title)$('trip-title').textContent=trip.title;$('trip-subtitle').textContent=trip.subtitle||'';if(trip.notice){$('trip-message').hidden=false;$('trip-message').textContent=trip.notice;}
 for(const p of trip.phases){const a=el('a','station');a.href='#phase-'+p.id;a.dataset.phase=p.id;const scene=({vietnam:'vn',osaka:'jp',tokyo:'jp',korea:'kr'})[p.id];if(scene)a.dataset.scene=scene;a.append(el('strong','',p.icon+' '+p.city),el('small','',p.label));const nowBadge=el('span','station-now','📍 Scheduled now');nowBadge.hidden=true;a.append(nowBadge);$('stations').append(a);$('jump-destination').add(new Option(p.city,'phase-'+p.id));const phase=el('section','phase');phase.id='phase-'+p.id;if(scene)phase.dataset.scene=scene;phase.append(el('span','phase-tag',p.label),el('h2','',p.city));$('itinerary').append(phase);const days=el('div','days-container');for(const d of trip.days.filter(d=>d.phase===p.id)){const card=el('article','day-card trip-day');card.id='day-'+d.date;const head=el('div','day-header');const n=el('div','day-number','Day');n.append(el('strong','',String(d.day)),document.createTextNode(d.weekday||''));const info=el('div','day-info');info.append(el('h3','',d.title),el('div','location-meta',d.label));const dayBadge=el('span','day-current-badge','📍 Today');dayBadge.hidden=true;info.append(dayBadge);if(d.stay)info.append(el('span','hotel-badge','🏨 '+d.stay));head.append(n,info);card.append(head);const body=el('div','day-body');for(const e of d.entries||[]){const box=el('div','tl-item');box.append(el('div','tl-dot '+(e.kind||'tip')));const content=el('div','tl-content');const label=el('span','entry-label',e.time?e.time+' · '+e.title:e.title);if(e.status)label.append(el('span','status-chip',e.status));content.append(label,el('p','entry-detail',e.detail));for(const link of e.links||[]){const a=safeLink(link.label,link.url);if(a)content.append(a,document.createElement('br'));}box.append(content);body.append(box);}card.append(body);days.append(card);} $('itinerary').append(days);}
 window.AsiaTimeline?.render(trip.phases);updateClock();setInterval(updateClock,30000);
}
async function loadTrip(){const data=await api('asia-itinerary');trip=data.itinerary;isSignedIn=true;$('auth-screen').style.display='none';$('schedule-wrap').style.display='block';$('signout-bar').style.display='flex';renderTrip();window.AsiaDocuments?.load();initializeCheckin();window.AsiaDiscussion?.init(true);await loadPhotos();}
function fmtDate(date){const d=new Date(date);return Number.isNaN(+d)?'Unknown date':new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',}).format(d);}
function renderPhotos(){const filter=$('photo-filter').value;shownPhotos=filter==='all'||!filter?photos:photos.filter(p=>fmtDate(p.date)===filter);$('photo-grid').replaceChildren();for(const [i,p] of shownPhotos.entries()){const b=el('button','photo-tile');b.type='button';b.setAttribute('aria-label',(p.type==='video'?'View video':'View photo')+' '+fmtDate(p.date));if(p.thumb){const img=el('img');img.src=p.thumb;img.alt='';img.loading='lazy';b.append(img);}if(p.type==='video')b.append(el('span','','▶ Video'));b.addEventListener('click',()=>openPhoto(i));$('photo-grid').append(b);}}
async function loadPhotos(){const b=$('refresh-photos-btn');b.disabled=true;$('album-state').textContent='Syncing iCloud…';try{const data=await api('asia-photos');photos=data.photos||[];const sel=$('photo-filter'),prev=sel.value;sel.replaceChildren(new Option('All dates','all'));for(const date of [...new Set(photos.map(p=>fmtDate(p.date)))])sel.add(new Option(date,date));if([...sel.options].some(o=>o.value===prev))sel.value=prev;$('photo-filter-label').hidden=!photos.length;$('album-state').textContent=!data.configured?'Shared album is not connected yet.':!photos.length?'The album is connected. Add photos from either iPhone to see them here.':photos.length+' photos and videos · Synced just now';renderPhotos();window.AsiaDiscussion?.setPhotos(photos,guid=>{$('photo-filter').value='all';renderPhotos();const i=shownPhotos.findIndex(p=>p.guid===guid);if(i>=0)openPhoto(i);});}catch(e){$('album-state').textContent=e.message;}finally{b.disabled=false;}}
function openPhoto(i){if(!shownPhotos.length)return;photoIndex=(i+shownPhotos.length)%shownPhotos.length;const p=shownPhotos[photoIndex],viewer=$('photo-viewer');viewer.replaceChildren();const node=el(p.type==='video'?'video':'img');node.src=p.url;if(p.type==='video'){node.controls=true;node.playsInline=true;if(p.thumb)node.poster=p.thumb;}else node.alt='Shared trip photo';viewer.append(node);$('photo-caption').textContent=(p.caption?p.caption+' · ':'')+fmtDate(p.date);if(!$('photo-dialog').open)$('photo-dialog').showModal();window.AsiaDiscussion?.openPhoto(p.guid);}
$('prev-photo').onclick=()=>openPhoto(photoIndex-1);$('next-photo').onclick=()=>openPhoto(photoIndex+1);$('close-photo').onclick=()=>$('photo-dialog').close();$('photo-dialog').addEventListener('close',()=>{$('photo-viewer').replaceChildren();window.AsiaDiscussion?.closePhoto();});$('photo-dialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft')openPhoto(photoIndex-1);if(e.key==='ArrowRight')openPhoto(photoIndex+1);});
$('photo-filter').addEventListener('change',renderPhotos);$('refresh-photos-btn').onclick=loadPhotos;$('today').onclick=()=>{const p=activePhase();if(!p)return;const parts=new Intl.DateTimeFormat('en-CA',{timeZone:p.tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const now=['year','month','day'].map(type=>parts.find(part=>part.type===type).value).join('-');const target=$('day-'+now)||$('phase-'+p.id);target?.scrollIntoView({behavior:'smooth'});};
$('signout-btn').onclick=async()=>{try{await api('asia-logout',{method:'POST'});window.google?.accounts?.id?.disableAutoSelect();location.reload();}catch(e){alert(e.message);}};
try{document.body.classList.toggle('dark',localStorage.getItem('asia2027-theme')!=='light');}catch{}
$('jump-destination').onchange=e=>{if(e.target.value)$(e.target.value)?.scrollIntoView({behavior:'smooth'});};
$('theme').onclick=()=>{document.body.classList.toggle('dark');try{localStorage.setItem('asia2027-theme',document.body.classList.contains('dark')?'dark':'light');}catch{}};
window.addEventListener('load',async()=>{try{await loadTrip();}catch(e){if(e.status!==401)error(e.message);}finally{sessionChecked=true;googleReady=!!window.google?.accounts?.id;signInButton();}});

// Location is opt-in per traveler/device and updates only on an itinerary opening.
const CHECKIN_PREF='asia2027-auto-checkin';
function renderCheckin(data){const p=data?.location;$('checkin-city').textContent=p?.city||'No location shared yet';$('checkin-time').textContent=data?.closed?'Location sharing has ended.':p?'Last updated '+new Date(p.updated_at).toLocaleString():'Share your approximate location on the family tracker.';const link=$('checkin-map');link.hidden=!p;if(p)link.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.lat+','+p.lng);else link.removeAttribute('href');renderLocationMap(p);$('share-location').disabled=!!data?.closed;$('auto-checkin').disabled=!!data?.closed;}
async function loadCheckin(){try{renderCheckin(await api('asia-location'));}catch(e){$('checkin-status').textContent=e.message;}}
let checkinBusy=false;
async function shareLocation(){
 if(checkinBusy||!isSignedIn)return;
 if(!navigator.geolocation){$('checkin-status').textContent='Location is unavailable in this browser.';return;}
 checkinBusy=true;$('share-location').disabled=true;$('checkin-status').textContent='Getting approximate location…';
 try{
 const position=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:false,timeout:12000,maximumAge:0}));
 const lat=Math.round(position.coords.latitude*100)/100,lng=Math.round(position.coords.longitude*100)/100;
 const result=await api('asia-location-update',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat,lng,consent:true})});
 renderCheckin(result);$('checkin-status').textContent='Location shared with family.';
 }catch(e){$('checkin-status').textContent=e.code===1?'Location permission denied. Allow location in your browser settings to share.':e.code===2||e.code===3?'Could not get your location. Try again.':e.message||'Could not share location.';}
 finally{checkinBusy=false;$('share-location').disabled=false;}
}
function initializeCheckin(){try{$('auto-checkin').checked=localStorage.getItem(CHECKIN_PREF)==='yes';}catch{};loadCheckin().then(()=>{if($('auto-checkin').checked&&!$('auto-checkin').disabled)shareLocation();});}
$('share-location').onclick=shareLocation;
$('auto-checkin').onchange=()=>{try{localStorage.setItem(CHECKIN_PREF,$('auto-checkin').checked?'yes':'no')}catch{};if($('auto-checkin').checked)shareLocation();};
$('clear-location').onclick=async()=>{if(checkinBusy)return;try{$('auto-checkin').checked=false;localStorage.setItem(CHECKIN_PREF,'no');}catch{};try{await api('asia-location-clear',{method:'POST'});renderCheckin({location:null});$('checkin-status').textContent='Shared location cleared. Automatic updates are off on this device.';}catch(e){$('checkin-status').textContent=e.message;}};

// Use the same publicly embedded Maps JavaScript client as the Italy tracker.
const GOOGLE_MAPS_SCRIPT="https://maps.googleapis.com/maps/api/js?key=AIzaSyAplgT01JK_CZAPbcyVyn8muBnY-Z4KeRY";
let sharedGoogleMap=null, sharedMarker=null, sharedCircle=null, mapsLoading=null, lastMapCoords='', mapGeneration=0;
function loadGoogleMaps(){
 if(window.google?.maps?.Map)return Promise.resolve(window.google.maps);
 if(mapsLoading)return mapsLoading;
 mapsLoading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  const timeout=setTimeout(()=>reject(new Error('Map loading timed out')),15000);
  const fail=()=>{clearTimeout(timeout);reject(new Error('Google Maps could not load'));};
  window.gm_authFailure=()=>{fail();$('map-status').textContent='Google Maps is unavailable. Use Open in Google Maps below.';$('map-status').hidden=false;$('location-map').hidden=true;};
  window.asiaGoogleMapReady=()=>{clearTimeout(timeout);window.google?.maps?.Map?resolve(window.google.maps):fail();};
  script.async=true;script.onerror=fail;
  script.src=GOOGLE_MAPS_SCRIPT+'&loading=async&callback=asiaGoogleMapReady&v=weekly';
  document.head.append(script);
 });
 return mapsLoading;
}
async function renderLocationMap(p){
 const frame=$('location-map'),status=$('map-status'), generation=++mapGeneration;
 const lat=p?.lat,lng=p?.lng;
 if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){
  frame.hidden=true;status.hidden=true;sharedMarker?.setMap(null);sharedCircle?.setMap(null);lastMapCoords='';return;
 }
 const coords=lat+','+lng,pos={lat,lng};if(sharedGoogleMap&&coords===lastMapCoords&&!frame.hidden)return;
 status.hidden=false;status.textContent='Loading Google Maps…';
 try{
  const maps=await loadGoogleMaps();if(generation!==mapGeneration)return;
  frame.hidden=false;
  if(!sharedGoogleMap){
   sharedGoogleMap=new maps.Map(frame,{center:pos,zoom:12,mapTypeControl:false,streetViewControl:false,fullscreenControl:true,gestureHandling:'cooperative'});
   sharedMarker=new maps.Marker({map:sharedGoogleMap,position:pos,title:'Last shared approximate location'});
   sharedCircle=new maps.Circle({map:sharedGoogleMap,center:pos,radius:750,strokeColor:'#2563eb',strokeOpacity:.6,strokeWeight:1,fillColor:'#60a5fa',fillOpacity:.13,clickable:false});
  }else{
   sharedGoogleMap.setCenter(pos);sharedMarker.setPosition(pos);sharedMarker.setMap(sharedGoogleMap);sharedCircle.setCenter(pos);sharedCircle.setMap(sharedGoogleMap);
  }
  lastMapCoords=coords;status.hidden=true;
 }catch{if(generation!==mapGeneration)return;frame.hidden=true;status.textContent='Google Maps is unavailable. Use Open in Google Maps below.';status.hidden=false;}
}
