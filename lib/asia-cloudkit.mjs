// iOS 27+ public Shared Albums use CloudKit anonymous access. Only the
// configured share key is used; no Apple Account credentials are required.
const DB='/database/1/com.apple.photos.cloud/production';
const ROOT='https://ckdatabasews.icloud.com';
const HEADERS={'Content-Type':'text/plain','Accept':'application/json','Origin':'https://www.icloud.com'};
const field=(record,name)=>record?.fields?.[name]?.value;
const removed=r=>!!(r?.deleted||field(r,'isDeleted')||field(r,'isExpunged')||field(r,'isHidden'));
const videoTypes=new Set(['com.apple.quicktime-movie','public.mpeg-4','public.movie','com.apple.m4v-video']);
async function post(url,payload,signal){
  const response=await fetch(url,{method:'POST',headers:HEADERS,body:JSON.stringify(payload),signal,redirect:'error'});
  if(!response.ok)throw Object.assign(new Error('Shared album request failed'),{status:response.status});
  return response.json();
}
function mediaURL(asset,master,fields) {
  for(const name of fields)for(const record of [asset,master]){
    const resource=field(record,name);
    if(typeof resource?.downloadURL!=='string')continue;
    const fileType=field(record,name.replace('Res','FileType'))||'file';
    try{
      const u=new URL(resource.downloadURL.replaceAll('${f}',encodeURIComponent(fileType)));
      // Never send share tokens to arbitrary domains or expose non-HTTPS URLs.
      if(u.protocol==='https:'&&!u.username&&!u.password&&/(^|\.)(icloud-content\.com|icloud\.com)$/i.test(u.hostname))return u.href;
    }catch{}
  }
  return '';
}
function photoDate(asset,master){
  const raw=field(asset,'assetDate')??field(master,'originalCreationDate')??field(asset,'addedDate');
  if(raw===undefined||raw===null)return '';
  try{let n=typeof raw==='number'?raw:Date.parse(raw);if(n>0&&n<1e12)n*=1000;return new Date(n).toISOString();}catch{return '';}
}
export async function fetchCloudKitAlbum(shareKey,signal=AbortSignal.timeout(8500)){
  if(!/^[A-Za-z0-9_-]{20,40}$/.test(shareKey))throw new Error('Invalid share key');
  const resolve=new URL(ROOT+DB+'/public/records/resolve');
  resolve.searchParams.set('remapEnums','true');resolve.searchParams.set('sharing_url_key',shareKey);
  const data=await post(resolve,{shortGUIDs:[{value:shareKey}]},signal);
  const album=data.results?.[0],access=album?.anonymousPublicAccess;
  if(!access?.token||!access?.databasePartition||!album?.zoneID)throw new Error('Album unavailable');
  const partition=new URL(access.databasePartition);
  if(partition.protocol!=='https:'||!/^p\d+-ckdatabasews\.icloud\.com$/i.test(partition.hostname))throw new Error('Unexpected Apple partition');
  const endpoint=path=>{
    const url=new URL(partition.origin+DB+'/shared/'+path);
    url.searchParams.set('remapEnums','true');url.searchParams.set('sharing_url_key',shareKey);
    url.searchParams.set('publicAccessAuthToken',access.token);return url;
  };
  const records=new Map();let rank=0;
  // Each page contains assets plus their linked masters. Rank counts assets.
  for(let page=0;page<12&&rank<1000;page++){
    const response=await post(endpoint('records/query'),{
      query:{recordType:'CPLAssetAndMasterByAssetDateWithoutHiddenOrDeleted',filterBy:[
        {fieldName:'startRank',comparator:'EQUALS',fieldValue:{type:'INT64',value:rank}},
        {fieldName:'direction',comparator:'EQUALS',fieldValue:{type:'STRING',value:'DESCENDING'}}]},
      resultsLimit:100,zoneID:album.zoneID
    },signal);
    if(!Array.isArray(response.records))throw new Error('Unexpected album response');
    const pageAssets=response.records.filter(r=>r.recordType==='CPLAsset');
    let added=0;
    for(const record of response.records){
      if(record.recordName&&!records.has(record.recordName)&&record.recordType==='CPLAsset')added++;
      if(record.recordName)records.set(record.recordName,record);
    }
    if(!pageAssets.length||!added)break;
    rank+=pageAssets.length;
    if(response.records.length<100)break;
  }
  const items=[];
  for(const asset of records.values()){
    if(asset.recordType!=='CPLAsset'||removed(asset))continue;
    const master=records.get(field(asset,'masterRef')?.recordName);
    if(!master||removed(master))continue;
    const itemType=String(field(master,'itemType')||'');
    const isVideo=videoTypes.has(itemType)||/movie|video|mpeg-4/i.test(itemType);
    const url=mediaURL(asset,master,isVideo?
      ['resVidMedRes','resVidLargeRes','resVidSmallRes','resOriginalRes']:
      ['resJPEGLargeRes','resJPEGMedRes','resJPEGFullRes','resJPEGThumbRes']);
    if(!url)continue;
    const thumb=mediaURL(asset,master,['resJPEGThumbRes','resJPEGMedRes','resJPEGLargeRes'])||(!isVideo?url:'');
    items.push({guid:asset.recordName,type:isVideo?'video':'photo',url,thumb,date:photoDate(asset,master),caption:''});
  }
  return items.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,1000);
}
