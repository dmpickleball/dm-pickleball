// Separate encrypted records in the site's existing durable Supabase store.
// Italy's cache uses exactly id=italy2026; Asia never reads or modifies it.
// No schema migration or new service is required. Each comment has its own row
// so concurrent posts cannot overwrite one another.
import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from 'node:crypto';
const PREFIX='asia2027-discussion-';
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const GUID=/^[^\x00-\x1f\x7f]{1,256}$/;
function secret(){return createHash('sha256').update('asia-discussion-v1:'+process.env.ASIA_2027_SESSION_SECRET).digest();}
function rowId(id){if(!ID.test(id||''))throw Error('Invalid comment');return PREFIX+id;}
export function validGuid(guid){return guid==null||guid===''||typeof guid==='string'&&GUID.test(guid);}
export function validateComment(body){
 const name=typeof body?.name==='string'?body.name.trim():'', message=typeof body?.message==='string'?body.message.trim():'',guid=body?.guid||null;
 if(!name||name.length>60||!message||message.length>800||!validGuid(guid))return null;
 return {name,message,guid};
}
export function encryptComment(comment){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',secret(),iv);cipher.setAAD(Buffer.from(rowId(comment.id)));
 const payload=Buffer.concat([cipher.update(JSON.stringify(comment),'utf8'),cipher.final()]);
 return {v:1,iv:iv.toString('base64url'),tag:cipher.getAuthTag().toString('base64url'),ciphertext:payload.toString('base64url')};
}
export function decryptComment(row){
 try{
  if(!row?.id?.startsWith(PREFIX))return null;
  const id=row.id.slice(PREFIX.length);if(!ID.test(id))return null;
  const sealed=row.photos?.[0];if(sealed?.v!==1)return null;
  const cipher=createDecipheriv('aes-256-gcm',secret(),Buffer.from(sealed.iv,'base64url'));cipher.setAAD(Buffer.from(row.id));cipher.setAuthTag(Buffer.from(sealed.tag,'base64url'));
  const result=JSON.parse(Buffer.concat([cipher.update(Buffer.from(sealed.ciphertext,'base64url')),cipher.final()]).toString('utf8'));
  if(result.id!==id||!validateComment(result)||typeof result.created_at!=='string')return null;
  return result;
 }catch{return null;}
}
export function discussionStore(supabase){
 const table=()=>supabase.from('photo_cache');
 async function get(id){
  const {data,error}=await table().select('id,photos,updated_at').eq('id',rowId(id)).maybeSingle();
  if(error)throw Error('Discussion storage unavailable');
  return decryptComment(data);
 }
 async function save(comment,insert=false){
  const row={id:rowId(comment.id),photos:[encryptComment(comment)],updated_at:new Date().toISOString(),photo_count:0};
  const op=insert?table().insert(row):table().update(row).eq('id',row.id);
  const {error}=await op;
  if(error)throw Error('Discussion storage unavailable');
  return comment;
 }
 return {
  async list(guid,all=false){
   const {data,error}=await table().select('id,photos,updated_at').like('id',PREFIX+'%').order('updated_at',{ascending:false}).limit(500);
   if(error)throw Error('Discussion storage unavailable');
   return (data||[]).map(decryptComment).filter(c=>c&&(all||c.guid===(guid||null))).sort((a,b)=>a.created_at.localeCompare(b.created_at));
  },
  async add(data){return save({id:randomUUID(),...data,created_at:new Date().toISOString(),reply:null,reply_at:null,reply_by:null},true);},
  async reply(id,message,by){const c=await get(id);if(!c)return null;return save({...c,reply:message,reply_at:message?new Date().toISOString():null,reply_by:message?by:null});},
  async remove(id){const {error}=await table().delete().eq('id',rowId(id));if(error)throw Error('Discussion storage unavailable');return true;}
 };
}
