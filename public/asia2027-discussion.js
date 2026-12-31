'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const node=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
 let privateMode=false,activeGuid=null,mainGen=0,photoGen=0,photosByGuid=new Map(),openFromComment=null;
 const stamp=d=>{const dt=new Date(d);return isNaN(dt)?'':new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(dt)};
 async function api(action,body,query=''){
  const prefix=privateMode?'asia-':'asia-family-';
  const r=await fetch('/api/locations?action='+prefix+action+query,{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const d=await r.json();if(!r.ok)throw Error(d.error||'Something went wrong.');return d;
 }
 function commentCard(c,refresh,all=false){
  const item=node('article','guest-note');const header=node('div','guest-note-head');
  header.append(node('strong','',c.name),node('small','',stamp(c.created_at)));if(all&&c.guid)header.append(node('span','guest-chip','Photo comment'));
  item.append(header,node('p','guest-message',c.message));
  if(all&&c.guid&&photosByGuid.has(c.guid)){
   const photo=photosByGuid.get(c.guid),link=node('button','guest-secondary guest-photo-link','View photo');link.type='button';link.onclick=()=>openFromComment?.(c.guid);
   if(photo.thumb){const img=node('img','comment-photo-thumb');img.src=photo.thumb;img.loading='lazy';img.alt='Commented photo';link.prepend(img);}
   item.append(link);
  }
  if(c.reply){const reply=node('div','guest-reply');reply.append(node('strong','',c.reply_by||'Traveler'),node('small','',stamp(c.reply_at)),node('p','guest-message',c.reply));item.append(reply);}
  if(privateMode){
   const form=node('form','guest-reply-form');const box=node('textarea');box.placeholder=c.reply?'Edit reply':'Write a reply…';box.maxLength=800;box.required=true;if(c.reply)box.value=c.reply;const submit=node('button','action-button',c.reply?'Save reply':'Reply');submit.type='submit';
   const controls=node('div','guest-note-actions');controls.append(submit);
   if(c.reply){const removeReply=node('button','guest-secondary','Remove reply');removeReply.type='button';removeReply.onclick=async()=>{if(!confirm('Remove this reply?'))return;try{await api('comment-delete-reply',{id:c.id});await refresh();}catch(e){alert(e.message);}};controls.append(removeReply);}
   const del=node('button','guest-secondary','Delete comment');del.type='button';del.onclick=async()=>{if(!confirm('Delete this comment from both trip pages?'))return;try{await api('comment-delete',{id:c.id});await refresh();}catch(e){alert(e.message);}};
   controls.append(del);form.append(box,controls);form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await api('comment-reply',{id:c.id,reply:box.value});await refresh();}catch(err){alert(err.message);}finally{submit.disabled=false;}};item.append(form);
  }
  return item;
 }
 async function loadMain(){
  const gen=++mainGen,status=$('guestbook-status');
  try{
   const d=await api('comments');if(gen!==mainGen)return;
   const list=$('guestbook-list');list.replaceChildren();const comments=d.comments||[];
   const general=comments.filter(c=>!c.guid),photo=comments.filter(c=>c.guid);
   for(const c of general)list.append(commentCard(c,loadMain));
   if(privateMode&&photo.length){list.append(node('h3','guest-subheading','Photo comments'));for(const c of photo)list.append(commentCard(c,loadMain,true));}
   status.textContent=comments.length?comments.length+' comment'+(comments.length===1?'':'s'):'No comments yet. Leave the first note!';
   $('guestbook-count').textContent=comments.length?String(comments.length):'';
  }catch(e){if(gen===mainGen)status.textContent=e.message;}
 }
 async function loadPhoto(guid=activeGuid){
  if(!guid)return;activeGuid=guid;const gen=++photoGen,status=$('photo-discussion-status'),list=$('photo-discussion-list');status.textContent='Loading comments…';list.replaceChildren();
  try{const d=await api('comments',null,'&guid='+encodeURIComponent(guid));if(gen!==photoGen||activeGuid!==guid)return;const comments=d.comments||[];
   for(const c of comments)list.append(commentCard(c,async()=>{await loadPhoto(guid);await loadMain();}));
   status.textContent=comments.length?comments.length+' comment'+(comments.length===1?'':'s'):'No comments yet.';
  }catch(e){if(gen===photoGen)status.textContent=e.message;}
 }
 function bindForm(id,photo){
  const form=$(id);if(!form)return;
  const name=form.querySelector('[name=name]'),message=form.querySelector('[name=message]'),button=form.querySelector('button[type=submit]'),status=form.querySelector('[role=status]');
  try{name.value=localStorage.getItem('asia2027-guest-name')||'';}catch{}
  form.addEventListener('submit',async e=>{e.preventDefault();if(photo&&!activeGuid)return;button.disabled=true;status.textContent='Posting…';
   try{await api('comment-add',{name:name.value,message:message.value,guid:photo?activeGuid:null});try{localStorage.setItem('asia2027-guest-name',name.value.trim());}catch{}for(const n of document.querySelectorAll('.guest-form [name=name]'))n.value=name.value.trim();message.value='';status.textContent='Posted!';await (photo?loadPhoto():loadMain());if(photo)await loadMain();}
   catch(err){status.textContent=err.message;}finally{button.disabled=false;}
  });
 }
 let initialized=false;
 function init(isPrivate){
  privateMode=isPrivate;if(!initialized){bindForm('guestbook-form',false);bindForm('photo-discussion-form',true);$('refresh-guestbook').onclick=loadMain;initialized=true;}loadMain();
 }
 window.AsiaDiscussion={init,refresh:loadMain,setPhotos(photos,open){photosByGuid=new Map((photos||[]).map(p=>[p.guid,p]));openFromComment=open;if(privateMode)loadMain();},openPhoto(guid){activeGuid=guid;loadPhoto(guid);},closePhoto(){activeGuid=null;photoGen++;$('photo-discussion-list').replaceChildren();}};
})();
