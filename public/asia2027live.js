'use strict';
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
const api=async(action,options={})=>{const res=await fetch('/api/locations?action=asia-family-'+action,{credentials:'same-origin',cache:'no-store',...options});const data=await res.json();if(!res.ok)throw Object.assign(new Error(data.error||'Request failed'),{status:res.status});return data;};
let progress=null,photos=[],shownPhotos=[],photoIndex=0;
function showError(message){$('auth-error').textContent=message;$('auth-error').style.display='block';}
function renderProgress() {
  $('stations').replaceChildren();$('itinerary').replaceChildren();
  if(!progress){$('trip-message').hidden=false;$('trip-message').textContent='The family tracker is not configured yet.';return;}
  $('trip-title').textContent='Follow our Asia adventure';$('trip-subtitle').textContent='Vietnam · Japan · South Korea · Travel updates for family and friends';
  $('trip-now').textContent=progress.status==='Upcoming'?'Countdown · '+progress.daysUntil+' days to go':progress.status==='Home'?'Welcome home!':'Scheduled destination · '+progress.city;
  $('countdown').textContent=progress.status==='Upcoming'?progress.daysUntil+' days to go':progress.city;
  $('progress-fill').style.width=progress.progress+'%';
  for(const p of progress.route){const scene=({vietnam:'vn',osaka:'jp',tokyo:'jp',korea:'kr'})[p.id];
   const a=el('a','station');a.href='#phase-'+p.id;if(scene)a.dataset.scene=scene;if(p.stage==='current')a.classList.add('active');a.append(el('strong','',p.icon+' '+p.city),el('small','',p.label));$('stations').append(a);
   const row=el('article','route-card '+p.stage);row.id='phase-'+p.id;const info=el('div');info.append(el('strong','',p.icon+' '+p.city),el('p','',p.label));row.append(info,el('span','route-stage',p.stage));$('itinerary').append(row);
  }
  updateClock();
}
function updateClock(){if(!progress)return;try{$('clock-time').textContent=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:progress.tz}).format(Date.now());$('clock-city').textContent=progress.city;}catch{}}
async function updateProgress(){const data=await api('progress');progress=data.progress;renderProgress();await loadCheckin();}
async function showTracker(){await updateProgress();$('auth-screen').style.display='none';$('schedule-wrap').style.display='block';$('signout-bar').style.display='flex';await loadPhotos();setInterval(updateClock,30000);setInterval(()=>updateProgress().catch(()=>{}),300000);}
$('family-login').addEventListener('submit',async e=>{e.preventDefault();const password=$('family-password').value;$('family-password').value='';$('auth-loading').style.display='block';$('auth-error').style.display='none';const b=e.currentTarget.querySelector('button');b.disabled=true;try{await api('auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});await showTracker();}catch(err){showError(err.message);}finally{b.disabled=false;$('auth-loading').style.display='none';}});
function fmtDate(date){const d=new Date(date);return Number.isNaN(+d)?'Unknown date':new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(d);}
function renderPhotos(){const filter=$('photo-filter').value;shownPhotos=filter==='all'||!filter?photos:photos.filter(p=>fmtDate(p.date)===filter);$('photo-grid').replaceChildren();for(const [i,p] of shownPhotos.entries()){const b=el('button','photo-tile');b.type='button';b.setAttribute('aria-label',(p.type==='video'?'View video':'View photo')+' '+fmtDate(p.date));if(p.thumb){const img=el('img');img.src=p.thumb;img.alt='';img.loading='lazy';b.append(img);}if(p.type==='video')b.append(el('span','','▶ Video'));b.addEventListener('click',()=>openPhoto(i));$('photo-grid').append(b);}}
async function loadPhotos(){const b=$('refresh-photos-btn');b.disabled=true;$('album-state').textContent='Syncing iCloud…';try{const data=await api('asia-photos');photos=data.photos||[];const sel=$('photo-filter'),prev=sel.value;sel.replaceChildren(new Option('All dates','all'));for(const date of [...new Set(photos.map(p=>fmtDate(p.date)))])sel.add(new Option(date,date));if([...sel.options].some(o=>o.value===prev))sel.value=prev;$('photo-filter-label').hidden=!photos.length;$('album-state').textContent=!data.configured?'Shared album is not connected yet.':!photos.length?'The album is connected. Add photos from either iPhone to see them here.':photos.length+' photos and videos · Synced just now';renderPhotos();}catch(e){$('album-state').textContent=e.message;}finally{b.disabled=false;}}
function openPhoto(i){if(!shownPhotos.length)return;photoIndex=(i+shownPhotos.length)%shownPhotos.length;const p=shownPhotos[photoIndex],viewer=$('photo-viewer');viewer.replaceChildren();const node=el(p.type==='video'?'video':'img');node.src=p.url;if(p.type==='video'){node.controls=true;node.playsInline=true;if(p.thumb)node.poster=p.thumb;}else node.alt='Shared trip photo';viewer.append(node);$('photo-caption').textContent=(p.caption?p.caption+' · ':'')+fmtDate(p.date);if(!$('photo-dialog').open)$('photo-dialog').showModal();}
$('prev-photo').onclick=()=>openPhoto(photoIndex-1);$('next-photo').onclick=()=>openPhoto(photoIndex+1);$('close-photo').onclick=()=>$('photo-dialog').close();$('photo-dialog').addEventListener('close',()=>$('photo-viewer').replaceChildren());$('photo-dialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft')openPhoto(photoIndex-1);if(e.key==='ArrowRight')openPhoto(photoIndex+1);});

$('photo-filter').addEventListener('change',renderPhotos);$('refresh-photos-btn').onclick=loadPhotos;$('today').onclick=()=>{const current=progress?.route?.find(x=>x.stage==='current');(current?$('phase-'+current.id):$('stations'))?.scrollIntoView({behavior:'smooth'});};
$('signout-btn').onclick=async()=>{try{await api('logout',{method:'POST'});location.reload();}catch(e){alert(e.message);}};
try{document.body.classList.toggle('dark',localStorage.getItem('asia2027-theme')!=='light');}catch{}
$('theme').onclick=()=>{document.body.classList.toggle('dark');try{localStorage.setItem('asia2027-theme',document.body.classList.contains('dark')?'dark':'light');}catch{}};
window.addEventListener('load',async()=>{try{await showTracker();}catch(e){if(e.status!==401)showError(e.message);}});

async function loadCheckin(){const b=$('refresh-location');b.disabled=true;try{const d=await api('location');const p=d.location;$('checkin-city').textContent=p?.city||'Waiting for a location update';$('checkin-time').textContent=d.closed?'Location sharing has ended.':p?'Last updated '+new Date(p.updated_at).toLocaleString():'David or Amanda can update from their private itinerary.';const link=$('checkin-map');link.hidden=!p;if(p)link.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.lat+','+p.lng);else link.removeAttribute('href');renderLocationMap(p);}catch(e){$('checkin-time').textContent=e.message;}finally{b.disabled=false;}}
$('refresh-location').onclick=loadCheckin;

// Load the map only after authorized family data is returned, never on login.
function renderLocationMap(p){
 const frame=$('location-map');
 const lat=p?.lat,lng=p?.lng;
 if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){frame.hidden=true;frame.removeAttribute('src');return;}
 const lonSpan=Math.min(0.35,0.055/Math.max(0.2,Math.cos(lat*Math.PI/180)));
 const params=new URLSearchParams({
  bbox:[Math.max(-180,lng-lonSpan),Math.max(-85,lat-0.045),Math.min(180,lng+lonSpan),Math.min(85,lat+0.045)].map(v=>v.toFixed(5)).join(','),
  layer:'mapnik',marker:lat+','+lng
 });
 const url='https://www.openstreetmap.org/export/embed.html?'+params;
 if(frame.getAttribute('src')!==url)frame.src=url;
 frame.hidden=false;
}
