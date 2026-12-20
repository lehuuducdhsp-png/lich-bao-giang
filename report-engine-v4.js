'use strict';
(function(){
  const q=id=>document.getElementById(id),txt=v=>String(v??'').replace(/\r/g,'').trim(),escHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fold=v=>txt(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/Đ/g,'D').replace(/đ/g,'d').toUpperCase().replace(/\s+/g,' ');
  const GA_PREFIX='lbgGaManualV2',LEGACY_GA_PREFIX='lbgGaManualV1',selection=new Map(),sundayCache=new WeakMap();
  let observer=null,queued=false;
  const book=()=>{try{return typeof wb!=='undefined'?wb:null}catch{return null}},activeVersion=()=>{try{return typeof activeId!=='undefined'&&activeId?activeId:'active'}catch{return'active'}},worksheet=name=>book()&&name?book().getWorksheet(name):null,currentWorksheet=()=>worksheet(q('week')?.value);
  const allTeacherReader=()=>typeof window.LBGAllTeachers==='function'?window.LBGAllTeachers:window.teachers,visibleTeacherReader=()=>window.teachers;
  function readTeachers(ws,all=false){const fn=all?allTeacherReader():visibleTeacherReader();if(typeof fn!=='function'||!ws)return[];try{return fn(ws)||[]}catch{return[]}}

  function weekHasSunday(ws){
    if(!ws)return false;if(sundayCache.has(ws))return sundayCache.get(ws);
    let found=false;
    try{
      const parser=window.LBGTkbParserV2;
      if(parser?.scanAssignments)found=(parser.scanAssignments(ws)||[]).some(e=>Number(e.day)===8);
      else{
        const codes=new Set(readTeachers(ws,true).map(x=>txt(x?.code).toUpperCase()).filter(Boolean));
        if(codes.size)ws.eachRow({includeEmpty:false},row=>{if(found)return;for(let c=65;c<=74;c++){const value=txt(row.getCell(c).text).toUpperCase();if(value&&codes.has(value)){found=true;break}}})
      }
    }catch{}
    sundayCache.set(ws,found);return found
  }
  const daysForWorksheet=ws=>weekHasSunday(ws)?[2,3,4,5,6,7,8]:[2,3,4,5,6,7],daysForReport=a=>daysForWorksheet(worksheet(a?.sheet)||currentWorksheet()),dayLabel=d=>Number(d)===8?'Chủ nhật':`Thứ ${Number(d)}`,endDate=(start,sun)=>start instanceof Date&&!Number.isNaN(start.getTime())?new Date(start.getTime()+(sun?6:5)*864e5):null;
  const reportRules=()=>window.LBGReportPayRulesV1;
  const slotEntries=(a,d,s,p)=>reportRules()?.displayEntries(a?.entries||[],d,s,p)||(a?.entries||[]).filter(e=>Number(e.day)===Number(d)&&e.session===s&&Number(e.teachingPeriod??e.period)===Number(p));
  const classReportText=e=>{const base=txt(e?.className),note=txt(e?.groupNote);return note?`${base} - ${note}`:base};
  function reportTotals(a){const main=Number(a?.total)||0,plus=reportRules()?.scanPlus(worksheet(a?.sheet)||currentWorksheet(),a?.code)||0;return reportRules()?.totals(main,plus)||{main,plus,total:main+plus}}
  function reportTotalText(a){const t=reportTotals(a);return reportRules()?.totalText(t.main,t.plus)||(t.plus?`TỔNG: ${t.main} tiết + ${t.plus} tiết = ${t.total} tiết`:`TỔNG: ${t.main} tiết`)}
  const STEM_GA_SEQUENCE=[3,6,13,16,20,23,27,32,35];
  function stemGaOrdinal(ga){
    const n=Number(ga);if(!Number.isFinite(n))return null;
    const seq=window.LBGGaRoleTrackStaleRepairV1?.STEM_SEQUENCE||STEM_GA_SEQUENCE,i=seq.indexOf(Math.round(n));
    return i>=0?i+1:null
  }
  function reportEntryTrack(a,e){
    const direct=txt(e?.gaTrack||e?.track||e?.actualCategory||e?.role).toUpperCase();
    if(direct==='STEM')return'stem';
    if(direct==='KNS'||direct==='CTV'||direct==='CTV KNS')return'kns';
    const ws=worksheet(a?.sheet)||currentWorksheet(),code=txt(e?.code||a?.code).toUpperCase();
    if(!ws||!code)return'';
    const fallback=(sheet,c)=>window.LBGTeacherIntelligenceV6?.summaryRoles?.(sheet)?.get?.(txt(c).toUpperCase())?.role||'KNS';
    try{
      const safe=window.LBGGaRoleTrackStaleRepairV1,role=safe?.roleFor?safe.roleFor(ws,code,e||{},fallback,book(),window.LBGTeacherIntelligenceV6):fallback(ws,code);
      return txt(role).toUpperCase()==='STEM'?'stem':'kns'
    }catch{return txt(fallback(ws,code)).toUpperCase()==='STEM'?'stem':'kns'}
  }
  function locationGaTrack(a,d,s,loc){
    const rows=(a?.entries||[]).filter(e=>Number(e?.day)===Number(d)&&txt(e?.session)===txt(s)&&locOf(e).key===txt(loc?.key));
    if(rows.some(e=>reportEntryTrack(a,e)==='stem'))return'stem';
    if(rows.length)return'kns';
    return reportEntryTrack(a,{code:a?.code})
  }
  function gaDisplayValue(a,d,s,loc){
    const raw=gaValue(a,d,s,loc);if(txt(raw)==='')return'';
    const n=Number(raw);if(!Number.isFinite(n))return txt(raw);
    const value=Math.round(n),ordinal=locationGaTrack(a,d,s,loc)==='stem'?stemGaOrdinal(value):null;
    return ordinal?`${value} (${ordinal})`:`${value}`
  }

  function displayLines(value){
    return txt(value).replace(/<br\s*\/?\s*>/gi,'\n').split(/\n+/).map(x=>txt(x).replace(/^\s*[+•-]\s*/,'').replace(/\s+/g,' ')).filter(Boolean)
  }
  function isThuyLuong(value){return /(^|\b)THUY LUONG(?:\b|$)/.test(fold(value))}
  function isDailyLocationNoise(line){
    const f=fold(line),hasClass=/\d\s*\/\s*\d/.test(line);
    if(!f)return true;
    if(/^LAI AN\s*:/.test(f)&&hasClass)return true;
    if(/^TIEN NON\b/.test(f)&&hasClass)return true;
    if(/^PHU THANH\s*:/.test(f)&&hasClass)return true;
    if(/CON LAI LA CO SO CHINH/.test(f))return true;
    if(/13\s+14\s+23\s+24\s+33\s+34\s+43\s+44\s+54\s+55/.test(f)&&/CO SO LE/.test(f))return true;
    if(/THANH LAM BO/.test(f)&&/DUONG MONG/.test(f)&&/KHOI/.test(f))return true;
    if(/BUOI SANG/.test(f)&&/7H?\s*15/.test(f))return true;
    if(/BUOI CHIEU/.test(f)&&/13H?\s*30/.test(f))return true;
    return false
  }
  function cleanDailySiteText(value){return displayLines(value).filter(line=>!isDailyLocationNoise(line)).join(' • ')}
  function displaySchoolName(value){return isThuyLuong(value)?'THỦY LƯƠNG':txt(value)}
  function dailyLocationText(e){
    const rawSchool=txt(e?.schoolName||e?.school),schoolName=displaySchoolName(rawSchool);
    if(isThuyLuong(rawSchool))return schoolName;
    let siteDisplay=cleanDailySiteText(e?.siteDisplay||e?.siteName);
    if(!siteDisplay){
      const labelLines=displayLines(e?.locationLabel).filter(line=>fold(line)!==fold(rawSchool)&&fold(line)!==fold(schoolName)&&!isDailyLocationNoise(line));
      siteDisplay=labelLines.join(' • ')
    }
    return[schoolName,siteDisplay].filter(Boolean).join(' • ')||schoolName
  }
  function locOf(e){
    const rawSchool=txt(e?.schoolName||e?.school),rawSite=txt(e?.siteDisplay||e?.siteName),rawLabel=txt(e?.locationLabel)||(rawSite?`${rawSchool}\n${rawSite}`:rawSchool);
    const key=txt(e?.locationKey)||`${fold(rawSchool)}|${fold(rawSite)}`;
    const schoolName=displaySchoolName(rawSchool),siteDisplay=isThuyLuong(rawSchool)||window.LBGGaSuggestionCrossVersionV1?.isOperationalNoteSite?.(e)?'':cleanDailySiteText(rawSite),label=isThuyLuong(rawSchool)?schoolName:rawLabel;
    return{key,schoolName,siteDisplay,label,legacySchool:txt(e?.school||rawSchool)}
  }
  function locationList(a,d,s){
    const map=new Map();
    for(const e of(a?.entries||[])){
      if(Number(e.day)!==Number(d)||e.session!==s)continue;
      const loc=locOf(e);if(!loc.key&&!loc.label)continue;
      if(!map.has(loc.key||loc.label))map.set(loc.key||loc.label,loc)
    }
    return[...map.values()]
  }

  function reportKey(a,prefix=GA_PREFIX){return`${prefix}:${activeVersion()}:${txt(a?.sheet)}:${txt(a?.code||a?.teacherName)}`}
  function ensureGa(a){
    if(!a)return{};if(a.gaValues&&typeof a.gaValues==='object')return a.gaValues;
    try{
      const current=JSON.parse(localStorage.getItem(reportKey(a))||'null');
      if(current&&typeof current==='object'){a.gaValues=current;return a.gaValues}
      const legacy=JSON.parse(localStorage.getItem(reportKey(a,LEGACY_GA_PREFIX))||'{}');
      a.gaValues=legacy&&typeof legacy==='object'?legacy:{}
    }catch{a.gaValues={}}
    return a.gaValues
  }
  const gaKey=(d,s,loc)=>`${Number(d)}|${txt(s)}|${txt(loc?.key||loc?.label)}`,legacyGaKey=(d,s,loc)=>`${Number(d)}|${txt(s)}|${txt(loc?.legacySchool||loc?.schoolName)}`;
  // Mốc GA người dùng đã xác nhận từ báo giảng tuần 12: riêng lớp 3/4
  // Hà Thế Hạnh – Tứ Hạ 1 cũ, sáng Thứ Tư 23T11, GV Ngô Thị Mỹ Linh.
  // Không áp dụng GA11 cho cả trường, khối hoặc tuần khác.
  function confirmedHaTheHanh34Ga11(a,d,s,loc){
    const name=fold(a?.teacherName),code=txt(a?.code).toUpperCase();
    const school=fold(loc?.schoolName),site=fold(loc?.siteDisplay||loc?.label);
    return txt(a?.sheet).toUpperCase()==='23T11'&&Number(d)===4&&txt(s)==='Sáng'&&
      (code==='M.LINH'||name==='NGO THI MY LINH')&&school==='HA THE HANH'&&
      /\bTU HA 1 CU\b/.test(site);
  }
  function applyConfirmedHaTheHanh34Ga11(a,d,s,loc,data){
    if(!confirmedHaTheHanh34Ga11(a,d,s,loc))return false;
    const canonical=gaKey(d,s,loc),legacy=legacyGaKey(d,s,loc),
      classKeys=[`@CLASS|4|Sáng|${txt(loc?.key||loc?.label)}|3/4`,
        `@CLASS|4|Sáng|${txt(loc?.legacySchool||loc?.schoolName)}|3/4`];
    const keys=[canonical,...[legacy,...classKeys].filter(k=>Object.prototype.hasOwnProperty.call(data,k))];
    const changed=keys.some(k=>txt(data[k])!=='11');
    if(changed){
      // Trước khi đổi GA12 đã lưu, chỉ sao lưu đúng bản báo giảng liên quan.
      try{
        const backup=`lbgGaConfirmedCorrectionBackupV1:${reportKey(a)}:HA_THE_HANH_3_4_23T11`;
        if(!localStorage.getItem(backup))
          localStorage.setItem(backup,JSON.stringify({confirmedGa:11,previous:{...data}}));
      }catch{}
      for(const key of keys)data[key]='11';
      try{localStorage.setItem(reportKey(a),JSON.stringify(data))}catch{}
    }
    // Nếu trước đó hệ thống gắn nhãn "(GA 12)" riêng cho lớp thì bỏ nhãn sai.
    for(const e of a?.entries||[]){
      if(Number(e?.day)!==4||txt(e?.session)!=='Sáng'||
         fold(e?.schoolName||e?.school)!=='HA THE HANH'||
         !/\bTU HA 1 CU\b/.test(fold(e?.siteDisplay||e?.siteName)))continue;
      if(/^3\/4\s*\(GA\s*12\)$/i.test(txt(e?.className)))e.className='3/4';
    }
    return true;
  }
  // Mốc thực dạy do người dùng xác nhận 27/11/2026, từ file TKB (3):
  // Tuần 23T11, Phú Tân, thứ Sáu chiều tiết 4: lớp 4/6, ĐỨC/ĐỨCP = GA11.
  // Không thay GA12 của Thủy Dương hay các lớp/tuần/cơ sở khác.
  function confirmedPhuTan46Ga11(a,d,s,loc){
    if(txt(a?.sheet).toUpperCase()!=='23T11'||Number(d)!==6||txt(s)!=='Chiều'||
       fold(loc?.schoolName)!=='PHU TAN'||txt(a?.code).toUpperCase()!=='ĐỨC')return false;
    const matches=(a?.entries||[]).filter(e=>
      Number(e?.day)===6&&txt(e?.session)==='Chiều'&&
      Number(e?.teachingPeriod??e?.period)===4&&
      txt(e?.code).toUpperCase()==='ĐỨC'&&
      fold(e?.schoolName||e?.school)==='PHU TAN'&&
      /^4\s*\/\s*6(?:\b|\s|$)/.test(txt(e?.classRaw||e?.className))&&
      txt(locOf(e).key)===txt(loc?.key));
    return matches.length===1;
  }
  function applyConfirmedPhuTan46Ga11(a,d,s,loc,data){
    if(!confirmedPhuTan46Ga11(a,d,s,loc))return false;
    const canonical=gaKey(d,s,loc),legacy=legacyGaKey(d,s,loc);
    const classKeys=[`@CLASS|6|Chiều|${txt(loc?.key||loc?.label)}|4/6`,
      `@CLASS|6|Chiều|${txt(loc?.legacySchool||loc?.schoolName)}|4/6`];
    const keys=[canonical,...[legacy,...classKeys].filter(k=>Object.prototype.hasOwnProperty.call(data,k))];
    if(keys.some(k=>txt(data[k])!=='11')){
      try{
        const backup=`lbgGaConfirmedCorrectionBackupV1:${reportKey(a)}:PHU_TAN_4_6_23T11`;
        if(!localStorage.getItem(backup))
          localStorage.setItem(backup,JSON.stringify({confirmedGa:11,previous:{...data}}));
      }catch{}
      for(const key of keys)data[key]='11';
      try{localStorage.setItem(reportKey(a),JSON.stringify(data))}catch{}
    }
    return true;
  }
  function gaValue(a,d,s,loc){
    const data=ensureGa(a),newKey=gaKey(d,s,loc);
    if(applyConfirmedHaTheHanh34Ga11(a,d,s,loc,data)||applyConfirmedPhuTan46Ga11(a,d,s,loc,data))return'11';
    if(data[newKey]!=null)return String(data[newKey]);
    const old=data[legacyGaKey(d,s,loc)];
    return old==null?'':String(old)
  }
  function saveGa(a){try{localStorage.setItem(reportKey(a),JSON.stringify(ensureGa(a)))}catch{}}
  function safeGa(v){if(txt(v)==='')return'';const n=Number(v);return Number.isFinite(n)&&n>=0?String(Math.round(n)):''}

  function locationEditor(a,d,s){
    const list=locationList(a,d,s);if(!list.length)return'';
    return list.map(loc=>{
      const value=gaValue(a,d,s,loc),stem=locationGaTrack(a,d,s,loc)==='stem',ordinal=stem?stemGaOrdinal(value):null;
      return`<div class="lbg-r4-location">
      <div class="lbg-r4-school-name">${escHtml(loc.schoolName||loc.label)}</div>
      ${loc.siteDisplay?`<div class="lbg-r4-site">${escHtml(loc.siteDisplay)}</div>`:''}
      <label>(GA <input class="lbg-r4-ga" type="number" min="0" step="1" inputmode="numeric" value="${escHtml(value)}" data-stem="${stem?'1':'0'}" data-day="${d}" data-session="${encodeURIComponent(s)}" data-location="${encodeURIComponent(loc.key||loc.label)}" data-legacy="${encodeURIComponent(loc.legacySchool||loc.schoolName)}"><span class="lbg-r4-stem-ordinal">${ordinal?` (${ordinal})`:''}</span>)</label>
    </div>`
    }).join('<div class="lbg-r4-sep">/</div>')
  }
  function bindGa(a){
    q('preview')?.querySelectorAll('.lbg-r4-ga').forEach(input=>input.addEventListener('input',()=>{
      const loc={key:decodeURIComponent(input.dataset.location||''),legacySchool:decodeURIComponent(input.dataset.legacy||'')},key=gaKey(Number(input.dataset.day),decodeURIComponent(input.dataset.session||''),loc),value=safeGa(input.value);
      input.value=value;if(value==='')delete ensureGa(a)[key];else ensureGa(a)[key]=value;saveGa(a);
      const suffix=input.parentElement?.querySelector?.('.lbg-r4-stem-ordinal'),ordinal=input.dataset.stem==='1'?stemGaOrdinal(value):null;if(suffix)suffix.textContent=ordinal?` (${ordinal})`:''
    }))
  }

  function style(){
    if(q('lbgReportEngineV4Css'))return;
    const s=document.createElement('style');s.id='lbgReportEngineV4Css';s.textContent=`
      .lbg-r4-help{margin:0 0 10px;padding:9px 11px;border:1px solid #bfdbfe;border-radius:11px;background:#eff6ff;color:#1e40af;font-size:12px}
      .lbg-r4-sunday{display:inline-flex;margin-left:7px;padding:3px 7px;border:1px solid #fed7aa;border-radius:999px;background:#fff7ed;color:#9a3412;font:800 10px system-ui,sans-serif;vertical-align:middle}
      .lbg-r4-location{display:grid;justify-items:center;gap:2px;padding:4px 2px}
      .lbg-r4-school-name{font-weight:900;line-height:1.15;text-transform:uppercase}
      .lbg-r4-site{font-weight:700;line-height:1.15;font-size:12px}
      .lbg-r4-location label{font-weight:800;white-space:nowrap}
      .lbg-r4-ga{width:68px;min-width:68px;height:34px;box-sizing:border-box;padding:4px 8px;border:1px solid #94a3b8;border-radius:8px;background:#fff;text-align:center;font:800 15px "Times New Roman",serif;appearance:textfield;-moz-appearance:textfield}
      .lbg-r4-stem-ordinal{font-weight:900;color:#9a3412}.lbg-r4-ga::-webkit-outer-spin-button,.lbg-r4-ga::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
      .lbg-r4-ga:focus{outline:2px solid #0f766e;border-color:#0f766e}.lbg-r4-sep{font-weight:900}
      .sheet.lbg-r4-seven{min-width:1180px}.sheet.lbg-r4-six{min-width:1020px}
      #compare[data-lbg-r4="1"]{white-space:nowrap}`;
    document.head.appendChild(s)
  }
  function renderPreviewV4(a){
    if(!a)return;style();ensureGa(a);
    const totals=reportTotals(a),ds=daysForReport(a),sun=ds.includes(8),end=endDate(a.start,sun);let rows='';
    for(const session of ['Sáng','Chiều']){
      rows+=`<tr><td class="session" rowspan="6">${session}</td><td class="session">Tiết</td>${ds.map(d=>`<td class="school">${locationEditor(a,d,session)}</td>`).join('')}</tr>`;
      for(let p=1;p<=5;p++)rows+=`<tr><td>Tiết ${p}</td>${ds.map(d=>{
        const first=locationList(a,d,session)[0]?.key||'';
        return`<td>${slotEntries(a,d,session,p).map(e=>{const loc=locOf(e);return`<span class="${first&&loc.key!==first?'red':''}">${escHtml(classReportText(e))}</span>`}).join(' & ')}</td>`
      }).join('')}</tr>`
    }
    const cap=q('caption');if(cap)cap.innerHTML=`${escHtml(a.teacherName)} • ${totals.total} tiết${totals.plus?` (${totals.main} + ${totals.plus} cộng)`:''}${sun?'<span class="lbg-r4-sunday">Tuần có Chủ nhật</span>':''}`;
    const preview=q('preview');
    if(preview)preview.innerHTML=`<div class="lbg-r4-help"><b>Trường và điểm dạy được tách riêng theo TKB.</b> Lớp/nhóm có nhãn “- TIẾT N” được đặt đúng vào hàng Tiết N và các ô nguồn của cùng một lớp ghép chỉ hiển thị một lần. Số GA có thể chỉnh trực tiếp.</div><div class="sheet ${sun?'lbg-r4-seven':'lbg-r4-six'}"><div class="title"><h2>LỊCH BÁO GIẢNG NĂM HỌC ${escHtml(q('year')?.value)} - ${Number(q('year')?.value)+1}</h2><h3>Tuần ${escHtml(a.week||'...')}</h3><p>${a.start&&end?'(Từ ngày '+a.start.toLocaleDateString('vi-VN')+' đến ngày '+end.toLocaleDateString('vi-VN')+')':'(Chưa xác định ngày từ tên sheet)'}</p></div><table class="report"><tr>${['Buổi','Tiết',...ds.map(dayLabel)].map(x=>`<th style="height:62px;vertical-align:middle">${escHtml(x)}</th>`).join('')}</tr>${rows}</table><div class="foot"><span>${escHtml(reportTotalText(a))}</span><span>Giáo viên: ${escHtml(a.teacherName)}</span></div></div>`;
    bindGa(a);if(q('previewCard'))q('previewCard').hidden=false
  }

  function styleCell(cell,fill,bold=false,size=12){cell.alignment={horizontal:'center',vertical:'middle',wrapText:true};cell.font={name:'Times New Roman',size,bold};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:fill}};cell.border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}}}
  function colLetter(n){let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)}return s}
  const safeFile=v=>txt(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/Đ/g,'D').replace(/đ/g,'d').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'')||'GIAO_VIEN';
  function uniqueSheetName(bookOut,name){let base=txt(name).replace(/[\\/?*\[\]:]/g,' ').replace(/\s+/g,' ').trim().slice(0,31)||'GIÁO VIÊN',out=base,n=2;while(bookOut.getWorksheet(out)){const x=` (${n++})`;out=base.slice(0,31-x.length)+x}return out}
  function gaLocationText(a,d,s){
    return locationList(a,d,s).map(loc=>{
      const lines=[loc.schoolName||loc.label];if(loc.siteDisplay)lines.push(loc.siteDisplay);
      const tie=a.__lbgGaProfiles?.some(p=>p.day===d&&p.session===s&&p.loc.key===loc.key&&p.tie);
      if(tie)lines.push('(Nhiều GA)');else if(txt(gaValue(a,d,s,loc)))lines.push(`(GA ${gaDisplayValue(a,d,s,loc)})`);else lines.push('(Cần đối chiếu GA)');return lines.join('\n')
    }).join('\n/\n')
  }
  function addReportSheet(bookOut,a,name){
    ensureGa(a);
    const totals=reportTotals(a),ws=bookOut.addWorksheet(uniqueSheetName(bookOut,name)),ds=daysForReport(a),sun=ds.includes(8),last=2+ds.length,endCol=colLetter(last),year=Number(q('year')?.value)||new Date().getFullYear();
    ws.pageSetup={orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:1,margins:{left:.2,right:.2,top:.3,bottom:.3,header:.1,footer:.1}};
    [`A1:${endCol}1`,`A2:${endCol}2`,`A3:${endCol}3`,'A5:A10','A11:A16','A17:D17',`E17:${endCol}17`].forEach(r=>ws.mergeCells(r));
    ws.getCell('A1').value=`LỊCH BÁO GIẢNG NĂM HỌC ${year} - ${year+1}`;ws.getCell('A2').value='Tuần '+(a.week||'');
    const end=endDate(a.start,sun);if(a.start&&end)ws.getCell('A3').value=`(Từ ngày ${a.start.toLocaleDateString('vi-VN')} đến ngày ${end.toLocaleDateString('vi-VN')})`;
    ws.getRow(4).values=['Buổi','Tiết',...ds.map(dayLabel)];
    for(const[session,sr,pr]of[['Sáng',5,6],['Chiều',11,12]]){
      ws.getCell(sr,1).value=session;ws.getCell(sr,2).value='Tiết';for(let p=1;p<=5;p++)ws.getCell(pr+p-1,2).value='Tiết '+p;
      ds.forEach((d,i)=>{
        const col=i+3,primary=locationList(a,d,session)[0]?.key||'';ws.getCell(sr,col).value=gaLocationText(a,d,session);
        for(let p=1;p<=5;p++){
          const items=slotEntries(a,d,session,p),cell=ws.getCell(pr+p-1,col);
          cell.value=items.length?{richText:items.flatMap((e,k)=>{const loc=locOf(e);return[{text:(k?' & ':'')+classReportText(e),font:{name:'Times New Roman',size:12,color:{argb:primary&&loc.key!==primary?'FFFF0000':'FF000000'}}}]})}:''
        }
      })
    }
    ws.getCell('A17').value=reportTotalText(a);ws.getCell('E17').value='Giáo viên: '+txt(a.teacherName);
    ws.columns=[{width:9},{width:10},...ds.map(()=>({width:sun?19:21}))];
    for(let r=1;r<=17;r++){
      ws.getRow(r).height=r<=3?26:r===4?42:(r===5||r===11?86:34);
      for(let c=1;c<=last;c++)styleCell(ws.getCell(r,c),[1,2,3,17].includes(r)?'FFB9E6A5':(r===4||c<=2?'FFF6C9AE':'FFDFF5E4'),[4,5,11,17].includes(r),r===1?18:r===2?15:12)
    }
    ws.getCell('E17').font={name:'Times New Roman',size:12,bold:true,italic:true};return ws
  }

  function selectedTeachers(){
    const ws=currentWorksheet();if(!ws)return[];
    const allowed=new Map(readTeachers(ws,false).map(x=>[txt(x.code).toUpperCase(),{code:txt(x.code),name:txt(x.name||x.teacherName||x.code)}])),picked=[...selection.values()].filter(x=>allowed.has(txt(x.code).toUpperCase()));
    if(picked.length)return picked;
    const code=txt(q('teacher')?.value),opt=q('teacher')?.selectedOptions?.[0];if(code)return[{code,name:txt(opt?.dataset?.name||allowed.get(code.toUpperCase())?.name||code)}];
    try{if(typeof result!=='undefined'&&result?.code)return[{code:result.code,name:result.teacherName||result.code}]}catch{}
    return[]
  }
  function reportsForExport(){
    const ws=currentWorksheet();if(!ws)throw new Error('Hãy chọn tuần trước khi xuất.');
    const list=selectedTeachers();if(!list.length)throw new Error('Hãy chọn ít nhất một giáo viên.');
    return list.map(t=>{const a=analyzeNow(ws,t.code,t.name);ensureGa(a);return a}).filter(a=>reportTotals(a).total>0)
  }
  function loadScript(url,name){return new Promise((ok,no)=>{if(window[name])return ok(window[name]);const s=document.createElement('script');s.src=url;s.onload=()=>ok(window[name]);s.onerror=()=>no(new Error('Không tải được thư viện ZIP.'));document.head.appendChild(s)})}
  function reviewGa(reports,per){
    const count=reports.reduce((n,a)=>n+a.review.length,0);
    if(!count)return true;
    return new Promise(resolve=>{
      const box=document.createElement('dialog');
      box.style.cssText='width:min(94vw,710px);max-height:88vh;border:0;border-radius:16px;padding:22px;color:#17324a;box-shadow:0 16px 65px #132f4960';
      box.innerHTML='<h2 style="margin:0">Đối chiếu '+count+' mục lệch GA</h2><p>Nếu số đã lưu đi trước đúng một bài, lịch lớp được chọn sẵn. Các chênh lệch khác giữ số đã lưu. Chỉ thay đổi bản xuất lần này.</p><div style="max-height:48vh;overflow:auto"></div><footer style="display:flex;gap:12px;justify-content:flex-end;margin-top:16px"><button type="button" class="btn">Hủy</button><button type="button" class="btn">Xuất theo lựa chọn</button></footer>';
      const list=box.querySelector('div'),fields=[];
      for(const a of reports)for(const item of a.review){
        const {e,saved,ga,ahead}=item,label=document.createElement('label'),select=document.createElement('select');
        label.style.cssText='display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 0;border-bottom:1px solid #d8e1ec';
        label.textContent=[a.code,e.schoolName||e.school,e.siteDisplay,e.classRaw||e.__lbgBaseClassName,e.session+' T'+e.day].filter(Boolean).join(' · ');
        select.style.width='auto';
        select.add(new Option('Lịch lớp · GA '+ga,ga));
        select.add(new Option('Đã lưu · GA '+saved,saved));
        select.value=String(ahead?ga:saved);
        label.append(select);list.append(label);fields.push({a,key:item.key,select});
      }
      const [cancel,ok]=box.querySelectorAll('button');
      cancel.onclick=()=>box.close();
      ok.onclick=()=>box.close('export');
      box.onclose=()=>{
        const accepted=box.returnValue==='export';box.remove();
        if(accepted){
          for(const {a,key,select} of fields)a.gaValues[key]=select.value;
          for(const a of reports)if(a.review.length)per.decorateReport(a,a.gaValues);
        }
        resolve(accepted);
      };
      document.body.append(box);box.showModal();
    });
  }
  async function exportUnified(){
    const button=q('export');if(!button)return;const old=button.textContent;button.disabled=true;button.textContent='Đang tạo file…';
    try{
      if(!window.ExcelJS||!window.saveAs)throw new Error('Thư viện xuất Excel chưa sẵn sàng.');
      const originals=reportsForExport();if(!originals.length)throw new Error('Không có tiết dạy để xuất.');
      const per=window.LBGGaPerClassV2,ws=currentWorksheet(),version=activeVersion();
      if(!per?.weekIndex)throw Error('Đang tải bộ đối chiếu giáo án. Vui lòng thử lại.');
      const index=await per.weekIndex(originals[0].sheet);
      if(ws!==currentWorksheet())throw Error('Đã đổi tuần trong lúc tạo file.');
      const reports=originals.map(a=>per.exportCopy(a,index));
      if(!await reviewGa(reports,per))return;
      if(ws!==currentWorksheet()||version!==activeVersion())throw Error('Đã đổi tuần hoặc phiên bản trong lúc đối chiếu.');
      const mode=document.querySelector('input[name="multiExportMode"]:checked')?.value||'workbook';
      if(reports.length===1){
        const out=new ExcelJS.Workbook();addReportSheet(out,reports[0],'TUẦN '+(reports[0].week||''));
        saveAs(new Blob([await out.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`LICH_BAO_GIANG_${safeFile(reports[0].teacherName)}_${safeFile(reports[0].sheet)}.xlsx`)
      }else if(mode==='zip'){
        const JSZip=window.JSZip||await loadScript('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js','JSZip'),zip=new JSZip();
        for(const a of reports){const out=new ExcelJS.Workbook();addReportSheet(out,a,'TUẦN '+(a.week||''));zip.file(`LICH_BAO_GIANG_${safeFile(a.teacherName)}_${safeFile(a.sheet)}.xlsx`,await out.xlsx.writeBuffer())}
        saveAs(await zip.generateAsync({type:'blob',compression:'DEFLATE'}),`LICH_BAO_GIANG_${safeFile(reports[0].sheet)}_${reports.length}_GIAO_VIEN.zip`)
      }else{
        const out=new ExcelJS.Workbook();reports.forEach(a=>addReportSheet(out,a,`${a.code} - ${a.teacherName}`));
        saveAs(new Blob([await out.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`LICH_BAO_GIANG_${safeFile(reports[0].sheet)}_${reports.length}_GIAO_VIEN.xlsx`)
      }
      if(typeof toast==='function')toast(`Đã xuất lịch của ${reports.length} giáo viên${weekHasSunday(currentWorksheet())?' • có cột Chủ nhật':''}.`)
    }catch(error){console.error(error);alert('Không xuất được file: '+(error?.message||String(error)))}
    finally{button.disabled=false;button.textContent=selection.size>1?`⇩ Xuất Excel (${selection.size} GV)`:'⇩ Xuất Excel'}
  }

  function trackSelection(event){const input=event.target?.closest?.('#multiTeacherList input[type="checkbox"]');if(!input)return;const item=readTeachers(currentWorksheet(),false).find(x=>txt(x.code)===txt(input.value));if(input.checked&&item)selection.set(txt(item.code),{code:txt(item.code),name:txt(item.name||item.teacherName||item.code)});else selection.delete(txt(input.value))}
  function trackButtons(event){const b=event.target?.closest?.('button');if(!b)return;if(b.id==='multiClearAll')setTimeout(()=>selection.clear(),0);if(b.id==='multiSelectAll')setTimeout(()=>{selection.clear();readTeachers(currentWorksheet(),false).forEach(x=>selection.set(txt(x.code),{code:txt(x.code),name:txt(x.name||x.teacherName||x.code)}))},0)}
  function compareLabel(){const b=q('compare');if(!b)return;const label='⇄ So sánh phiên bản TKB',title='So sánh lịch của cùng một giáo viên giữa phiên bản TKB đang dùng và một phiên bản TKB khác.';if(b.textContent!==label)b.textContent=label;if(b.title!==title)b.title=title;if(b.dataset.lbgR4!=='1')b.dataset.lbgR4='1'}
  function weeklyDays(){const select=q('weeklyOffDay');if(!select)return;const weekName=q('weeklyStatsWeek')?.value||q('week')?.value,ws=worksheet(weekName);if(!ws)return;const ds=daysForWorksheet(ws),start=typeof startDate==='function'?startDate(ws.name):null,old=Number(select.value),sig=ds.join(',')+'|'+ws.name;if(select.dataset.lbgR4Days===sig)return;select.dataset.lbgR4Days=sig;select.innerHTML=ds.map(d=>{let label=dayLabel(d);if(start instanceof Date&&!Number.isNaN(start.getTime())){const date=new Date(start.getFullYear(),start.getMonth(),start.getDate(),12);date.setDate(date.getDate()+(d===8?6:d-2));label+=` – ${date.toLocaleDateString('vi-VN')}`}return`<option value="${d}">${escHtml(label)}</option>`}).join('');if(ds.includes(old))select.value=String(old);select.disabled=false}
  function install(){style();if(window.renderPreview!==renderPreviewV4)window.renderPreview=renderPreviewV4;window.LBGReportEngineV4={weekHasSunday,daysForWorksheet,daysForReport,renderPreview:renderPreviewV4,addReportSheet,ensureGa,locationList,classReportText,slotEntries,reportTotals,reportTotalText,stemGaOrdinal,reportEntryTrack,locationGaTrack,gaDisplayValue,displaySchoolName,cleanDailySiteText,dailyLocationText};compareLabel();weeklyDays()}
  // Giới hạn việc gắn lại UI khi DOM thay đổi liên tục: tối đa 1 lần/400ms.
  let queueTimer=null;
  function queue(){
    if(queueTimer!==null||document.hidden)return;
    queueTimer=setTimeout(()=>{queueTimer=null;install()},400);
  }

  document.addEventListener('change',event=>{trackSelection(event);if(event.target?.id==='week'){selection.clear();sundayCache.delete(currentWorksheet());setTimeout(queue,40)}if(event.target?.id==='weeklyStatsWeek')setTimeout(()=>{const s=q('weeklyOffDay');if(s)s.dataset.lbgR4Days='';weeklyDays()},20)},true);
  document.addEventListener('click',event=>{trackButtons(event);const button=event.target?.closest?.('#export');if(button){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();exportUnified()}},true);
  function start(){install();observer=new MutationObserver(queue);observer.observe(document.body,{childList:true,subtree:true});window.addEventListener('beforeunload',()=>observer?.disconnect(),{once:true})}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();