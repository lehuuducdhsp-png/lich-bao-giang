'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Cross=require('../ga-suggestion-cross-version-v1.js');
const s=fs.readFileSync('ga-per-class-v2.js','utf8');
const snippet=s.slice(s.indexOf('  async function loadSources('),s.indexOf('  function rowsFor('));
assert.ok(snippet.includes('function canonicalFor'));
const weeks=names=>names.map(name=>({name}));
const active={worksheets:weeks(['23T11','30T11'])};
active.getWorksheet=name=>active.worksheets.find(w=>w.name===name);
const list=[
{id:'active',created:'2026-12-01',size:1},
{id:'older',created:'2026-11-29',size:1},
{id:'duplicate',created:'2026-11-28',size:1},
{id:'unique',created:'2026-11-27',size:1},
{id:'oldest',created:'2026-11-26',size:1}
];
const payloads={older:['16T11','23T11','30T11'],duplicate:['16T11','23T11'],unique:['09T11'],oldest:['09T11','16T11']};
let parsed=0,running=0,maxRunning=0,built=0,retained=[],activeId='active';
const root={ExcelJS:{Workbook:class{constructor(){this.xlsx={load:async names=>{running++;maxRunning=Math.max(maxRunning,running);await new Promise(r=>setTimeout(r,3));this.worksheets=weeks(names);parsed++;running--}}}}},LBGGetVersionRecord:async id=>({buffer:payloads[id]})};
const opts={startDateFor(ws){const [d,m]=ws.name.split('T').map(Number);return new Date(2026,m-1,d,12)},weekLike:()=>true,parser:{scanAssignments(){return[]}}};
const base={buildHistory(){}};
const sandbox={root,Date,JSON,Promise,Map,Set,setTimeout,activeVersion:()=>activeId,bookNow:()=>active,versionList:()=>list,txt:v=>String(v??''),buildCanonicalHistoryAcrossSources(c,b,sources,book,sheet,opts){built++;retained=sources.map(x=>x.id);const picked=c.selectWeekSheets(sources,book,sheet,opts);const events=picked.worksheets.map(w=>({id:w.name,ga:1,previousEvents:[]}));return{events,byAddress:new Map(events.map(e=>[e.id,e])),crossVersion:picked}}};
vm.createContext(sandbox);vm.runInContext('let historyTail=Promise.resolve(),historyFlight=null,historyCache=null;'+snippet+';globalThis.getHistory=canonicalFor;',sandbox);
(async()=>{
 const [one,two]=await Promise.all([sandbox.getHistory(active,'30T11',Cross,base,opts,'active'),sandbox.getHistory(active,'30T11',Cross,base,opts,'active')]);
 assert.equal(parsed,4,'read every historical version once to avoid silent omissions');
 assert.equal(maxRunning,1,'never decompress two historical books simultaneously');
 assert.equal(built,1,'same-week simultaneous reports share one calculation');
 assert.deepEqual(Array.from(retained),['active','older','unique'],'redundant books released before computing history');
 assert.deepEqual(Array.from(one.events,e=>e.id),['09T11','16T11','23T11','30T11']);
 assert.equal(one.crossVersion.worksheets,undefined,'cached metadata cannot retain entire worksheet objects');
 one.events[0].ga=99;assert.equal(two.events[0].ga,1,'report-specific GA repair cannot mutate shared canonical result');
 const third=await sandbox.getHistory(active,'30T11',Cross,base,opts,'active');assert.equal(third.events[0].ga,1);assert.equal(parsed,4);
 console.log('PASS #117: single-flight historical reads, sequential decompression, redundant workbook release, isolated report copies');
})().catch(e=>{console.error(e);process.exitCode=1});
