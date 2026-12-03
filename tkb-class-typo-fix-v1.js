'use strict';
(function(factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(typeof window!=='undefined'){
    window.LBGTkbClassTypoFixV1=api;
    if(typeof document!=='undefined')api.installWhenReady(window);
  }
})(function(){
  const VERSION='20260913.2';
  const txt=v=>String(v??'').replace(/\r/g,'').trim().replace(/\s+/g,' ');

  // Lỗi nhập liệu hẹp: "/31" được hiểu là "3/1".
  // Chỉ chấp nhận mẫu /<khối 1-5><lớp 1-9> để tránh sửa nhầm ghi chú hay dữ liệu khác.
  function normalizeLeadingSlashClass(value){
    const source=txt(value);
    const m=source.match(/^\/\s*([1-5])\s*([1-9])$/);
    if(!m)return{source,value:source,changed:false};
    return{source,value:`${m[1]}/${m[2]}`,changed:true};
  }

  // Những mẫu dưới đây chỉ được GỢI Ý để người dùng kiểm tra, không tự sửa.
  function suggestLikelyClass(value){
    const source=txt(value);
    const auto=normalizeLeadingSlashClass(source);
    if(auto.changed)return{source,suggestion:auto.value,kind:'leading-slash',auto:true};
    let m=source.match(/^([1-5])\s*([1-9])$/);
    if(m)return{source,suggestion:`${m[1]}/${m[2]}`,kind:'missing-slash',auto:false};
    m=source.match(/^([1-5])\s*[-\\]\s*([1-9])$/);
    if(m)return{source,suggestion:`${m[1]}/${m[2]}`,kind:'wrong-separator',auto:false};
    m=source.match(/^\/\s*([1-5])\s*\/\s*([1-9])$/);
    if(m)return{source,suggestion:`${m[1]}/${m[2]}`,kind:'extra-leading-slash',auto:false};
    return null;
  }

  // 9 verified cells in the historical Phu Hau campus timetable (2026).
  // A bare "12" elsewhere remains a warning, not an inferred class.
  const phuHauClass12Cells=new Map([
    ['07T9','AF82'],['14T9','AF76'],['21T9','AF86'],['28T9','AF86'],
    ['05T10','AF86'],['12T10','AF86'],['19T10','AF86'],['26T10','AF86'],['09T11','AF86']
  ]);
  const fold=v=>txt(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[Đđ]/g,'D').toUpperCase();
  const week=v=>txt(v).toUpperCase().replace(/^0?(\d{1,2})T(\d{1,2})$/,(_,d,m)=>String(Number(d)).padStart(2,'0')+'T'+Number(m));
  function verifiedPhuHauClass12(entry,ws){
    if(txt(entry?.classRaw||entry?.className)!=='12')return false;
    const expected=phuHauClass12Cells.get(week(ws?.name||ws));
    if(!expected||fold(entry?.schoolName||entry?.school)!=='PHU BINH')return false;
    const loc=fold(entry?.locationKey),site=fold(entry?.siteRaw||entry?.siteDisplay||entry?.siteName);
    if(loc!=='PHU BINH|CO SO 1|PHU HAU CU'&&!/^CO SO 1\s*[-–:]\s*PHU HAU CU$/.test(site))return false;
    const m=expected.match(/^([A-Z]+)(\d+)$/),address=txt(entry?.address);
    if(address!==m[1]+(Number(m[2])+1)||Number(entry?.classRow)!==Number(m[2]))return false;
    // The source cell must still contain the exact typo. Never mutate the workbook.
    if(typeof ws?.getCell==='function'){
      const raw=ws.getCell(expected)?.value;
      if(txt(raw?.text??raw?.result??raw)!=='12')return false;
    }
    return true;
  }

  function normalizeEntry(entry,ws){
    if(!entry||typeof entry!=='object')return entry;
    const verified=verifiedPhuHauClass12(entry,ws);
    const fix=verified?{source:'12',value:'1/2',changed:true}:normalizeLeadingSlashClass(entry.classRaw||entry.className||'');
    if(!fix.changed)return entry;
    return{
      ...entry,
      classSourceRaw:entry.classSourceRaw||fix.source,
      classRaw:fix.value,
      className:fix.value,
      classDisplay:fix.value,
      ...(verified?{classIdentityRepair:'phu-hau-2026-class12',classIdentityRepairWeek:week(ws?.name||ws)}:{}),
      classType:'single',
      classCount:1,
      classTypoNormalized:true
    };
  }

  function genericWarning(entry,raw){
    return entry?.address?`Lớp/nhóm lớp tại ô ${entry.address} có định dạng cần kiểm tra: ${raw}.`:'';
  }
  function likelyWarning(entry,issue){
    if(!entry?.address||!issue?.suggestion)return'';
    return `Lớp/nhóm lớp tại ô ${entry.address} có định dạng nghi ngờ: ${issue.source}. Có thể bạn muốn ghi ${issue.suggestion}; hệ thống chưa tự sửa.`;
  }

  function normalizeAnalysis(result,ws){
    if(!result||typeof result!=='object')return result;
    const entries=Array.isArray(result.entries)?result.entries.map(e=>normalizeEntry(e,ws)):result.entries;
    if(!Array.isArray(entries))return result;
    let warnings=Array.isArray(result.warnings)?[...result.warnings]:[];

    for(const entry of entries){
      const raw=txt(entry?.classSourceRaw||entry?.classRaw||entry?.className||'');
      if(!raw)continue;
      if(entry?.classTypoNormalized){
        const stale=genericWarning(entry,entry.classSourceRaw||raw);
        warnings=warnings.filter(w=>String(w)!==stale);
        continue;
      }
      if(entry?.classType!=='unknown')continue;
      const issue=suggestLikelyClass(raw);
      if(!issue||issue.auto)continue;
      const generic=genericWarning(entry,raw),precise=likelyWarning(entry,issue);
      warnings=warnings.filter(w=>String(w)!==generic);
      if(precise&&!warnings.includes(precise))warnings.push(precise);
    }

    return{...result,entries,warnings:[...new Set(warnings)]};
  }

  function patchApi(api,root){
    if(!api?.scanAssignments)return false;
    if(api.__lbgClassTypoFixV1)return true;

    const originalScan=api.scanAssignments.bind(api);
    const originalAnalyze=typeof api.analyze==='function'?api.analyze.bind(api):null;

    // scanAssignments là đường chung cho tuần hiện tại lẫn các workbook lịch sử.
    // Vì vậy /31 ở tuần trước cũng trở thành 3/1 trước khi bộ GA V7 đối chiếu lịch sử lớp.
    api.scanAssignments=function(ws,onlyCode=''){
      return(originalScan(ws,onlyCode)||[]).map(e=>normalizeEntry(e,ws));
    };
    if(originalAnalyze){
      api.analyze=function(ws,code,name){return normalizeAnalysis(originalAnalyze(ws,code,name),ws)};
      if(root)root.analyzeNow=api.analyze;
    }

    api.normalizeLeadingSlashClass=normalizeLeadingSlashClass;
    api.suggestLikelyClass=suggestLikelyClass;
    api.__lbgClassTypoFixV1=true;
    return true;
  }

  function installWhenReady(root){
    let tries=0;
    const install=()=>{
      const api=root?.LBGTkbParserV2;
      // Chờ lớp atomic cài xong để không bị module sau ghi đè scanAssignments/analyze.
      if(!api?.__lbgAtomicTeachingV1)return false;
      return patchApi(api,root);
    };
    if(install())return true;
    const timer=setInterval(()=>{tries++;if(install()||tries>600)clearInterval(timer)},50);
    return false;
  }

  return{version:VERSION,normalizeLeadingSlashClass,suggestLikelyClass,verifiedPhuHauClass12,normalizeEntry,normalizeAnalysis,patchApi,installWhenReady};
});
