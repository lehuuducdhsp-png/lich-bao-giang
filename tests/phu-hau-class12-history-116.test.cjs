'use strict';
const assert=require('node:assert/strict');
const Fix=require('../tkb-class-typo-fix-v1.js');
const V7=require('../ga-suggestion-v7.js');
const Nov=require('../ga-kns-november-2026-safe-v1.js');
const Cross=require('../ga-suggestion-cross-version-v1.js');
const Per=require('../ga-per-class-v2.js');
const fs=require('node:fs');
// Reduced fixture transcribed from the 13 verified workbook tabs (no full TKB or personal data).
const rows=[
 ['7T9','AF82','12','KNS',1],['14T9','AF76','12','KNS',2],
 ['21T9','AF86','12','KNS',4],['28T9','AF86','12','STEM',3],
 ['5T10','AF86','12','KNS',5],['12T10','AF86','12','KNS',7],
 ['19T10','AF86','12','STEM',6],['26T10','AF86','12','KNS',8],
 ['2T11','AF86','1/2','KNS',9],['09T11','AF86','12','KNS',10],
 ['16T11','AT82','1/2','KNS',11],['23T11','AT82','1/2','STEM',13],
 ['30T11','AT82','1/2','KNS',12]
];
const loc='PHU BINH|CO SO 1|PHU HAU CU';
const alias='PHU BINH|CO SO|PHU HAU';
const worksheets=rows.map(([name,cell,raw,role,ga])=>{
 const m=cell.match(/^([A-Z]+)(\d+)$/);
 const code=name==='30T11'?'D.PHƯƠNG':role;
 const entry={schoolName:'PHÚ BÌNH',school:'PHÚ BÌNH',siteRaw:'CƠ SỞ 1 - PHÚ HẬU CŨ',
 siteDisplay:'Cơ sở: Phú Hậu',locationKey:loc,locationLabel:'PHÚ BÌNH\nCơ sở: Phú Hậu',
 gaLegacyLocationKeys:[alias],classRaw:raw,className:raw,classSourceRaw:raw,classRow:Number(m[2]),
 classType:raw==='12'?'unknown':'single',classCount:1,
 code,teacherName:code,day:6,session:'Sáng',period:5,teachingPeriod:5,address:m[1]+(Number(m[2])+1)};
 return{name,role,entry,entries:[entry],getCell(addr){return{value:addr===cell?raw:null}}};
});
const opts={roleResolver:ws=>ws.role,startDateFor(ws){const [d,m]=ws.name.split('T').map(Number);return new Date(2026,m-1,d,12)},weekLike:()=>true};
const book={worksheets,getWorksheet(name){return worksheets.find(w=>w.name===name)}};
const base={...V7,buildHistory:Nov.wrapBuildHistory(V7.buildHistory)};
const sources=[{id:'latest',created:'2026-11-29',book,active:true}];
const old=Per.buildCanonicalHistoryAcrossSources(Cross,base,sources,book,'30T11',{...opts,parser:{scanAssignments(ws){return ws.entries}}});
assert.equal(old.byAddress.get('30T11!AT83').ga,4,'reproduce the reported GA4 with fragmented class identity');
const parser={scanAssignments(ws){return ws.entries.map(e=>Fix.normalizeEntry(e,ws))}};
const corrected=Per.buildCanonicalHistoryAcrossSources(Cross,base,sources,book,'30T11',{...opts,parser});
for(const [i,ws] of worksheets.entries()){
 const ev=corrected.byAddress.get(ws.name+'!'+ws.entry.address);
 assert.ok(ev,ws.name+' missing history event');
 assert.deepEqual(ev.members,['1/2'],ws.name+' class identity');
 assert.equal(ev.ga,rows[i][4],ws.name+' GA');
 assert.equal(ev.track,ws.role.toLowerCase(),ws.name+' track');
 assert.equal(ws.entry.classRaw,rows[i][2],'source entry unchanged');
}
assert.equal(corrected.events.length,13);
assert.equal(corrected.events.filter(e=>e.atoms.some(a=>a.classIdentityRepair==='phu-hau-2026-class12')).length,9);
assert.equal(Per.markVerifiedPhuHauIdentityRepair(corrected),1);
const current=corrected.byAddress.get('30T11!AT83'),entries=worksheets.at(-1).entries;
const key=Per.classGaKey(6,'Sáng',loc,'1/2'),common=Per.gaKey(6,'Sáng',loc),other=Per.classGaKey(6,'Sáng',loc,'1/1'),oldAlias=Per.classGaKey(6,'Sáng',alias,'1/2');
for(const values of [{[key]:'4',[other]:'12'}, {[common]:'4',[other]:'12'}, {[oldAlias]:'4',[other]:'12'}]){
 const plan=Per.verifiedStaleOnlyPlan([current],entries,values,V7.normalizeClass);
 assert.equal(plan.apply.length,1);
 assert.equal(plan.apply[0].reason,'verified-phu-hau-class-identity');
 const backup=Per.buildRepairBackup(values,plan);
 assert.deepEqual(backup.values,values);
 const result=Per.applyPlan(plan,values);
 assert.equal(result.values[key],'12');
 assert.equal(result.values[other],'12');
 assert.equal(result.values[common],values[common]);
 assert.equal(result.values[oldAlias],values[oldAlias]);
 assert.equal(Per.verifiedStaleOnlyPlan([current],entries,result.values,V7.normalizeClass).apply.length,0,'idempotent');
}
for(const values of [{[key]:'5'},{[key]:'4',[oldAlias]:'7'},{[key]:'12'},{[oldAlias]:'12',[common]:'4'}]){
 assert.equal(Per.verifiedStaleOnlyPlan([current],entries,values,V7.normalizeClass).apply.length,0,'other manual GA protected');
}
const typo=worksheets[0].entry;
assert.equal(Fix.normalizeEntry({...typo,schoolName:'PHÚ TÂN'},worksheets[0]).classRaw,'12');
assert.equal(Fix.normalizeEntry({...typo,locationKey:'PHU BINH|CO SO 2|PHU BINH CU',siteRaw:'CƠ SỞ 2 - PHÚ BÌNH CŨ'},worksheets[0]).classRaw,'12');
assert.equal(Fix.normalizeEntry({...typo,address:'AF84'},worksheets[0]).classRaw,'12');
assert.equal(Fix.normalizeEntry(typo,{name:'30T11',getCell:()=>({value:'12'})}).classRaw,'12');
assert.equal(Fix.normalizeEntry(typo,{name:'7T9',getCell:()=>({value:'11'})}).classRaw,'12');
assert.equal(Fix.suggestLikelyClass('12').auto,false);
// Missing history must not authorize automatic repair.
const incomplete={events:corrected.events.slice(1).map(e=>({...e,__lbgVerifiedPhuHauIdentityRepair:false}))};
assert.equal(Per.markVerifiedPhuHauIdentityRepair(incomplete),0);
const source=fs.readFileSync('ga-per-class-v2.js','utf8');
assert.match(source,/await root\.LBGGetVersionRecord\?\.\(item\.id\)/);
assert.match(source,/Thiếu dữ liệu phiên bản TKB cũ/);
assert.match(source,/version!==activeVersion\(\)\|\|book!==bookNow\(\)/);
console.log('PASS: 13 weeks; 9 verified typos; old GA4 -> GA12; separate STEM; scoped repair, backup, manual protection, missing-history guard');
