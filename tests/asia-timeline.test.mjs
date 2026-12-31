import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {familyProgress} from '../lib/asia-trip.mjs';
const fixtures=[
 {id:'pacific',city:'Taipei',label:'Transit',start:'2027-01-01T00:00:00Z',end:'2027-01-02T00:00:00Z',tz:'UTC'},
 {id:'vietnam',city:'Vietnam',label:'Stay',start:'2027-01-02T00:00:00Z',end:'2027-01-06T00:00:00Z',tz:'UTC'},
 {id:'tokyo',city:'Tokyo',label:'Stay',start:'2027-01-06T00:00:00Z',end:'2027-01-11T00:00:00Z',tz:'UTC'}
];
test('public trip timeline shows proportional 10%, 40%, and 50% destination segments without private dates',()=>{
 const p=familyProgress({phases:fixtures,days:[]},Date.parse('2027-01-04T00:00:00Z'));
 assert.deepEqual(p.route.map(r=>[r.timelineStart,r.timelineWidth]),[[0,10],[10,40],[50,50]]);
 assert.equal(p.progress,30);assert.equal(p.route[1].stage,'current');
 assert.ok(!JSON.stringify(p).includes('2027-01'));
});
test('both pages render equal durations and preserve the moving pin',()=>{
 const code=readFileSync(new URL('../public/asia2027-timeline.js',import.meta.url),'utf8');
 const context=vm.createContext({window:{}});
 vm.runInContext(code,context);
 const phases=context.window.AsiaTimeline.geometry(fixtures);
 assert.deepEqual(JSON.parse(JSON.stringify(phases.map(x=>[x.left,x.width]))),[[0,10],[10,40],[50,50]]);
 const publicPhases=context.window.AsiaTimeline.geometry(familyProgress({phases:fixtures,days:[]},Date.parse('2027-01-04')).route);
 assert.deepEqual(JSON.parse(JSON.stringify(publicPhases.map(x=>[x.left,x.width]))),[[0,10],[10,40],[50,50]]);
 for(const file of ['asia2027.html','asia2027live.html']){
  const html=readFileSync(new URL('../public/'+file,import.meta.url),'utf8');
  for(const id of ['timeline-segments','timeline-key','progress-pin'])assert.ok(html.includes('id="'+id+'"'));
  assert.ok(html.includes('/asia2027-timeline.js'));
 }
});
