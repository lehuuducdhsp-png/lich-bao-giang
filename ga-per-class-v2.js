'use strict';
(function(root,factory){
  const api=factory(root||{});
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.LBGGaPerClassV2=api;
  if(root&&root.document)api.install();
})(typeof window!=='undefined'?window:globalThis,function(root){
  const VERSION='20261113.3';
  const GA_PREFIX='lbgGaManualV2';
  const LEGACY_GA_PREFIX='lbgGaManualV1';
  const CLASS_PREFIX='@CLASS';
  const REPAIR_BACKUP_PREFIX='lbgGaRepairBackupV1';
  const txt=v=>String(v??'').replace(/\r/g,'').trim();
  const fold=v=>txt(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/Đ/g,'D').replace(/đ/g,'d').toUpperCase().replace(/\s+/g,' ');
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]||c));
  const dayRank=s=>txt(s).toLowerCase().startsWith('sáng')?0:1;
  let historyTail=Promise.resolve(),historyFlight=null,historyCache=null;

  function normalizedGa(value){
    if(value===null||value===undefined||txt(value)==='')return null;
    const n=Number(value);return Number.isFinite(n)&&n>=0?Math.round(n):null;
  }
  function normalizeClassValue(value,normalizer){
    if(typeof normalizer==='function'){
      try{const out=txt(normalizer(value));if(out)return out}catch{}
    }
    return fold(value).replace(/\s*-\s*TIET\s*[1-5]\b/g,'').replace(/\s+/g,' ').trim();
  }
  function classWeight(value){
    const raw=txt(value),members=new Set();let m;
    const re=/([1-5])\s*\/\s*(\d+)/g;
    while((m=re.exec(raw)))members.add(`${Number(m[1])}/${Number(m[2])}`);
    if(members.size)return members.size;
    const count=raw.match(/\b(\d+)\s*LỚP\b/i);return count?Math.max(1,Number(count[1])||1):1;
  }
  function entryBaseClass(entry){return txt(entry?.__lbgBaseClassName||entry?.className||entry?.classRaw)}
  function entryClassSource(entry){
    const raw=txt(entry?.classRaw);if(raw)return raw;
    const base=entryBaseClass(entry),note=txt(entry?.groupNote);return note?`${base} - ${note}`:base;
  }
  function entryClassKey(entry,normalizer){return normalizeClassValue(entryClassSource(entry),normalizer)||'CHUA-XAC-DINH'}
  function locOf(entry){
    const schoolName=txt(entry?.schoolName||entry?.school),siteDisplay=txt(entry?.siteDisplay||entry?.siteName);
    const label=txt(entry?.locationLabel)||(siteDisplay?`${schoolName}\n${siteDisplay}`:schoolName);
    const key=txt(entry?.locationKey)||`${fold(schoolName)}|${fold(siteDisplay)}`;
    const aliases=(Array.isArray(entry?.gaLegacyLocationKeys)?entry.gaLegacyLocationKeys:[]).map(txt).filter(x=>x&&x!==key);
    return{key,aliases,schoolName,siteDisplay,label,legacySchool:txt(entry?.school||schoolName)};
  }
  function gaKey(day,session,location){return`${Number(day)}|${txt(session)}|${txt(location)}`}
  function classGaKey(day,session,location,classKey){return`${CLASS_PREFIX}|${Number(day)}|${txt(session)}|${txt(location)}|${txt(classKey)}`}
  function storageKey(version,sheet,code,prefix=GA_PREFIX){return`${prefix}:${txt(version)||'active'}:${txt(sheet)}:${txt(code)}`}
  function repairBackupKey(version,sheet,code){return`${REPAIR_BACKUP_PREFIX}:${txt(version)||'active'}:${txt(sheet)}:${txt(code)}`}
  function buildRepairBackup(values,plan){
    const replacements=(plan?.apply||[]).filter(x=>x?.replaceExisting===true).map(x=>({
      key:txt(x?.target?.key),from:normalizedGa(x?.current),to:normalizedGa(x?.ga),
      reason:txt(x?.reason),repairReason:txt(x?.items?.[0]?.ev?.__lbgStaleRepairReason)
    })).filter(x=>x.key&&x.from!==null&&x.to!==null);
    return replacements.length?{schema:1,createdAt:new Date().toISOString(),values:{...(values&&typeof values==='object'?values:{})},replacements}:null;
  }
  function rawValue(values,key){
    if(!values||typeof values!=='object'||!key||!Object.prototype.hasOwnProperty.call(values,key))return undefined;
    const raw=values[key];return raw===undefined||raw===null||txt(raw)===''?undefined:raw;
  }
  function locationRaw(values,day,session,loc){
    const direct=rawValue(values,gaKey(day,session,loc?.key||loc?.label));if(direct!==undefined)return direct;
    // Legacy alias chỉ để đọc GA đã nhập dưới mã địa điểm đổi tên 13/11.
    for(const alias of loc?.aliases||[]){const old=rawValue(values,gaKey(day,session,alias));if(old!==undefined)return old}
    return rawValue(values,gaKey(day,session,loc?.legacySchool||loc?.schoolName));
  }
  function classRaw(values,day,session,loc,classKey){
    const direct=rawValue(values,classGaKey(day,session,loc?.key||loc?.label,classKey));if(direct!==undefined)return direct;
    for(const alias of loc?.aliases||[]){const old=rawValue(values,classGaKey(day,session,alias,classKey));if(old!==undefined)return old}
    return undefined;
  }

  function buildProfiles(entries,values={},normalizer){
    const groups=new Map();
    for(const entry of Array.isArray(entries)?entries:[]){
      const day=Number(entry?.day),session=txt(entry?.session),loc=locOf(entry),classKey=entryClassKey(entry,normalizer);
      if(!Number.isFinite(day)||!session||!loc.key||!classKey)continue;
      const groupKey=`${day}|${session}|${loc.key}`;
      if(!groups.has(groupKey))groups.set(groupKey,{groupKey,day,session,loc,classes:new Map()});
      const group=groups.get(groupKey);
      if(!group.classes.has(classKey))group.classes.set(classKey,{classKey,entries:[],ga:null,annotate:false,weight:1});
      const cls=group.classes.get(classKey);cls.entries.push(entry);cls.weight=Math.max(cls.weight,classWeight(entryClassSource(entry)));
    }
    const profiles=[];
    for(const group of groups.values()){
      const fallback=normalizedGa(locationRaw(values,group.day,group.session,group.loc));
      const counts=new Map();let knownWeight=0,totalWeight=0;
      for(const cls of group.classes.values()){
        totalWeight+=cls.weight;
        const own=normalizedGa(classRaw(values,group.day,group.session,group.loc,cls.classKey));
        cls.ga=own===null?fallback:own;
        if(cls.ga!==null){knownWeight+=cls.weight;counts.set(cls.ga,(counts.get(cls.ga)||0)+cls.weight)}
      }
      const allKnown=totalWeight>0&&knownWeight===totalWeight,ranked=[...counts.entries()].sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
      let header=fallback,tie=false;
      if(allKnown&&ranked.length){
        if(ranked.length===1||ranked[0][1]>ranked[1][1])header=ranked[0][0];
        else{header=null;tie=true}
      }
      for(const cls of group.classes.values())cls.annotate=cls.ga!==null&&(tie||header===null||cls.ga!==header);
      profiles.push({...group,totalWeight,knownWeight,allKnown,header,tie,mixed:counts.size>1,defaultKey:gaKey(group.day,group.session,group.loc.key),legacyKey:gaKey(group.day,group.session,group.loc.legacySchool)});
    }
    return profiles;
  }

  function targetForEntry(entry,ev,normalizer){
    const day=Number(entry?.day),session=txt(entry?.session),loc=locOf(entry);
    const classKey=txt(ev?.classId)||entryClassKey(entry,normalizer)||normalizeClassValue(ev?.classDisplay,normalizer);
    if(!Number.isFinite(day)||!session||!loc.key||!classKey)return null;
    return{key:classGaKey(day,session,loc.key,classKey),defaultKey:gaKey(day,session,loc.key),legacyKey:gaKey(day,session,loc.legacySchool),day,session,locationKey:loc.key,school:loc.schoolName,siteDisplay:loc.siteDisplay,aliases:loc.aliases,classKey,classLabel:txt(ev?.classDisplay||entryBaseClass(entry))};
  }
  function resolveTarget(ev,entries=[],normalizer){
    const addresses=new Set((ev?.addresses||[]).map(txt).filter(Boolean));if(!addresses.size)return{ok:false,reason:'missing-address'};
    const targets=new Map();
    for(const entry of Array.isArray(entries)?entries:[]){
      if(!addresses.has(txt(entry?.address)))continue;
      const target=targetForEntry(entry,ev,normalizer);if(target&&!targets.has(target.key))targets.set(target.key,target);
    }
    if(targets.size!==1)return{ok:false,reason:targets.size?'ambiguous-target':'target-not-found',targets:[...targets.values()]};
    return{ok:true,target:[...targets.values()][0]};
  }
  function exactRaw(values,target){return rawValue(values,target?.key)}
  function inheritedRaw(values,target){const direct=rawValue(values,target?.defaultKey);return direct!==undefined?direct:rawValue(values,target?.legacyKey)}
  function staleRoleTrackReplacement(items,current,ga){
    if(current===null||ga===null||!Array.isArray(items)||!items.length)return false;
    return items.every(item=>{
      const old=normalizedGa(item?.ev?.__lbgStaleRoleTrackManual);
      const expected=normalizedGa(item?.ev?.__lbgRoleTrackExpected);
      const verified=item?.ev?.__lbgStaleRoleTrackVerified===true;
      return verified&&old!==null&&old===current&&expected!==null&&expected===ga;
    });
  }
  // Exact proof from the 13 verified Phu Hau weeks; no global inference from a bare number.
  function markVerifiedPhuHauIdentityRepair(history){
    const expected=[['07T9','kns',1],['14T9','kns',2],['21T9','kns',4],['28T9','stem',3],
      ['05T10','kns',5],['12T10','kns',7],['19T10','stem',6],['26T10','kns',8],
      ['02T11','kns',9],['09T11','kns',10],['16T11','kns',11],['23T11','stem',13],['30T11','kns',12]];
    const week=v=>txt(v).toUpperCase().replace(/^0?(\d{1,2})T(\d{1,2})$/,(_,d,m)=>String(Number(d)).padStart(2,'0')+'T'+Number(m));
    const loc='PHU BINH|CO SO 1|PHU HAU CU';
    const rows=(history?.events||[]).filter(e=>fold(e.locationKey)===loc&&Number(e.grade)===1&&e.members?.includes('1/2')&&String(e.dateKey||'').startsWith('2026-'));
    const wanted=new Set(expected.map(x=>x[0]));
    const relevant=rows.filter(e=>wanted.has(week(e.sheet)));
    if(relevant.length!==expected.length)return 0;
    const matched=expected.map(([w,t,ga])=>relevant.find(e=>week(e.sheet)===w&&e.track===t&&e.ga===ga&&e.members.length===1&&!e.historyMismatch));
    if(matched.some(e=>!e))return 0;
    const typoWeeks=new Set(expected.slice(0,8).map(x=>x[0]).concat('09T11'));
    if(matched.some(e=>typoWeeks.has(week(e.sheet))&&!e.atoms?.some(a=>a.classIdentityRepair==='phu-hau-2026-class12'&&a.classIdentityRepairWeek===week(e.sheet))))return 0;
    const current=matched[matched.length-1];
    if(!current.atoms?.some(a=>fold(a.code)==='D.PHUONG'&&a.address==='AT83'))return 0;
    current.__lbgVerifiedPhuHauIdentityRepair=true;
    current.__lbgStaleRepairReason='verified-phu-hau-class-identity';
    return 1;
  }
  function verifiedPhuHauIdentityItem(group,values,ga){
    if(ga!==12||!group.items.every(x=>x.ev?.__lbgVerifiedPhuHauIdentityRepair===true))return null;
    const t=group.target;
    if(fold(t.locationKey)!=='PHU BINH|CO SO 1|PHU HAU CU'||t.classKey!=='1/2')return null;
    const exact=normalizedGa(exactRaw(values,t));
    // Preserve a distinct manually stored class GA under an old campus alias.
    const aliasKeys=(t.aliases||[]).map(loc=>classGaKey(t.day,t.session,loc,t.classKey));
    const aliasValues=aliasKeys.map(k=>normalizedGa(rawValue(values,k))).filter(n=>n!==null);
    if(aliasValues.some(n=>n!==4&&n!==12))return null;
    if(exact!==null&&exact!==4)return null;
    const inherited=normalizedGa(inheritedRaw(values,t));
    if(exact!==4&&!aliasValues.includes(4)&&inherited!==4)return null;
    if(exact===null&&aliasValues.includes(12))return null;
    // Write only the canonical per-class key, never overwrite the location-wide GA.
    return{target:t,ga:12,current:4,items:group.items,replaceExisting:true,reason:'verified-phu-hau-class-identity'};
  }
  function planApplications(rows,entries=[],values={},normalizer){
    const groups=new Map(),skipped=[];
    (Array.isArray(rows)?rows:[]).forEach((ev,index)=>{
      const ga=normalizedGa(ev?.ga);
      if(ev?.gaSource==='conflict'||ga===null){skipped.push({index,ev,reason:ev?.gaSource==='conflict'?'suggestion-conflict':'missing-ga'});return}
      const resolved=resolveTarget(ev,entries,normalizer);if(!resolved.ok){skipped.push({index,ev,reason:resolved.reason});return}
      if(!groups.has(resolved.target.key))groups.set(resolved.target.key,{target:resolved.target,items:[]});
      groups.get(resolved.target.key).items.push({index,ev,ga});
    });
    const apply=[],same=[],conflicts=[];
    for(const group of groups.values()){
      const suggestions=[...new Set(group.items.map(x=>x.ga))];
      if(suggestions.length!==1){conflicts.push({target:group.target,items:group.items,reason:'different-suggestions'});continue}
      const ga=suggestions[0],exact=exactRaw(values,group.target);
      const identityRepair=verifiedPhuHauIdentityItem(group,values,ga);
      if(identityRepair){apply.push(identityRepair);continue}
      if(exact!==undefined){
        const current=normalizedGa(exact);
        if(current===ga)same.push({target:group.target,ga,items:group.items,source:'class'});
        else if(staleRoleTrackReplacement(group.items,current,ga))apply.push({target:group.target,ga,current,items:group.items,replaceExisting:true,reason:'stale-role-track-mix'});
        else conflicts.push({target:group.target,ga,current:exact,items:group.items,reason:'existing-class-ga'});
        continue;
      }
      const inherited=inheritedRaw(values,group.target),current=normalizedGa(inherited);
      if(current===ga)same.push({target:group.target,ga,items:group.items,source:'location'});else apply.push({target:group.target,ga,items:group.items,inherited});
    }
    return{apply,same,conflicts,skipped};
  }
  function applyPlan(plan,values={}){
    const out={...(values&&typeof values==='object'?values:{})};let applied=0,protectedCount=0,replacedCount=0;
    for(const item of plan?.apply||[]){
      const key=txt(item?.target?.key),ga=normalizedGa(item?.ga);if(!key||ga===null)continue;
      const existing=rawValue(out,key);
      if(existing!==undefined&&!item?.replaceExisting){protectedCount++;continue}
      if(existing!==undefined&&item?.replaceExisting)replacedCount++;
      out[key]=String(ga);applied++;
    }
    return{values:out,applied,protectedCount,replacedCount};
  }
  function verifiedStaleOnlyPlan(rows,entries=[],values={},normalizer){
    const verified=(Array.isArray(rows)?rows:[]).filter(ev=>ev?.__lbgStaleRoleTrackVerified===true||ev?.__lbgVerifiedPhuHauIdentityRepair===true);
    const plan=planApplications(verified,entries,values,normalizer);
    return{...plan,apply:(plan.apply||[]).filter(item=>item?.replaceExisting===true&&['stale-role-track-mix','verified-phu-hau-class-identity'].includes(item?.reason))};
  }
  function quangTrungAnchorAdvance(ev){
    if(ev?.track!=='kns'||normalizedGa(ev?.ga)!==4)return false;
    const previous=latestPriorSameTrack(ev);
    if(!previous||txt(previous?.sheet).toUpperCase()!=='21T9'||previous?.gaSource!=='quang-trung-21t9-anchor'||normalizedGa(previous?.ga)!==2)return false;
    const school=fold(txt(previous?.school||ev?.school).split(/\n/)[0]);
    return school==='QUANG TRUNG'
  }
  function verifiedQuangTrungCommonRepairPlan(rows,entries=[],values={},normalizer){
    const groups=new Map();
    for(const ev of Array.isArray(rows)?rows:[]){
      const resolved=resolveTarget(ev,entries,normalizer);if(!resolved.ok)continue;
      const target=resolved.target,key=txt(target?.defaultKey);if(!key)continue;
      if(!groups.has(key))groups.set(key,{target,items:[]});
      groups.get(key).items.push({ev,target,ga:normalizedGa(ev?.ga),verified:quangTrungAnchorAdvance(ev)})
    }
    const apply=[];
    for(const group of groups.values()){
      if(!group.items.length||group.items.some(x=>!x.verified||x.ga===null))continue;
      const expected=[...new Set(group.items.map(x=>x.ga))];if(expected.length!==1||expected[0]!==4)continue;
      if(group.items.some(x=>rawValue(values,x.target.key)!==undefined))continue;
      const direct=rawValue(values,group.target.defaultKey),legacy=rawValue(values,group.target.legacyKey);
      const storedKey=direct!==undefined?group.target.defaultKey:legacy!==undefined?group.target.legacyKey:'';
      const current=normalizedGa(direct!==undefined?direct:legacy);if(!storedKey||current!==2)continue;
      const items=group.items.map(x=>({ev:{...x.ev,__lbgStaleRepairReason:'quang-trung-21t9-common-anchor',__lbgStaleRoleTrackManual:2,__lbgRoleTrackExpected:4,__lbgStaleRoleTrackVerified:true},ga:x.ga}));
      apply.push({target:{...group.target,key:storedKey},ga:4,current:2,items,replaceExisting:true,reason:'quang-trung-21t9-common-anchor'})
    }
    return{apply,same:[],conflicts:[],skipped:[]}
  }
  function makeAnalyzeDecorator(original,decorate,isCurrent,after){
    if(typeof original!=='function'||typeof decorate!=='function')return null;
    const wrapper=function(ws,...args){
      const value=original(ws,...args);
      if(typeof isCurrent==='function'&&!isCurrent(ws))return value;
      const decorated=decorate(value);
      if(typeof after==='function'){try{after(decorated,ws)}catch{}}
      return decorated;
    };
    wrapper.__lbgGaPerClass=VERSION;wrapper.__lbgOriginalAnalyze=original;return wrapper;
  }

  if(typeof module==='object'&&module.exports){
    return{VERSION,GA_PREFIX,LEGACY_GA_PREFIX,CLASS_PREFIX,REPAIR_BACKUP_PREFIX,normalizedGa,normalizeClassValue,classWeight,entryClassKey,locOf,gaKey,classGaKey,storageKey,repairBackupKey,buildRepairBackup,buildProfiles,targetForEntry,resolveTarget,staleRoleTrackReplacement,markVerifiedPhuHauIdentityRepair,planApplications,applyPlan,verifiedStaleOnlyPlan,quangTrungAnchorAdvance,verifiedQuangTrungCommonRepairPlan,makeAnalyzeDecorator,latestPriorSameTrack,markVerifiedStaleClassOverridesFromValues,markVerifiedStaleClassOverrides,buildCanonicalHistoryAcrossSources};
  }

  const q=id=>root.document?.getElementById(id),cross=()=>root.LBGGaSuggestionCrossVersionV1||null,v7=()=>root.LBGGaSuggestionV7||null,parser=()=>root.LBGTkbParserV2||null,engine=()=>root.LBGReportEngineV4||null;
  const bookNow=()=>{try{return typeof wb!=='undefined'?wb:null}catch{return null}},resultNow=()=>{try{return typeof result!=='undefined'?result:null}catch{return null}},versionList=()=>{try{return typeof versions!=='undefined'&&Array.isArray(versions)?versions:[]}catch{return[]}},activeVersion=()=>{try{return typeof activeId!=='undefined'&&activeId?txt(activeId):'active'}catch{return'active'}};
  const startDateFor=ws=>{try{return typeof startDate==='function'?startDate(ws.name):null}catch{return null}},weekLikeFor=ws=>{try{return typeof weekLike==='function'?weekLike(ws):true}catch{return true}},normalizer=()=>v7()?.normalizeClass;
  let analyzeInstalled=false,wrappedAnalyze=null,previewObserver=null,readyNotified=false,analyzeLifecycleBound=false;const selfHealPending=new Set();

  function currentWorksheet(){const b=bookNow(),name=txt(q('week')?.value);return b&&name?b.getWorksheet?.(name):null}
  function isCurrentWorksheet(ws){return Boolean(ws&&currentWorksheet()===ws)}
  function loadStoredValues(a){
    if(a?.gaValues&&typeof a.gaValues==='object')return{...a.gaValues};
    const code=txt(a?.code||a?.teacherName),sheet=txt(a?.sheet),version=activeVersion();
    try{const current=JSON.parse(root.localStorage.getItem(storageKey(version,sheet,code))||'null');if(current&&typeof current==='object')return{...current};const legacy=JSON.parse(root.localStorage.getItem(storageKey(version,sheet,code,LEGACY_GA_PREFIX))||'null');if(legacy&&typeof legacy==='object')return{...legacy}}catch{}
    return{};
  }
  function persistStoredValues(a,values){try{root.localStorage.setItem(storageKey(activeVersion(),a?.sheet,a?.code||a?.teacherName),JSON.stringify(values&&typeof values==='object'?values:{}));return true}catch{return false}}
  function backupBeforeRepair(a,values,plan){
    const snapshot=buildRepairBackup(values,plan);if(!snapshot)return false;
    try{
      const suffix=plan.apply?.some(x=>x.reason==='verified-phu-hau-class-identity')?':phu-hau-identity-116':'';
      const key=repairBackupKey(activeVersion(),a?.sheet,a?.code||a?.teacherName)+suffix;
      if(!root.localStorage.getItem(key))root.localStorage.setItem(key,JSON.stringify(snapshot));
      return true;
    }catch{return false}
  }
  function decorateReport(a,storedOverride){
    if(!a||!Array.isArray(a.entries))return a;
    const stored={...(storedOverride&&typeof storedOverride==='object'?storedOverride:loadStoredValues(a))};
    for(const entry of a.entries){if(!Object.prototype.hasOwnProperty.call(entry,'__lbgBaseClassName'))entry.__lbgBaseClassName=txt(entry.className||entry.classRaw);entry.className=txt(entry.__lbgBaseClassName)}
    const profiles=buildProfiles(a.entries,stored,normalizer()),derived={...stored};
    for(const profile of profiles){
      if(profile.allKnown){if(profile.tie)derived[profile.defaultKey]='';else if(profile.header!==null)derived[profile.defaultKey]=String(profile.header)}
      for(const cls of profile.classes.values())for(const entry of cls.entries){const base=txt(entry.__lbgBaseClassName||entry.className||entry.classRaw);entry.className=cls.annotate&&cls.ga!==null?`${base} (GA ${cls.ga})`:base}
    }
    a.__lbgGaProfiles=profiles;a.gaValues=derived;return a;
  }
  function installAnalyzeOnce(){
    const p=parser();if(!p?.__lbgAtomicTeachingV1||!engine()||!cross()||!v7()||!q('multiTeacherButton'))return false;
    let current=null;try{current=typeof analyzeNow==='function'?analyzeNow:root.analyzeNow}catch{current=root.analyzeNow}
    if(typeof current!=='function')return false;
    if(current.__lbgGaPerClass===VERSION){wrappedAnalyze=current;analyzeInstalled=true;return true}
    const wrapper=makeAnalyzeDecorator(current,decorateReport,isCurrentWorksheet,queueVerifiedStaleSelfHeal);if(!wrapper)return false;
    try{analyzeNow=wrapper}catch{};try{root.analyzeNow=wrapper}catch{}
    wrappedAnalyze=wrapper;analyzeInstalled=true;return true;
  }
  function bindAnalyzeLifecycle(){
    if(analyzeLifecycleBound||!root.document)return;
    analyzeLifecycleBound=true;
    root.document.addEventListener('lbg-analyze-now-ready',()=>setTimeout(()=>{installAnalyzeOnce();bindSuggestionButton()},0));
  }
  function refreshCurrentReport(a,stored){
    decorateReport(a,stored);try{if(typeof result!=='undefined'&&result===a)result=a}catch{}
    try{if(typeof render==='function')render(a);else root.renderPreview?.(a)}catch(error){console.error('GA per-class render:',error)}
    setTimeout(()=>{patchMixedHeaders(a);try{root.LBGAssistPPreviewSafe?.placeAssist?.()}catch{}},40);
  }
  function patchMixedHeaders(a){
    const ties=(a?.__lbgGaProfiles||[]).filter(x=>x.tie);if(!ties.length)return;
    const inputs=[...(q('preview')?.querySelectorAll?.('.lbg-r4-ga')||[])];
    for(const profile of ties){
      const input=inputs.find(x=>Number(x.dataset.day)===profile.day&&decodeURIComponent(x.dataset.session||'')===profile.session&&decodeURIComponent(x.dataset.location||'')===profile.loc.key),label=input?.closest?.('label');
      if(label&&!label.querySelector('.lbg-ga-mixed-label')){const span=root.document.createElement('span');span.className='lbg-ga-mixed-label';span.textContent='(Nhiều GA)';label.replaceChildren(span)}
    }
  }
  function installPreviewObserver(){
    if(previewObserver||!q('preview'))return;
    let queued=false;previewObserver=new MutationObserver(()=>{if(queued)return;queued=true;setTimeout(()=>{queued=false;const a=resultNow();if(a)patchMixedHeaders(a)},0)});previewObserver.observe(q('preview'),{childList:true,subtree:true});
  }

  function roleResolver(ws,code,e){
    const fallback=(sheet,c)=>{
      const m=root.LBGTeacherIntelligenceV6?.summaryRoles?.(sheet)?.get?.(txt(c).toUpperCase());
      return m?.role||'KNS';
    };
    try{
      const safe=root.LBGGaRoleTrackStaleRepairV1;
      if(safe?.roleFor)return safe.roleFor(ws,code,e,fallback,bookNow(),root.LBGTeacherIntelligenceV6);
    }catch{}
    return fallback(ws,code);
  }
  function latestPriorSameTrack(ev){
    return(ev?.previousEvents||[]).filter(x=>x?.track===ev?.track&&normalizedGa(x?.ga)!==null).sort((a,b)=>Number(b?.date)-Number(a?.date))[0]||null;
  }
  function markVerifiedStaleClassOverridesFromValues(history,canonical,selectedSheet,entries,values={},normalizer,safe){
    if(!history?.byAddress||!canonical?.byAddress||!safe?.interveningOpposite||!safe?.contaminationCandidate)return 0;
    const seen=new Set();let repaired=0;
    for(const entry of Array.isArray(entries)?entries:[]){
      const address=txt(entry?.address),uniqueKey=`${txt(selectedSheet)}!${address}`;
      if(!address||!txt(selectedSheet)||seen.has(uniqueKey))continue;seen.add(uniqueKey);
      const ev=history.byAddress.get(uniqueKey),canon=canonical.byAddress.get(uniqueKey);
      if(!ev||!canon||ev.track!==canon.track)continue;
      const target=targetForEntry(entry,canon,normalizer);if(!target)continue;
      const stored=normalizedGa(rawValue(values,target.key)),expected=normalizedGa(canon.ga);
      if(stored===null||expected===null||stored===expected)continue;

      // Khóa an toàn: chỉ được sửa GA lớp cũ khi GA chung của đúng địa điểm/buổi
      // đang xác nhận cùng mốc canonical. Thiếu hoặc lệch GA chung => bảo vệ GA riêng.
      const common=normalizedGa(inheritedRaw(values,target));
      if(common===null||common!==expected)continue;

      let repairReason='',evidence=[];
      const sameWeek=safe?.sameWeekLegacyCandidate?.(canonical,canon,expected)||null;
      if(sameWeek?.candidate===stored&&Number(sameWeek?.count)>0){
        repairReason='legacy-same-week-increment';
        evidence=sameWeek.eventIds||[];
      }else{
        const previous=latestPriorSameTrack(canon);if(!previous)continue;
        const opposite=safe.interveningOpposite(canonical,canon,previous);
        if(!opposite.length)continue;
        const contaminated=safe.contaminationCandidate(canon.track,expected,opposite.length);
        if(contaminated!==stored)continue;
        repairReason='legacy-role-track-mix';
        evidence=opposite.map(x=>x.id||'').filter(Boolean);
        ev.__lbgOppositeTrackEvents=evidence;
      }
      ev.__lbgStaleRoleTrackManual=stored;
      ev.__lbgRoleTrackExpected=expected;
      ev.__lbgStaleRoleTrackCommon=common;
      ev.__lbgStaleRepairReason=repairReason;
      ev.__lbgStaleRepairEvidence=evidence;
      ev.__lbgStaleRoleTrackVerified=true;
      ev.ga=expected;ev.gaSource=canon.gaSource||'previous';ev.historyMismatch=false;
      repaired++;
    }
    history.__lbgVerifiedStaleClassOverrides=repaired;
    return repaired;
  }
  function markVerifiedStaleClassOverrides(history,canonical,a){
    return markVerifiedStaleClassOverridesFromValues(
      history,canonical,a?.sheet,a?.entries||[],loadStoredValues(a),normalizer(),root.LBGGaRoleTrackStaleRepairV1
    );
  }
  function buildCanonicalHistoryAcrossSources(c,base,sources,book,selectedSheet,opts={}){
    if(!c?.buildHistoryAcrossSources)throw new Error('Bộ phân tích GA nhiều phiên bản chưa sẵn sàng.');
    const clean={...(opts&&typeof opts==='object'?opts:{})};
    delete clean.manualResolver;
    return c.buildHistoryAcrossSources(base,sources,book,selectedSheet,clean);
  }
  async function loadSources(book,sheet,c,opts){
    const active=activeVersion(),list=[...versionList()].sort((a,b)=>(Date.parse(b.created)||0)-(Date.parse(a.created)||0));
    const own=list.find(x=>x.id===active);
    let out=[{id:active,created:own?.created||new Date().toISOString(),book,active:true}];
    for(const item of list){
      if(item?.id===active)continue;
      if(!root.ExcelJS?.Workbook)throw new Error('Bộ đọc lịch sử TKB chưa sẵn sàng.');
      const record=item?.buffer?item:await root.LBGGetVersionRecord?.(item.id);
      if(!record?.buffer)throw new Error('Thiếu dữ liệu phiên bản TKB cũ: '+txt(item.name||item.id)+'. Chưa tính GA để tránh thiếu lịch sử.');
      const parsed=new root.ExcelJS.Workbook();await parsed.xlsx.load(record.buffer.slice(0));
      out.push({id:item.id,created:item.created,book:parsed,active:false});
      // Retain only books contributing a selected week. Duplicate old workbooks
      // are eligible for GC, rather than retained in an unlimited workbook cache.
      const picked=c.selectWeekSheets?.(out,book,sheet,opts);
      if(picked&&!picked.usedFallback){const keep=new Set(picked.worksheets);out=out.filter(x=>x.active||x.book.worksheets.some(ws=>keep.has(ws)))}
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    return out;
  }
  function cloneHistory(history){
    const map=new Map(history.events.map(e=>[e,{...e,previousEvents:[...(e.previousEvents||[])]}]));
    return{...history,events:[...map.values()],byAddress:new Map([...history.byAddress].map(([k,e])=>[k,map.get(e)||e]))};
  }
  function canonicalFor(book,sheet,c,base,opts,version,readOnly=false){
    opts={...opts,schoolYearStart:typeof document==='undefined'?'':document.getElementById('schoolYearStartDate')?.value};
    const take=readOnly?h=>h:cloneHistory;
    const key=JSON.stringify([version,sheet,opts.schoolYearStart,opts.startDateFor?.({name:sheet}),versionList().map(x=>[x.id,x.created,x.size])]);
    const valid=x=>x&&x.book===book&&x.key===key&&x.build===base.buildHistory&&x.scan===opts.parser.scanAssignments;
    if(valid(historyCache)&&Date.now()-historyCache.at<60000)return Promise.resolve(take(historyCache.history));
    if(valid(historyFlight))return historyFlight.promise.then(take);
    historyCache=null;
    const job={book,key,build:base.buildHistory,scan:opts.parser.scanAssignments};
    job.promise=historyTail.then(async()=>{
      if(version!==activeVersion()||book!==bookNow())throw new Error('Đã đổi phiên bản TKB trong lúc dò GA; vui lòng phân tích lại.');
      const sources=await loadSources(book,sheet,c,opts);
      if(version!==activeVersion()||book!==bookNow())throw new Error('Đã đổi phiên bản TKB trong lúc dò GA; vui lòng phân tích lại.');
      // Let input and painting run between cold worksheet scans.
      if(job.scan.__lbgAssignmentCacheSafe){
        let last=Date.now();
        for(const ws of c.selectWeekSheets(sources,book,sheet,opts).worksheets){
          opts.parser.scanAssignments(ws);
          if(Date.now()-last>=12){
            await new Promise(resolve=>setTimeout(resolve,0));
            if(bookNow()!==book||version!==activeVersion())throw Error('Đã đổi thời khóa biểu.');
            last=Date.now();
          }
        }
      }
      const history=buildCanonicalHistoryAcrossSources(c,base,sources,book,sheet,opts);
      // Cross-version metadata must not keep decompressed worksheets alive.
      if(history.crossVersion){history.crossVersion={...history.crossVersion};delete history.crossVersion.worksheets}
      historyCache={...job,history,at:Date.now()};delete historyCache.promise;
      return history;
    }).finally(()=>{if(historyFlight===job)historyFlight=null});
    historyTail=job.promise.then(()=>{},()=>{});historyFlight=job;
    return job.promise.then(take);
  }
  // One read-only snapshot for details and every teacher in an export.
  // Never feed display defaults or stored overrides back into the timetable.
  async function weekIndex(sheet){
    const book=bookNow(),version=activeVersion(),p=parser(),c=cross(),base=v7();
    if(!book||!sheet||!p||!c||!base)throw Error('Chưa tải đủ dữ liệu giáo án.');
    const h=await canonicalFor(book,sheet,c,base,{parser:p,roleResolver,startDateFor,weekLike:weekLikeFor},version,true);
    if(book!==bookNow()||version!==activeVersion())throw Error('Thời khóa biểu đã thay đổi.');
    const map=new Map();
    for(const ev of h.events)if(ev.sheet===sheet)for(const addr of ev.addresses){
      if(!map.has(addr))map.set(addr,[]);
      map.get(addr).push({id:ev.id,grade:ev.grade,ga:ev.ga,track:ev.track,gaSource:ev.gaSource,historyMismatch:ev.historyMismatch,teachingPeriod:ev.teachingPeriod,participants:ev.participants.map(p=>({...p,role:p.role==='CTV'?'ctv-kns':p.role}))});
    }
    return map;
  }
  function savedGa(values,e){
    const loc=locOf(e),day=Number(e.day),session=txt(e.session);
    return normalizedGa(classRaw(values,day,session,loc,entryClassKey(e,normalizer())))
      ??normalizedGa(locationRaw(values,day,session,loc));
  }
  function suggested(ev){
    return !ev||ev.gaSource==='conflict'||ev.historyMismatch?null:normalizedGa(ev.ga);
  }
  function oneAhead(ev,saved){
    const ga=suggested(ev),seq=v7()?.seqFor(ev?.track);
    return ga!=null&&saved!=null&&seq?.includes(ga)&&seq[seq.indexOf(ga)+1]===saved;
  }
  function exportCopy(a,index){
    const entries=a.entries.map(e=>({...e})),stored=loadStoredValues(a),values={...stored},groups=new Map(),review=[];
    for(const e of entries){
      const t=targetForEntry(e,null,normalizer());
      if(!t)continue;
      if(!groups.has(t.key))groups.set(t.key,{e,events:[]});
      const list=index.get(e.address);
      groups.get(t.key).events.push(...(list?.length?list:[null]));
    }
    for(const [key,{e,events}] of groups){
      const set=new Set(events.map(suggested)),saved=savedGa(stored,e);
      if(set.size!==1||set.has(null))continue;
      const ga=[...set][0];
      if(saved===null)values[key]=String(ga);
      else if(saved!==ga){
        const ahead=events.every(ev=>oneAhead(ev,saved));
        review.push({key,e,ga,saved,ahead});
        if(ahead)values[key]=String(ga);
      }
    }
    return decorateReport({...a,entries,review},values);
  }
  function rowsFor(history,a){const unique=new Map();for(const entry of a?.entries||[]){const ev=history?.byAddress?.get?.(`${a.sheet}!${entry.address}`);if(ev&&!unique.has(ev.id))unique.set(ev.id,ev)}return[...unique.values()].sort((x,y)=>x.date-y.date||dayRank(x.session)-dayRank(y.session)||x.period-y.period)}
  async function analyzeReport(a){
    const book=bookNow(),c=cross(),base=v7(),p=parser();if(!book||!a?.sheet||!a?.entries?.length)throw new Error('Báo giảng chưa có dữ liệu để phân tích GA.');if(!c?.buildHistoryAcrossSources||!base||!p)throw new Error('Bộ phân tích GA chưa sẵn sàng.');
    const version=activeVersion();
    const common={parser:p,roleResolver,startDateFor,weekLike:weekLikeFor};

    // NGUYÊN TẮC: history là dữ liệu tính toán thuần từ TKB/role/tuần.
    // Tuyệt đối không đưa GA đang lưu của tuần hiện tại ngược lại làm đầu vào history,
    // tránh vòng lặp tự xác nhận kiểu 2/10=GA4 -> history lại coi GA4 là manual.
    const history=await canonicalFor(book,a.sheet,c,base,common,version);
    if(version!==activeVersion()||book!==bookNow())throw new Error('Đã đổi phiên bản TKB trong lúc dò GA; vui lòng phân tích lại.');

    // Storage chỉ được dùng SAU khi canonical history đã tính xong để quyết định:
    // giữ nguyên / self-heal stale đã chứng minh / báo xung đột.
    markVerifiedStaleClassOverrides(history,history,a);
    markVerifiedPhuHauIdentityRepair(history);
    return{history,canonicalHistory:history,rows:rowsFor(history,a)};
  }
  async function repairVerifiedStaleOnly(a){
    const analyzed=await analyzeReport(a),values=loadStoredValues(a),norm=normalizer();
    const classPlan=verifiedStaleOnlyPlan(analyzed.rows,a?.entries||[],values,norm);
    const quangTrungPlan=verifiedQuangTrungCommonRepairPlan(analyzed.rows,a?.entries||[],values,norm);
    const plan={apply:[...(classPlan.apply||[]),...(quangTrungPlan.apply||[])],same:[...(classPlan.same||[])],conflicts:[...(classPlan.conflicts||[])],skipped:[...(classPlan.skipped||[])]};
    const write=applyPlan(plan,values);
    if(write.applied){
      if(!backupBeforeRepair(a,values,plan))throw new Error('Không sao lưu được GA trước khi sửa. Giữ nguyên dữ liệu.');
      if(!persistStoredValues(a,write.values))throw new Error('Không lưu được GA đã sửa.');
    }
    return{...analyzed,plan,values:write.values,applied:write.applied,replacedCount:write.replacedCount||0,protectedCount:write.protectedCount||0};
  }
  function reportIdentity(a){return `${activeVersion()}|${txt(a?.sheet)}|${txt(a?.code||a?.teacherName).toUpperCase()}`}
  function sameReport(a,b){return Boolean(a&&b&&txt(a?.sheet)===txt(b?.sheet)&&txt(a?.code||a?.teacherName).toUpperCase()===txt(b?.code||b?.teacherName).toUpperCase())}
  function queueVerifiedStaleSelfHeal(a){
    if(!a?.sheet||!Array.isArray(a?.entries)||!a.entries.length)return false;
    if(root.document?.hidden||!Object.values(loadStoredValues(a)).some(v=>normalizedGa(v)!==null))return false;
    const key=reportIdentity(a);if(!key||selfHealPending.has(key))return false;
    selfHealPending.add(key);
    setTimeout(async()=>{
      try{
        if(reportIdentity(a)!==key||root.document?.hidden)return;
        const out=await repairVerifiedStaleOnly(a);
        if(!out.applied)return;
        decorateReport(a,out.values);
        const now=resultNow();
        if(sameReport(now,a))refreshCurrentReport(now,out.values);
      }catch(error){console.error('GA verified stale self-heal:',error)}
      finally{selfHealPending.delete(key)}
    },0);
    return true;
  }
  function titleFor(ev){const x=root.LBGTeachingPlanProgressV1?.titleFor?.(ev?.grade,ev?.track,ev?.ga);return x?.kind==='lesson'?x:{title:ev?.ga==null?'Chưa xác định GA':'Chưa có tên bài trong kế hoạch'}}
  function fmtDate(d){return d instanceof Date&&!Number.isNaN(d.getTime())?d.toLocaleDateString('vi-VN'):'—'}
  function trackText(ev){return ev?.track==='stem'?'STEM':'Kỹ năng sống'}
  function participantText(ev){return(ev?.participants||[]).map(p=>`${p.name||p.code} (${p.code})${p.role==='CTV'?' – CTV KNS':''}`).join(' + ')}
  function basisText(ev){return v7()?.basisText?.(ev)||'Dò theo lịch sử các phiên bản TKB đã lưu.'}
  function planFor(rows,a){return planApplications(rows,a?.entries||[],loadStoredValues(a),normalizer())}
  function applyRows(rows,a){
    const plan=planFor(rows,a),stored=loadStoredValues(a),write=applyPlan(plan,stored);
    if(write.applied){if(plan.apply.some(x=>x.replaceExisting)&&!backupBeforeRepair(a,stored,plan))throw new Error('Không sao lưu được GA trước khi sửa.');if(!persistStoredValues(a,write.values))throw new Error('Không lưu được GA.');refreshCurrentReport(a,write.values)}
    return{...plan,applied:write.applied,replacedCount:write.replacedCount||0,protectedCount:write.protectedCount,blocked:(plan.conflicts?.length||0)+(plan.skipped?.length||0)+write.protectedCount};
  }
  function stateFor(ev,a){const plan=planFor([ev],a);if(plan.same.length)return{kind:'same',label:`✓ Đã có GA ${plan.same[0].ga}`,disabled:true};if(plan.conflicts.length)return{kind:'conflict',label:'⚠ Có GA lớp khác',disabled:true};if(plan.skipped.length)return{kind:'skip',label:'Không thể áp dụng',disabled:true};if(plan.apply.length){const x=plan.apply[0];return{kind:'apply',label:x.replaceExisting?`↻ Sửa GA ${x.current} → ${x.ga}`:`↘ Áp dụng GA ${x.ga}`,disabled:false}}return{kind:'skip',label:'Không thể áp dụng',disabled:true}}
  function refreshSuggestionUi(panel,rows,a){panel.querySelectorAll('[data-ga-per-class-one]').forEach(button=>{const state=stateFor(rows[Number(button.dataset.gaPerClassOne)],a);button.textContent=state.label;button.disabled=state.disabled;button.dataset.state=state.kind});const bulk=panel.querySelector('[data-ga-per-class-all]'),plan=planFor(rows,a);if(bulk){bulk.disabled=!plan.apply.length;bulk.textContent=plan.apply.length?`✓ Áp dụng tất cả GA theo lớp (${plan.apply.length} lớp)`:'✓ Không còn GA lớp trống để áp dụng'}}
  function toastApply(out){if(typeof toast!=='function')return;if(out.applied){toast(`${out.replacedCount?`Đã sửa ${out.replacedCount} GA cũ đã được lịch sử xác minh${out.applied>out.replacedCount?` và áp dụng thêm ${out.applied-out.replacedCount} GA`:''}`:`Đã áp dụng ${out.applied} GA theo lớp`} vào Lịch Báo giảng${out.blocked?` • bỏ qua ${out.blocked} mục cần kiểm tra`:''}.`);return}if(out.conflicts.length){toast('Có GA riêng của lớp khác với gợi ý nên hệ thống không ghi đè.');return}if(out.same.length){toast('GA gợi ý đã có trong Lịch Báo giảng.');return}toast('Chưa có GA theo lớp hợp lệ để áp dụng.')}
  function renderSuggestionPanel(panel,history,a){
    const rows=rowsFor(history,a),meta=history.crossVersion||{};
    panel.innerHTML=`<div class="alert info"><b>GA gợi ý theo lớp:</b> đang dò <b>${meta.weekCount||1} tuần</b> từ <b>${meta.sourceCount||1} phiên bản TKB</b>. Nếu cùng một buổi có nhiều GA, hệ thống lưu GA riêng cho từng lớp; GA có nhiều lớp hơn sẽ ở đầu buổi, lớp khác GA được ghi rõ ngay sau tên lớp.</div>${rows.length?`<div class="lbg-ga-apply-toolbar"><button type="button" class="lbg-ga-apply-all" data-ga-per-class-all>✓ Áp dụng tất cả GA theo lớp</button><small>Không ghi đè GA riêng bình thường; chỉ sửa GA cũ khi lịch sử chứng minh đúng là dữ liệu sai của thuật toán cũ; GA nhập tay khác vẫn được bảo vệ.</small></div><div class="wrap"><table><thead><tr><th>STT</th><th>Ngày – buổi – tiết</th><th>Trường</th><th>Lớp / nhóm lớp</th><th>Giáo viên / phối hợp</th><th>Luồng</th><th>GA gợi ý & tên bài</th><th>Căn cứ</th></tr></thead><tbody>${rows.map((ev,i)=>{const lesson=titleFor(ev),collab=(ev.participants||[]).length>1,src=(ev.addresses||[]).join(', ');return`<tr><td>${i+1}</td><td>${esc(fmtDate(ev.date))}<br>${esc(ev.session)} – <b>Tiết ${esc(ev.period)}</b></td><td>${esc(ev.school)}</td><td>${esc(ev.classDisplay)}<br><small>Ô nguồn: ${esc(src)}</small></td><td>${collab?'<b style="color:#0f766e">🤝 Phối hợp</b><br>':''}${esc(participantText(ev))}</td><td><b>${esc(trackText(ev))}</b></td><td><div class="lbg-ga-main">${ev.ga==null?'Chưa xác định':`GA ${esc(ev.ga)} – ${esc(trackText(ev))}`}</div><div style="margin-top:4px;font-weight:700;color:#4b342b">${esc(lesson.title)}</div><button type="button" class="lbg-ga-apply-one" data-ga-per-class-one="${i}">Áp dụng</button></td><td>${esc(basisText(ev))}</td></tr>`}).join('')}</tbody></table></div>`:'<div class="alert warn">Không ghép được các ô nguồn hiện tại với lịch sử TKB.</div>'}`;
    panel.__lbgGaPerClassContext={rows,a};if(panel.dataset.gaPerClassBound!=='1'){panel.dataset.gaPerClassBound='1';panel.addEventListener('click',event=>{const button=event.target?.closest?.('[data-ga-per-class-one],[data-ga-per-class-all]');if(!button)return;const context=panel.__lbgGaPerClassContext;if(!context)return;const one=button.dataset.gaPerClassOne,selected=one!==undefined?[context.rows[Number(one)]].filter(Boolean):context.rows,out=applyRows(selected,context.a);toastApply(out);refreshSuggestionUi(panel,context.rows,context.a)})}refreshSuggestionUi(panel,rows,a);
  }
  async function runSuggestionAnalysis(){
    const button=q('gaSuggestV6'),panel=q('gaSuggestionV6Panel'),a=resultNow(),book=bookNow();if(!button||!panel)return;if(!book||!a?.sheet||!a?.entries?.length){if(typeof toast==='function')toast('Hãy kiểm tra lịch của giáo viên trước.');return}
    const old=button.textContent;button.disabled=true;button.textContent='Đang dò GA theo từng lớp…';panel.hidden=false;panel.innerHTML='<div class="empty">Đang đối chiếu lịch sử GA của từng lớp/nhóm lớp…</div>';
    try{const{history}=await analyzeReport(a);renderSuggestionPanel(panel,history,a);if(typeof toast==='function')toast(`Đã phân tích GA theo lớp qua ${history.crossVersion?.weekCount||1} tuần.`)}catch(error){console.error('GA per-class:',error);panel.innerHTML=`<div class="alert warn"><b>Không phân tích được GA theo lớp:</b> ${esc(error?.message||String(error))}</div>`}finally{button.textContent=old;button.disabled=false}
  }
  function bindSuggestionButton(){const b=q('gaSuggestV6');if(!b||!cross()||!v7()||!parser())return false;if(b.onclick!==runSuggestionAnalysis)b.onclick=runSuggestionAnalysis;b.dataset.gaPerClass='2';return true}
  async function applyReport(a){
    const{history,rows}=await analyzeReport(a),stored=loadStoredValues(a),plan=planApplications(rows,a?.entries||[],stored,normalizer()),write=applyPlan(plan,stored);
    if(write.applied){
      if(plan.apply.some(x=>x.replaceExisting)&&!backupBeforeRepair(a,stored,plan))throw new Error('Không sao lưu được GA trước khi sửa.');
      if(!persistStoredValues(a,write.values))throw new Error('Không lưu được GA.');
    }
    decorateReport(a,write.values);
    return{history,rows,plan,values:a.gaValues,applied:write.applied,replacedCount:write.replacedCount||0,protectedCount:write.protectedCount,same:plan.same.length,conflicts:plan.conflicts.length,skipped:plan.skipped.length};
  }
  function ensureStyle(){if(q('lbgGaPerClassStyle'))return;const style=root.document.createElement('style');style.id='lbgGaPerClassStyle';style.textContent='.lbg-ga-mixed-label{display:inline-block;padding:5px 8px;border:1px dashed #d97706;border-radius:8px;background:#fff7ed;color:#9a3412;font-weight:900}.lbg-ga-main{font-weight:900;color:#0f766e}';root.document.head.appendChild(style)}
  function notifyReady(){if(readyNotified)return;readyNotified=true;try{root.document.dispatchEvent(new CustomEvent('lbg-ga-per-class-ready',{detail:{version:VERSION}}))}catch{}}
  function install(){
    bindAnalyzeLifecycle();
    let tries=0;const tick=()=>{
      tries++;ensureStyle();const ready=installAnalyzeOnce();
      if(ready){
        bindSuggestionButton();installPreviewObserver();
        setTimeout(bindSuggestionButton,120);setTimeout(()=>{bindSuggestionButton();installPreviewObserver()},600);
        notifyReady();return;
      }
      if(tries<600)setTimeout(tick,150);
    };
    tick();return true;
  }
  return{VERSION,GA_PREFIX,LEGACY_GA_PREFIX,CLASS_PREFIX,REPAIR_BACKUP_PREFIX,normalizedGa,normalizeClassValue,classWeight,entryClassKey,locOf,gaKey,classGaKey,storageKey,repairBackupKey,buildRepairBackup,buildProfiles,targetForEntry,resolveTarget,staleRoleTrackReplacement,markVerifiedPhuHauIdentityRepair,planApplications,applyPlan,verifiedStaleOnlyPlan,makeAnalyzeDecorator,latestPriorSameTrack,markVerifiedStaleClassOverridesFromValues,markVerifiedStaleClassOverrides,buildCanonicalHistoryAcrossSources,decorateReport,weekIndex,savedGa,suggested,oneAhead,exportCopy,analyzeReport,repairVerifiedStaleOnly,applyReport,loadStoredValues,persistStoredValues,backupBeforeRepair,install};
});
