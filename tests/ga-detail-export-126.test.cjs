'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const entry=(name,address,code='T')=>({day:6,session:'Sáng',period:2,school:'A',schoolName:'A',locationKey:'A|1',classRaw:name,className:name,address,code});
const weeks=['7T9','14T9','21T9','28T9'].map((name,i)=>({name,entries:[
  entry('5/5','A1'),entry('5/6','B1',i===1?'STEM':i===0?'OLD':'T')
]}));
const book={worksheets:weeks,getWorksheet:name=>weeks.find(w=>w.name===name)};
const ctx={Date,console,wb:book,document:{getElementById(){},addEventListener(){},readyState:'loading',head:{appendChild(){}},createElement:()=>({})},
  setTimeout:()=>0,setInterval:()=>0,MutationObserver:class{},startDate:n=>new Date(2026,8,parseInt(n),12),
  LBGTkbParserV2:{scanAssignments:w=>w.entries},
  LBGTeacherIntelligenceV6:{summaryRoles:()=>new Map([['STEM',{role:'STEM'}]])}};
ctx.window=ctx;vm.createContext(ctx);
for(const file of ['teaching-plan-progress-v1','ga-suggestion-v7','ga-suggestion-cross-version-v1','ga-group-split-history-safe-v1','ga-per-class-v2','kns-lesson-detail-v2'])
  vm.runInContext(fs.readFileSync(file+'.js','utf8'),ctx,{filename:file});
const per=ctx.LBGGaPerClassV2,detail=ctx.LBGKnsLessonDetailV2;
(async()=>{
  const a={sheet:'21T9',entries:weeks[2].entries,code:'T',gaValues:{}},before=JSON.stringify(a);
  const index=await detail.buildLedger(a);
  assert.deepEqual(Array.from(detail.gradesOf('2/B + 1/C')),[2,1]);
  const rows=detail.rowRecords(a,index);
  assert.deepEqual(Array.from(rows,r=>r.ga),[4,2],'other class and STEM do not advance 5/6, future week ignored');
  const copy=per.exportCopy(a,index);
  assert.deepEqual(Array.from(copy.entries,e=>e.className),['5/5 (GA 4)','5/6 (GA 2)']);
  assert.equal(JSON.stringify(a),before,'export must not write defaults into original report');
  a.gaValues={'6|Sáng|A|1':'12',[per.classGaKey(6,'Sáng','A|1','5/6')]:'15'};
  const manual=detail.rowRecords(a,index);
  assert.deepEqual(Array.from(manual,r=>r.ga),[12,15]);
  assert.match(manual[1].source,/Gợi ý GA 2/);
  assert.equal(manual[1].title.title,'Bảo vệ gia đình sống lành mạnh');
  assert.equal(per.savedGa(per.exportCopy(a,index).gaValues,a.entries[1]),15);
  index.get('B1')[0].ga=99;
  assert.equal((await per.weekIndex(a.sheet)).get('B1')[0].ga,2,'snapshot cannot alter cache');
  const conflict=new Map([['B1',[{grade:5,ga:9,gaSource:'conflict'}]]]);
  const group={...a,entries:[entry('5/6+5/7','B1')],gaValues:{}};
  assert.equal(detail.rowRecords(group,conflict)[0].ga,null);
  assert.equal(per.savedGa(per.exportCopy(group,conflict).gaValues,group.entries[0]),null);
})().catch(e=>{console.error(e);process.exitCode=1});
