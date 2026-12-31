'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const design={
  depart:{short:'SFO',label:'Depart SF',color:'#a6bbc8'},
  pacific:{short:'Taipei',label:'Taipei / flight',color:'#7bd8d6'},
  vietnam:{short:'Vietnam',label:'Vietnam',color:'#fb947e'},
  osaka:{short:'Kansai',label:'Osaka & Kobe',color:'#f6c276'},
  tokyo:{short:'Tokyo',label:'Tokyo',color:'#9ab9f1'},
  korea:{short:'Korea',label:'Korea',color:'#c1a6ef'},
  home:{short:'Home',label:'Home',color:'#9cd5ae'}
 };
 let signature='';
 function geometry(phases){
  if(!phases?.length)return [];
  const hasWeights=phases.every(p=>Number.isFinite(p.timelineStart)&&Number.isFinite(p.timelineWidth));
  if(hasWeights)return phases.map(p=>({...p,left:Math.max(0,Math.min(100,p.timelineStart)),width:Math.max(0,Math.min(100-p.timelineStart,p.timelineWidth))}));
  const start=Date.parse(phases[0].start),end=Date.parse(phases.at(-1).end);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return [];
  const percent=x=>Math.max(0,Math.min(100,(Date.parse(x)-start)/(end-start)*100));
  return phases.map(p=>({...p,left:percent(p.start),width:Math.max(0,percent(p.end)-percent(p.start))}));
 }
 function render(phases){
  const rows=geometry(phases);const newSignature=JSON.stringify(rows.map(p=>[p.id,p.left,p.width,p.city]));
  if(signature===newSignature)return;
  const track=$('timeline-segments'),key=$('timeline-key');if(!track||!key)return;
  track.replaceChildren();key.replaceChildren();signature=newSignature;
  for(const p of rows){
   if(!p.id||!Number.isFinite(p.left)||!Number.isFinite(p.width))continue;
   const d=design[p.id]||{short:p.city,label:p.city,color:'#b6c7db'};
   const seg=document.createElement('div');seg.className='timeline-segment';seg.dataset.phase=p.id;seg.style.left=p.left+'%';seg.style.width=p.width+'%';seg.style.setProperty('--segment-color',d.color);seg.title=d.label+' · '+p.label;
   if(p.width>=9){const label=document.createElement('span');label.textContent=d.short;seg.append(label);}
   track.append(seg);
   const a=document.createElement('a');a.href='#phase-'+p.id;a.dataset.phase=p.id;a.style.setProperty('--segment-color',d.color);a.title=p.label;
   const dot=document.createElement('span');dot.className='key-dot';dot.setAttribute('aria-hidden','true');a.append(dot,document.createTextNode(d.label));key.append(a);
  }
 }
 function update(percent,current,complete=[]){
  const pct=Math.max(0,Math.min(100,Number(percent)||0));const progress=$('trip-progress'),fill=$('progress-fill'),pin=$('progress-pin');
  if(progress)progress.setAttribute('aria-valuenow',String(Math.round(pct)));
  if(fill)fill.style.width=pct+'%';if(pin)pin.style.left=pct+'%';
  for(const el of document.querySelectorAll('#timeline-segments [data-phase],#timeline-key [data-phase]')){
   el.classList.toggle('current',el.dataset.phase===current);
   el.classList.toggle('complete',complete.includes(el.dataset.phase));
   if(el.tagName==='A'){if(el.dataset.phase===current)el.setAttribute('aria-current','location');else el.removeAttribute('aria-current');}
  }
 }
 window.AsiaTimeline={render,update,geometry};
})();
