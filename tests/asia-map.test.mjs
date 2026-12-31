import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const src=readFileSync(new URL('../public/asia2027live.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/asia2027live.html',import.meta.url),'utf8');
test('Google map only renders authenticated check-in; updates, clears, and avoids redundant reloads',async()=>{
 const frame={hidden:true},status={hidden:true};let created=0,positions=[],removed=0;
 class Map {constructor(el,options){assert.equal(el,frame);created++;positions.push(options.center)}setCenter(x){positions.push(x)}}
 class Marker {constructor(x){assert.ok(x.position)}setMap(x){if(x===null)removed++}setPosition(x){assert.ok(x.lat)}}
 class Circle {constructor(x){assert.equal(x.radius,750)}setMap(x){if(x===null)removed++}setCenter(x){}}
 const context=vm.createContext({window:{google:{maps:{Map,Marker,Circle}}},$:id=>id==='location-map'?frame:status});
 vm.runInContext(src.slice(src.indexOf('// Use the same publicly embedded Maps')),context);
 assert.match(html,/<div id="location-map"[^>]*hidden><\/div>/);
 await context.renderLocationMap(null);assert.equal(created,0);assert.equal(frame.hidden,true);
 await context.renderLocationMap({lat:35.68,lng:139.69});assert.equal(created,1);assert.equal(frame.hidden,false);
 await context.renderLocationMap({lat:35.68,lng:139.69});assert.equal(positions.length,1);
 await context.renderLocationMap({lat:37.57,lng:126.98});assert.equal(created,1);assert.equal(positions.length,2);
 await context.renderLocationMap(null);assert.equal(frame.hidden,true);assert.equal(removed,2);
});
