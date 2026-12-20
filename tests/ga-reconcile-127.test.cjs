'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const cross=require('../ga-suggestion-cross-version-v1.js');
const book=names=>({worksheets:names.map(name=>({name}))});
const active=book(['14T9','21T9']),archive=book(['31T8','7T9','14T9','21T9','28T9']);
const opts={startDateFor:ws=>{const[d,m]=ws.name.split('T');return new Date(2026,m-1,+d,12)}};
const sources=[{book:active,created:'2026-09-22'},{book:archive,created:'2026-10-01'}];
for(const list of [sources,[...sources].reverse()]){
 const weeks=cross.selectWeekSheets(list,active,'21T9',opts).worksheets;
 assert.deepEqual(weeks.map(w=>w.name),['7T9','14T9','21T9']);
 assert.equal(weeks[1],active.worksheets[0]);
 assert.equal(cross.selectWeekSheets(list,active,'21T9',{...opts,schoolYearStart:'2026-09-14'}).weekCount,2);
}
const ctx={Date,console,document:{getElementById(){},addEventListener(){},head:{appendChild(){}},createElement:()=>({}),readyState:'loading'},setTimeout:()=>0,setInterval:()=>0,MutationObserver:class{}};
ctx.window=ctx;vm.createContext(ctx);
for(const file of ['teaching-plan-progress-v1','ga-suggestion-v7','ga-per-class-v2','kns-lesson-detail-v2'])
 vm.runInContext(fs.readFileSync(file+'.js','utf8'),ctx,{filename:file});
const per=ctx.LBGGaPerClassV2,detail=ctx.LBGKnsLessonDetailV2;
const row=(cl,address)=>({day:2,session:'Sáng',school:'A',locationKey:'A|1',classRaw:cl,className:cl,address});
const a={code:'T',sheet:'21T12',entries:[row('5/2','D1'),row('5/5','E1')],gaValues:{'2|Sáng|A|1':'17'}};
const index=new Map(a.entries.map(e=>[e.address,[{grade:5,id:e.address,track:'kns',ga:15}]]));
const snapshot=JSON.stringify(a),copy=per.exportCopy(a,index);
assert.equal(copy.review.length,2);
assert.equal(copy.gaValues['2|Sáng|A|1'],'15');
assert.deepEqual(Array.from(detail.rowRecords(a,index),r=>r.ga),[15,15]);
assert.equal(JSON.stringify(a),snapshot);
assert.equal(per.oneAhead({track:'kns',ga:15},18),false);
assert.equal(per.oneAhead({track:'kns',ga:15},16),false);
assert.equal(per.oneAhead({track:'stem',ga:13},16),true);
assert.equal(per.oneAhead({track:'kns',ga:15,historyMismatch:true},17),false);
const src=fs.readFileSync('report-engine-v4.js','utf8');
let dialog,choices;
const document={createElement(tag){
 if(tag==='dialog'){
  choices=[];const buttons=[{},{}];
  dialog={style:{},buttons,querySelector:()=>({append(){}}),querySelectorAll:()=>buttons,showModal(){},remove(){},close(v){this.returnValue=v;this.onclose()}};
  return dialog;
 }
 const el={style:{},add(){},append(){}};if(tag==='select')choices.push(el);return el;
},body:{append(){}}};
const review=vm.runInNewContext('('+src.slice(src.indexOf('  function reviewGa('),src.indexOf('  async function exportUnified('))+')',{document,Option:class{}});
(async()=>{
 let result=review([copy],per);
 dialog.buttons[0].onclick();assert.equal(await result,false);
 result=review([copy],per);
 assert.equal(choices[0].value,'15');choices[1].value='17';
 dialog.buttons[1].onclick();assert.equal(await result,true);
 assert.equal(per.savedGa(copy.gaValues,a.entries[0]),15);
 assert.equal(per.savedGa(copy.gaValues,a.entries[1]),17);
 assert.equal(JSON.stringify(a),snapshot);
})().catch(e=>{console.error(e);process.exitCode=1});
