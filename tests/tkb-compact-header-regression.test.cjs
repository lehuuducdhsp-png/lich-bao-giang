'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx={console,setTimeout:()=>0,setInterval:()=>0,clearInterval:()=>{},CustomEvent:class{},document:{readyState:'complete',getElementById:()=>null,querySelector:()=>null,addEventListener:()=>{},dispatchEvent:()=>{}}};
ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
for(const file of ['tkb-parser-v2.js','tkb-parser-school-name-fix-v1.js','tkb-atomic-teaching-v1.js','tkb-class-typo-fix-v1.js','tkb-roster-group-period-safe-v1.js','tkb-phu-tan-extra-period-v1.js','tkb-assignment-cache-safe-v1.js','report-pay-rules-v1.js','assist-p-preview-safe-v1.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx,{filename:file});
}
const parser=ctx.LBGTkbParserV2,assist=ctx.LBGAssistPPreviewSafe,rules=ctx.LBGReportPayRulesV1;
const parity=require('../assist-p-excel-export-parity-v1.js');
const letter=n=>n>0?letter(Math.floor((n-1)/26))+String.fromCharCode(65+(n-1)%26):'';
function fixture(compact){
  const shift=compact?-1:0,cells=new Map(),mapping=new Map(),merges=[],rows=160,cols=60+shift;
  const put=(r,c,v)=>cells.set(letter(c+shift)+r,v);
  const merge=(r,c,rr,cc)=>{const a=letter(c+shift)+r,b=letter(cc+shift)+rr;merges.push(a+':'+b);for(let i=r;i<=rr;i++)for(let j=c;j<=cc;j++)mapping.set(letter(j+shift)+i,a)};
  put(2,2,'TRƯỜNG');put(2,3,'PHÂN HIỆU');put(4,4,'TIẾT');
  for(let day=2;day<=6;day++){let c=5+(day-2)*10;put(2,c,'THỨ '+day);merge(2,c,2,c+9);put(3,c,'SÁNG');merge(3,c,3,c+4);put(3,c+5,'CHIỀU');merge(3,c+5,3,c+9);for(let i=0;i<10;i++)put(4,c+i,i%5+1)}
  put(3,57,'Tên GV');
  for(let i=0;i<16;i++){const code='Z'+(i+1);put(4+i,57,'Test '+i);put(4+i,58,{formula:'COUNTIF(E5:BB160,"'+code+'")',result:1})}
  put(5,2,'TRẦN QUỐC TOẢN');merge(5,2,35,2);put(5,3,'TRẦN QUỐC TOẢN CŨ');merge(5,3,35,3);
  put(8,13,'1/1');put(9,13,'Z1');put(9,14,'Z1P');
  // A real P class must win over a nearby main.
  put(11,13,'1/2');put(11,14,'1/3');put(12,13,'Z2');put(12,14,'Z2P');
  // A malformed class must not be guessed.
  put(14,13,'21/6');put(15,13,'Z3');put(15,14,'Z3P');
  // Two equally plausible same-row teachers must not get assigned arbitrarily.
  put(18,11,'2/2');put(18,13,'2/3');put(19,11,'Z8');put(19,12,'Z8P');put(19,13,'Z8');
  // No cross-session borrowing from the teacher on the other side of the boundary.
  put(22,9,'3/1');put(23,9,'Z9');put(23,10,'Z9P');
  // Warn on a malformed member of a combined class rather than guessing a split.
  put(26,13,'5/1+5/45/5');put(27,13,'Z10');
  put(41,2,'VỸ\n DẠ');merge(41,2,56,2);
  put(39,52,'HỌC TIẾT 4');put(40,50,'TẤT CẢ HỌC TIẾT 4, CHIỀU THỨ 6');
  put(41,52,'2/1');put(42,52,'Z4');put(42,51,'Z4P');
  put(96,2,'HƯƠNG VINH');merge(96,2,109,2);put(96,3,'TRƯỜNG CHÍNH - HƯƠNG VINH 2 CŨ');merge(96,3,109,3);
  put(96,15,'HỌC TIẾT 5 SÁNG THỨ 3 - MỖI GV/LỚP');merge(96,15,96,19);
  put(97,15,'1/1');put(98,15,'Z11');put(99,15,'Z11P');
  put(135,2,'THUẬN AN');merge(135,2,147,2);put(135,3,'CƠ SỞ CHÍNH - THUẬN AN 1 CŨ');merge(135,3,141,3);put(142,3,'PHÂN HIỆU - THUẬN AN 2 CŨ');merge(142,3,147,3);
  for(const [day,start] of [[5,40],[6,50]]){
    put(141,start,'HỌC TIẾT4 CHIỀU THỨ '+day+' - MỖI GV/LỚP (7GV)');merge(141,start,141,start+4);
    for(let i=0;i<7;i++){let r=i<3?142:145,c=start+(i<3?i:i-3),code='Z'+(i+1);put(r,c,(day===5?'3/':'4/')+(i+1));put(r+1,c,code);put(r+2,c,code+'P')}
  }
  put(148,2,'PHÚ TÂN');merge(148,2,154,2);
  put(148,40,'HỌC TIẾT 4 CHỀU THỨ5 - MỖI GV/LỚP (3GV)');merge(148,40,148,44);
  put(149,40,'5/4');put(150,40,'Z12');put(151,40,'Z12P');
  const ws={name:'21T12',rowCount:rows,columnCount:cols,model:{merges},getCell(r,c){const addr=letter(c)+r,top=mapping.get(addr)||addr,value=cells.get(top)??null,cell={row:r,col:c,address:addr,value,text:typeof value==='object'?String(value?.result??''):String(value??'')};cell.master=top===addr?cell:ws.getCell(Number(top.match(/\d+$/)[0]),[...top.match(/^[A-Z]+/)[0]].reduce((n,ch)=>26*n+ch.charCodeAt(0)-64,0));return cell},eachRow(opts,fn){for(let r=1;r<=rows;r++)fn({number:r,eachCell(opts,callback){for(let c=1;c<=cols;c++){const cell=ws.getCell(r,c);if(cell.value!==null)callback(cell)}}})}};
  return ws;
}
for(const compact of [false,true]){
  const w=fixture(compact),s=compact?-1:0;
  assert.equal(parser.layoutColumns(w).school,2+s);
  assert.equal(parser.locationAt(w,9).schoolName,'TRẦN QUỐC TOẢN');
  assert.match(parser.locationAt(w,9).siteRaw,/TRẦN QUỐC TOẢN CŨ/);
  const p1=assist.scanAssist(w,'Z1').find(e=>e.row===9);
  assert.equal(p1.className,compact?'1/1':'Lớp không xác định');
  assert.equal(rules.reportPeriod(p1),compact?4:5);
  if(compact){assert.equal(p1.period,4);assert.equal(p1.slotPeriod,5);assert.equal(p1.pairedMainAddress,letter(13+s)+9);assert.equal(p1.assistClassSource,'compact-adjacent-verified-main')}
  const p2=assist.scanAssist(w,'Z2').find(e=>e.row===12);
  assert.equal(p2.className,'1/3');assert.equal(rules.reportPeriod(p2),5);
  for(const [code,row] of [['Z3',15],['Z8',19],['Z9',23]]){
    assert.equal(assist.scanAssist(w,code).find(e=>e.row===row).className,'Lớp không xác định');
  }
  if(compact){
    const invalid=parser.analyze(w,'Z10');
    assert.ok(invalid.warnings.some(x=>x.includes(letter(13+s)+'26')&&x.includes('5/1+5/45/5')));
  }
  const v=assist.scanAssist(w,'Z4').find(e=>e.row===42);
  assert.equal(v.className,'2/1');assert.equal(rules.reportPeriod(v),4);
  const huong=parser.scanAssignments(w,'Z11').find(e=>e.row===98),huongP=assist.scanAssist(w,'Z11').find(e=>e.row===99);
  assert.equal(rules.reportPeriod(huong),5);assert.equal(rules.reportPeriod(huongP),5);
  if(compact){assert.equal(huong.period,5);assert.equal(huongP.period,5);assert.equal(huong.slotPeriod,1);assert.equal(huongP.slotPeriod,1)}
  const main=parser.scanAssignments(w).filter(e=>[143,146].includes(e.row));
  assert.equal(main.length,14);
  for(const e of main){assert.equal(e.period,4);assert.equal(rules.reportPeriod(e),4);assert.match(e.siteRaw,/THUẬN AN 2 CŨ/);assert.equal(e.address,letter(e.col)+e.row)}
  for(let i=1;i<=7;i++)for(const day of [5,6]){const p=assist.scanAssist(w,'Z'+i).find(e=>[144,147].includes(e.row)&&e.day===day);assert.equal(rules.reportPeriod(p),4);assert.equal(p.className,(day===5?'3/':'4/')+i)}
  const phu=parser.scanAssignments(w,'Z12').find(e=>e.row===150);
  assert.equal(rules.reportPeriod(phu),4);if(compact)assert.equal(phu.period,4);
  const rows=[['Buổi','Tiết'],['Sáng',''],...Array.from({length:5},()=>['','']),['Chiều',''],...Array.from({length:5},()=>['','']),['TỔNG:','']];
  const layout=parity.detectReportLayoutRows(rows);
  assert.equal(parity.targetRow(layout,'Chiều',rules.reportPeriod(v)),12);
  assert.equal(rules.displayEntries(main,5,'Chiều',4).length,7);
}
console.log('OK compact and legacy headers, adjacent/independent/ambiguous P, malformed source, Vỹ Dạ, Hương Vinh, Thuận An 2, Phú Tân and export period');

// #125: selection/search/render can request the same teacher list many times.
// A warm worksheet must not trigger another full-grid scan for each request.
{
  const w=fixture(true),getCell=w.getCell;let reads=0;
  w.getCell=function(r,c){reads++;return getCell.call(w,r,c)};
  const teachers=JSON.stringify(parser.teachers(w));
  reads=0;for(let i=0;i<8;i++)assert.equal(JSON.stringify(parser.teachers(w)),teachers);
  assert.equal(reads,0,'warm teacher selector must not scan worksheet cells');
  const changed=parser.teachers(w);changed[0].name='changed';assert.equal(JSON.stringify(parser.teachers(w)),teachers);
  const a=JSON.stringify(parser.scanAssignments(w)),p=JSON.stringify(assist.scanAssist(w,'Z1'));
  reads=0;assert.equal(JSON.stringify(assist.scanAssist(w,'Z1')),p);
  assert.ok(reads<w.rowCount*w.columnCount/4,'warm assistant lookup must not scan the whole grid');
  const plus=JSON.stringify(parser.scanPlusGroupedAssignments(w));
  reads=0;assert.equal(JSON.stringify(parser.scanPlusGroupedAssignments(w)),plus);assert.equal(reads,0);
  parser.clearAssignmentCache(w);reads=0;assert.equal(JSON.stringify(parser.teachers(w)),teachers);assert.ok(reads>0);
  assert.equal(JSON.stringify(parser.scanAssignments(w)),a);assert.equal(JSON.stringify(assist.scanAssist(w,'Z1')),p);
  assert.equal(JSON.stringify(parser.scanPlusGroupedAssignments(w)),plus);
  const other=fixture(false);assert.notEqual(parser.layoutColumns(other).school,parser.layoutColumns(w).school);
  assert.notEqual(JSON.stringify(assist.scanAssist(other,'Z1')),p,'worksheet identity must isolate cached read data');
  console.log('OK performance cache: zero warm selector scans, indexed P and plus lookups, invalidation and sheet isolation');
}
