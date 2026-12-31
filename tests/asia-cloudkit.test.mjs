import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fetchCloudKitAlbum} from '../lib/asia-cloudkit.mjs';
test('CloudKit public share returns only whitelisted, dated photo media',async()=>{
 const original=globalThis.fetch;let calls=0;
 const data={results:[{zoneID:{zoneName:'fixture'},anonymousPublicAccess:{token:'fixture-anonymous-token',databasePartition:'https://p99-ckdatabasews.icloud.com'}}]};
 const records=[
  {recordName:'m1',recordType:'CPLMaster',fields:{itemType:{value:'public.heic'},originalCreationDate:{value:1798761600000},resJPEGMedRes:{value:{downloadURL:'https://cvws-h2.icloud-content.com/image/${f}'}},resJPEGMedFileType:{value:'public.jpeg'},resJPEGThumbRes:{value:{downloadURL:'https://cvws-h2.icloud-content.com/thumb/${f}'}}}},
  {recordName:'a1',recordType:'CPLAsset',fields:{masterRef:{value:{recordName:'m1'}},assetDate:{value:1798761600000}}},
  {recordName:'m2',recordType:'CPLMaster',fields:{resJPEGMedRes:{value:{downloadURL:'https://example.net/malicious'}}}},
  {recordName:'a2',recordType:'CPLAsset',fields:{masterRef:{value:{recordName:'m2'}}}}
 ];
 globalThis.fetch=async(url,options)=>{calls++;assert.equal(options.method,'POST');assert.equal(new URL(url).protocol,'https:');return new Response(JSON.stringify(calls===1?data:{records}),{status:200})};
 try{
  const result=await fetchCloudKitAlbum('FixturePublicShareKey12345');assert.equal(result.length,1);assert.equal(result[0].guid,'a1');assert.equal(result[0].type,'photo');assert.match(result[0].url,/public.jpeg$/);assert.match(result[0].thumb,/\/thumb\//);assert.ok(result[0].date);assert.ok(!JSON.stringify(result).includes('fixture-anonymous-token'));assert.equal(calls,2);
 }finally{globalThis.fetch=original;}
});
test('CloudKit rejects unexpected partition and never requests it',async()=>{
 const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify({results:[{zoneID:{zoneName:'fixture'},anonymousPublicAccess:{token:'fixture-token',databasePartition:'https://example.net'}}]}),{status:200})};
 try{await assert.rejects(()=>fetchCloudKitAlbum('FixturePublicShareKey12345'),/Unexpected Apple partition/);assert.equal(calls,1);}
 finally{globalThis.fetch=original;}
});
