'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const node=(tag,cls,value)=>{const element=document.createElement(tag);if(cls)element.className=cls;if(value!==undefined)element.textContent=value;return element;};
 const link=(label,url)=>{const a=node('a','',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
 const base='/api/locations?action=asia-document&id=';
 async function load(){
  const status=$('confirmations-status'),list=$('confirmations-list'),save=$('download-confirmations'),plan=$('planning-reference');
  if(!status||!list||!save)return;
  status.textContent='Loading confirmations…';list.replaceChildren();save.hidden=true;
  try{
   const response=await fetch('/api/locations?action=asia-documents',{credentials:'same-origin',cache:'no-store'});
   if(!response.ok)throw new Error(response.status===401?'Sign in to see confirmations.':'Confirmations temporarily unavailable.');
   const {documents,planningLink}=await response.json();
   if(plan){plan.hidden=true;plan.replaceChildren();try{const url=new URL(planningLink?.url);if(url.origin==='https://docs.google.com'&&url.pathname.startsWith('/spreadsheets/d/')){plan.append(link((planningLink.label||'Original planning spreadsheet')+' ↗',url.href),document.createTextNode(' · Google access required'));plan.hidden=false;}}catch{}}
   for(const doc of documents||[]){
    if(!/^[a-z0-9][a-z0-9-]{0,63}$/.test(doc.id))continue;
    const card=node('article','confirmation-card');
    card.append(node('p','trip-kicker',(doc.kind==='flight'?'✈ Flight':'🏨 Hotel')+' · '+doc.date),node('h3','',doc.title));
    for(const item of doc.summary||[])card.append(node('p','',item));
    if(doc.note)card.append(node('p','confirmation-note',doc.note));
    const actions=node('div','confirmation-actions');const url=base+encodeURIComponent(doc.id);
    actions.append(link('Open confirmation ↗',url),link('↓ Save copy',url+'&download=1'));
    try{const original=new URL(doc.sourceUrl);if(original.origin==='https://mail.google.com'&&original.pathname.startsWith('/mail/'))actions.append(link('Original Gmail ↗',original.href));}catch{}
    card.append(actions);list.append(card);
   }
   status.textContent=list.children.length?list.children.length+' confirmation emails · Only signed-in travelers':'No confirmation emails have been added.';
   save.hidden=!list.children.length;
  }catch(error){status.textContent=error.message;}
 }
 window.AsiaDocuments={load};
})();
