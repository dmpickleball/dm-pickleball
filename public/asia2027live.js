'use strict';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
const api=async(action,options={})=>{const res=await fetch('/api/locations?action=asia-family-'+action,{credentials:'same-origin',cache:'no-store',...options});const data=await res.json();if(!res.ok)throw Object.assign(new Error(data.error||'Request failed'),{status:res.status});return data;};
let progress=null,photos=[],shownPhotos=[],photoIndex=0,lastActivePhase=null;
function showError(message){$('auth-error').textContent=message;$('auth-error').style.display='block';}
function renderProgress() {
  $('stations').replaceChildren();$('itinerary').replaceChildren();
  if(!progress){$('trip-message').hidden=false;$('trip-message').textContent='The family tracker is not configured yet.';return;}
  $('trip-title').textContent='Follow our Asia adventure';$('trip-subtitle').textContent='Vietnam · Japan · South Korea · Travel updates for family and friends';
  $('trip-now').textContent=progress.status==='Upcoming'?'Countdown · '+progress.daysUntil+' days to go':progress.status==='Home'?'Welcome home!':'Scheduled destination · '+progress.city;
  $('countdown').textContent=progress.status==='Upcoming'?progress.daysUntil+' days to go':progress.city;
  window.AsiaTimeline?.render(progress.route);window.AsiaTimeline?.update(progress.progress,progress.route.find(p=>p.stage==='current')?.id,progress.route.filter(p=>p.stage==='complete').map(p=>p.id));
  $('trip-day-label').textContent=progress.status==='Upcoming'?'START · '+progress.totalDays+' travel days':progress.status==='Home'?'COMPLETE · '+progress.totalDays+' travel days':'DAY '+progress.day+' OF '+progress.totalDays;
  for(const p of progress.route){const scene=({vietnam:'vn',osaka:'jp',tokyo:'jp',korea:'kr'})[p.id];
   const a=el('a','station');a.href='#phase-'+p.id;if(scene)a.dataset.scene=scene;if(p.stage==='current')a.classList.add('active');a.dataset.phase=p.id;a.append(el('strong','',p.icon+' '+p.city),el('small','',p.label));if(p.stage==='current')a.append(el('span','station-now','📍 Scheduled now'));$('stations').append(a);
   const row=el('article','route-card '+p.stage);row.id='phase-'+p.id;const info=el('div');info.append(el('strong','',p.icon+' '+p.city),el('p','',p.label));row.append(info,el('span','route-stage',p.stage==='complete'?'✓ Visited':p.stage==='current'?'📍 Scheduled now':'Upcoming'));$('itinerary').append(row);
  }
  const active=progress.route.find(p=>p.stage==='current');
  if(active&&lastActivePhase!==active.id){const selected=$('stations').querySelector('.active'),nav=$('stations');if(selected)nav.scrollTo({left:selected.offsetLeft-nav.offsetLeft-(nav.clientWidth-selected.clientWidth)/2,behavior:'smooth'});}
  lastActivePhase=active?.id||null;
  updateClock();
}
function updateClock(){if(!progress)return;try{$('clock-time').textContent=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:progress.tz}).format(Date.now());$('clock-city').textContent=progress.city;}catch{}}
async function updateProgress(){const data=await api('progress');progress=data.progress;renderProgress();await loadCheckin();}
async function showTracker(){await updateProgress();$('auth-screen').style.display='none';$('schedule-wrap').style.display='block';$('signout-bar').style.display='flex';window.AsiaDiscussion?.init(false);await loadPhotos();setInterval(updateClock,30000);setInterval(()=>{if(!document.hidden)loadCheckin();},60000);setInterval(()=>{if(!document.hidden){updateProgress().catch(()=>{});if(!$('photo-dialog').open){loadPhotos();window.AsiaDiscussion?.refresh();}}},300000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){loadCheckin();if(!$('photo-dialog').open)loadPhotos();}});}
$('family-login').addEventListener('submit',async e=>{e.preventDefault();const password=$('family-password').value;$('family-password').value='';$('auth-loading').style.display='block';$('auth-error').style.display='none';const b=e.currentTarget.querySelector('button');b.disabled=true;try{await api('auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});await showTracker();}catch(err){showError(err.message);}finally{b.disabled=false;$('auth-loading').style.display='none';}});
function fmtDate(date){const d=new Date(date);return Number.isNaN(+d)?'Unknown date':new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',}).format(d);}
function renderPhotos(){const filter=$('photo-filter').value;shownPhotos=filter==='all'||!filter?photos:photos.filter(p=>fmtDate(p.date)===filter);$('photo-grid').replaceChildren();for(const [i,p] of shownPhotos.entries()){const b=el('button','photo-tile');b.type='button';b.setAttribute('aria-label',(p.type==='video'?'View video':'View photo')+' '+fmtDate(p.date));if(p.thumb){const img=el('img');img.src=p.thumb;img.alt='';img.loading='lazy';b.append(img);}if(p.type==='video')b.append(el('span','','▶ Video'));b.addEventListener('click',()=>openPhoto(i));$('photo-grid').append(b);}}
async function loadPhotos(){const b=$('refresh-photos-btn');b.disabled=true;$('album-state').textContent='Syncing iCloud…';try{const data=await api('photos');photos=data.photos||[];const sel=$('photo-filter'),prev=sel.value;sel.replaceChildren(new Option('All dates','all'));for(const date of [...new Set(photos.map(p=>fmtDate(p.date)))])sel.add(new Option(date,date));if([...sel.options].some(o=>o.value===prev))sel.value=prev;$('photo-filter-label').hidden=!photos.length;$('album-state').textContent=!data.configured?'Shared album is not connected yet.':!photos.length?'The album is connected. Add photos from either iPhone to see them here.':photos.length+' photos and videos · Synced just now';renderPhotos();}catch(e){$('album-state').textContent=e.message;}finally{b.disabled=false;}}
function openPhoto(i){if(!shownPhotos.length)return;photoIndex=(i+shownPhotos.length)%shownPhotos.length;const p=shownPhotos[photoIndex],viewer=$('photo-viewer');viewer.replaceChildren();const node=el(p.type==='video'?'video':'img');node.src=p.url;if(p.type==='video'){node.controls=true;node.playsInline=true;if(p.thumb)node.poster=p.thumb;}else node.alt='Shared trip photo';viewer.append(node);$('photo-caption').textContent=(p.caption?p.caption+' · ':'')+fmtDate(p.date);if(!$('photo-dialog').open)$('photo-dialog').showModal();window.AsiaDiscussion?.openPhoto(p.guid);}
$('prev-photo').onclick=()=>openPhoto(photoIndex-1);$('next-photo').onclick=()=>openPhoto(photoIndex+1);$('close-photo').onclick=()=>$('photo-dialog').close();$('photo-dialog').addEventListener('close',()=>{$('photo-viewer').replaceChildren();window.AsiaDiscussion?.closePhoto();});$('photo-dialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft')openPhoto(photoIndex-1);if(e.key==='ArrowRight')openPhoto(photoIndex+1);});

$('photo-filter').addEventListener('change',renderPhotos);$('refresh-photos-btn').onclick=loadPhotos;$('today').onclick=()=>{const current=progress?.route?.find(x=>x.stage==='current');(current?$('phase-'+current.id):$('stations'))?.scrollIntoView({behavior:'smooth'});};
$('signout-btn').onclick=async()=>{try{await api('logout',{method:'POST'});location.reload();}catch(e){alert(e.message);}};
try{document.body.classList.toggle('dark',localStorage.getItem('asia2027-theme')!=='light');}catch{}
$('theme').onclick=()=>{document.body.classList.toggle('dark');try{localStorage.setItem('asia2027-theme',document.body.classList.contains('dark')?'dark':'light');}catch{}};
window.addEventListener('load',async()=>{try{await showTracker();}catch(e){if(e.status!==401)showError(e.message);}});

async function loadCheckin(){try{const d=await api('location');const p=d.location;$('checkin-city').textContent=p?.city||'Waiting for a location update';$('checkin-time').textContent=d.closed?'Location sharing has ended.':p?'Last updated '+new Date(p.updated_at).toLocaleString():'David or Amanda can update from their private itinerary.';const link=$('checkin-map');link.hidden=!p;if(p)link.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.lat+','+p.lng);else link.removeAttribute('href');renderLocationMap(p);}catch(e){$('checkin-time').textContent=e.message;}}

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
