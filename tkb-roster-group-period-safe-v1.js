'use strict';
(function(root,factory){
  const api=factory(root||{});
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.LBGTkbRosterGroupPeriodSafeV1=api;
  if(root&&root.document)api.install();
})(typeof window!=='undefined'?window:globalThis,function(root){
  const VERSION='20261124.1';
  const txt=v=>String(v??'').replace(/\r/g,'').trim();
  const fold=v=>txt(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/Đ/g,'D').replace(/đ/g,'d').toUpperCase().replace(/\s+/g,' ');
  const mergeCache=new WeakMap(),mergeColumnCache=new WeakMap(),plusCache=new WeakMap();

  function periodHintFromText(value){
    const f=fold(value);
    let m=f.match(/\bKHOI\s*[1-5]\s*[-–—:]?\s*DAY\s*(?:TRONG\s*LOP\s*)?(?:[-–—:]\s*)?TIET\s*([1-5])\b/);
    if(m)return Number(m[1]);
    m=f.match(/\bMOI\s*NGUOI\s*1\s*LOP\b.*\bDAY\s*(?:TRONG\s*LOP\s*)?(?:[-–—:]\s*)?TIET\s*([1-5])\b/);
    if(m)return Number(m[1]);
    m=f.match(/\bHOC\s+TIET\s*([1-5])\b.*\bMOI\s+(?:GV|GIAO\s+VIEN)\s*\/\s*LOP\b/);
    return m?Number(m[1]):null;
  }
  function explicitGroupPeriod(value){
    const f=fold(value);
    const m=f.match(/\b(?:KHOI|LOP)\s*[1-5]\s*\(\s*\d+\s*LOP\s*\)\s*[-–—:]?\s*TIET\s*([1-5])\b/);
    return m?Number(m[1]):null;
  }

  function lettersCol(s){let n=0;for(const ch of String(s||''))n=n*26+ch.charCodeAt(0)-64;return n}
  function mergeRanges(ws){
    if(!ws)return[];
    if(mergeCache.has(ws))return mergeCache.get(ws);
    const out=[],seen=new Set(),add=range=>{
      if(!range)return;
      let c1=null,r1=null,c2=null,r2=null,ref='';
      if(typeof range==='string'){
        ref=range;const m=range.match(/([A-Z]+)(\d+):([A-Z]+)(\d+)/);
        if(m){c1=lettersCol(m[1]);r1=Number(m[2]);c2=lettersCol(m[3]);r2=Number(m[4])}
      }else{
        const model=range.model||range,top=Number(model?.top),left=Number(model?.left),bottom=Number(model?.bottom),right=Number(model?.right);
        if([top,left,bottom,right].every(Number.isFinite)){r1=top;c1=left;r2=bottom;c2=right;ref=String(range.range||range.ref||'')}
        if(c1==null){
          const raw=String(range.range||range.ref||range._range||''),m=raw.match(/([A-Z]+)(\d+):([A-Z]+)(\d+)/);
          if(m){ref=raw;c1=lettersCol(m[1]);r1=Number(m[2]);c2=lettersCol(m[3]);r2=Number(m[4])}
        }
      }
      if(![c1,r1,c2,r2].every(Number.isFinite))return;
      const key=`${c1}|${r1}|${c2}|${r2}`;if(seen.has(key))return;seen.add(key);out.push({c1,r1,c2,r2,ref:ref||key});
    };
    for(const range of ws?.model?.merges||[])add(range);
    try{for(const range of Object.values(ws?._merges||{}))add(range)}catch{}
    mergeCache.set(ws,out);return out;
  }
  function mergeFor(ws,row,col){
    if(!ws)return null;const c=Number(col),r=Number(row);
    let cols=mergeColumnCache.get(ws);if(!cols){cols=new Map();mergeColumnCache.set(ws,cols)}
    if(!cols.has(c))cols.set(c,mergeRanges(ws).filter(m=>c>=m.c1&&c<=m.c2));
    for(const m of cols.get(c))if(r>=m.r1&&r<=m.r2)return m;return null
  }
  function cellText(cell){
    try{
      const t=txt(cell?.text);if(t)return t;
      const v=cell?.value;if(v==null)return'';
      if(typeof v==='string'||typeof v==='number'||typeof v==='boolean')return txt(v);
      if(Array.isArray(v?.richText))return txt(v.richText.map(x=>x?.text??'').join(''));
      if(v?.result!=null)return txt(v.result);
      if(typeof v?.text==='string')return txt(v.text);
    }catch{}
    return'';
  }
  function masterCell(ws,row,col){
    const m=mergeFor(ws,row,col);
    return m?ws.getCell(m.r1,m.c1):ws.getCell(row,col);
  }
  function sameLocation(parser,ws,rowA,rowB,knownKey=''){
    if(!parser?.locationAt)return true;
    try{
      const a=txt(knownKey)||txt(parser.locationAt(ws,rowA)?.locationKey);
      const b=txt(parser.locationAt(ws,rowB)?.locationKey);
      return !a||!b||a===b;
    }catch{return true}
  }
  function directSiteAt(ws,row,parser=null){
    const r=Number(row);if(!ws?.getCell||!Number.isFinite(r)||r<1)return{direct:false,row:r,text:'',merge:null};
    const siteCol=parser?.layoutColumns?.(ws)?.site||3;
    const merge=mergeFor(ws,r,siteCol);
    if(merge){
      const value=txt(cellText(ws.getCell(merge.r1,merge.c1)));
      return{direct:Boolean(value),row:r,text:value,merge,startRow:merge.r1,endRow:merge.r2};
    }
    const value=txt(cellText(ws.getCell(r,siteCol)));
    return{direct:Boolean(value),row:r,text:value,merge:null,startRow:r,endRow:r};
  }
  function copyLocation(entry,loc,row,reason){
    return{
      ...entry,
      school:txt(loc?.schoolName||loc?.school),
      schoolName:txt(loc?.schoolName||loc?.school),
      schoolNote:txt(loc?.schoolNote),
      schoolKey:txt(loc?.schoolKey),
      siteRaw:txt(loc?.siteRaw),siteType:txt(loc?.siteType),siteName:txt(loc?.siteName),siteDisplay:txt(loc?.siteDisplay),siteKey:txt(loc?.siteKey),
      locationLabel:txt(loc?.locationLabel),locationKey:txt(loc?.locationKey),locationNotes:Array.isArray(loc?.notes)?loc.notes:[],
      locationOriginalKey:txt(entry?.locationKey),locationAnchorRow:Number(row)||null,locationBoundaryRepaired:true,
      locationRepairReason:reason
    };
  }
  function isThuyPhu1ThreeClassHandoff(entry,teacherLoc,classSite,teacherSite,row,classRow){
    const newSchool=fold(teacherLoc?.schoolName||teacherLoc?.school),newSite=fold(teacherLoc?.siteDisplay||teacherLoc?.siteName||teacherLoc?.locationLabel);
    const cls=txt(entry?.className||entry?.classRaw).replace(/\s+/g,'').toUpperCase();
    return Boolean(
      row===classRow+1&&classSite?.direct&&teacherSite?.direct&&
      Number(classSite.endRow)===classRow&&Number(teacherSite.startRow)===row&&
      newSchool==='THUY PHU'&&/\bTHUY PHU\s*1\b/.test(newSite)&&
      ['5/5','1/4','4/5'].includes(cls)
    );
  }

  function repairBoundaryLocation(ws,entry,parser=null){
    if(!ws||!entry||!parser?.locationAt)return entry;
    const row=Number(entry.row),classRow=Number(entry.classRow);
    if(!Number.isFinite(row)||!Number.isFinite(classRow)||row<=0||classRow<=0||classRow>=row)return entry;
    const classSite=directSiteAt(ws,classRow,parser),teacherSite=directSiteAt(ws,row,parser);
    if(!teacherSite.direct)return entry;
    let classLoc={},teacherLoc={};
    try{classLoc=parser.locationAt(ws,classRow)||{}}catch{}
    try{teacherLoc=parser.locationAt(ws,row)||{}}catch{}
    const oldKey=txt(entry.locationKey||classLoc.locationKey),newKey=txt(teacherLoc.locationKey);
    if(!newKey||newKey===oldKey)return entry;
    const oldSchool=fold(entry.schoolName||entry.school||classLoc.schoolName||classLoc.school),newSchool=fold(teacherLoc.schoolName||teacherLoc.school);
    // Thanh Lam cũ: lớp */9 đứng ở hàng CUỐI phân hiệu (ví dụ W198),
    // mã GV ở hàng đầu TRỤ SỞ CHÍNH (W199). Đây vẫn là lớp Thanh Lam,
    // KHÔNG được chuyển sang trụ sở. Chỉ mở khóa đúng 4 lớp này.
    const cls=txt(entry?.className||entry?.classRaw).replace(/\s+/g,'');
    const thanhLamLastRow=Boolean(
      row===classRow+1 && /^[1245]\/9$/.test(cls) &&
      fold(entry?.schoolName||entry?.school)==='THUY PHUONG' &&
      fold(entry?.siteRaw||entry?.siteDisplay).includes('THANH LAM CU') &&
      fold(classLoc?.siteRaw||classLoc?.siteDisplay).includes('THANH LAM CU') &&
      fold(teacherLoc?.siteRaw||teacherLoc?.siteDisplay).includes('25 DA LE') &&
      classSite.direct && teacherSite.direct
    );
    if(thanhLamLastRow)return entry;
    const thuyPhu1Handoff=isThuyPhu1ThreeClassHandoff(entry,teacherLoc,classSite,teacherSite,row,classRow);
    if(oldSchool&&newSchool&&oldSchool!==newSchool&&!thuyPhu1Handoff)return entry;
    // THỦY PHÙ 1: 5/5, 1/4, 4/5 nằm ở dòng cuối block THỦY LƯƠNG,
    // còn HUỆ2 nằm ngay dòng đầu THỦY PHÙ / THỦY PHÙ 1 -> neo theo hàng GV.
    // THỦY PHƯƠNG – 25 DẠ LÊ: hàng lớp 4/2, 4/1 nằm ngay trước vùng merge
    // "TRỤ SỞ CHÍNH - 25 DẠ LÊ", còn hàng ĐỨC nằm trực tiếp trong vùng merge đó.
    const start=Number(teacherSite.startRow)||row;
    const looseBoundary=!classSite.direct&&start>classRow&&start<=row;
    const exactHandoff=Boolean(
      classSite.direct&&teacherSite.direct&&
      Number(classSite.endRow)===classRow&&
      Number(teacherSite.startRow)===row&&
      row===classRow+1
    );
    if(!looseBoundary&&!exactHandoff)return entry;
    const reason=thuyPhu1Handoff?'thuy-phu-1-three-class-row-spill':(exactHandoff?'class-last-row-to-next-site-first-row':'class-row-before-direct-site-block');
    return copyLocation(entry,teacherLoc,row,reason);
  }

  function assignmentToken(parser,ws,value){
    const raw=txt(value).toUpperCase();if(!raw)return null;
    let kind='main',base=raw;
    if(/\+$/.test(raw)){kind='plus';base=raw.slice(0,-1)}
    else if(/P$/.test(raw)){kind='assist';base=raw.slice(0,-1)}
    let resolved=null;
    try{resolved=parser?.resolveTeacherCode?.(ws,kind==='main'?raw:base)||null}catch{}
    if(!resolved&&kind==='main'){try{resolved=parser?.resolveTeacherCode?.(ws,raw)||null}catch{}}
    const code=txt(resolved?.code).toUpperCase();return code?{raw,base,kind,code}:null;
  }
  function assignmentLike(parser,ws,value){return Boolean(assignmentToken(parser,ws,value))}
  function classMetaOf(parser,value){
    try{return parser?.classMeta?.(value)||null}catch{return null}
  }
  function groupRosterCells(ws,anchor,parser=null){
    if(!ws?.getCell||!anchor?.merge||!anchor?.meta)return[];
    const limit=Math.max(1,Number(anchor.meta.classCount)||1),width=Math.max(1,Number(anchor.merge.c2)-Number(anchor.merge.c1)+1);
    const expectedRows=Math.max(1,Math.ceil(limit/width)),maxRows=expectedRows+1,out=[];
    let baseCount=0,reachedAt=null;
    for(let offset=1;offset<=maxRows;offset++){
      const r=Number(anchor.row)+offset;
      if(r>Number(ws.rowCount||r)||!sameLocation(parser,ws,Number(anchor.row),r,anchor.locationKey))break;
      const tokens=[];let boundary=false;
      for(let c=Number(anchor.merge.c1);c<=Number(anchor.merge.c2);c++){
        const value=txt(cellText(masterCell(ws,r,c))).replace(/\s+/g,' ').trim();if(!value)continue;
        const token=assignmentToken(parser,ws,value);
        if(token){tokens.push({row:r,col:c,address:txt(ws.getCell(r,c)?.address),value,...token});continue}
        const meta=classMetaOf(parser,value),type=txt(meta?.classType).toLowerCase();
        if(type&&type!=='unknown')boundary=true;
        else boundary=true;
      }
      if(boundary)break;
      for(const token of tokens){
        if(token.kind==='main'){
          if(baseCount>=limit)continue;
          out.push({...token,baseSlot:true,baseIndex:baseCount+1});baseCount++;
          if(baseCount>=limit&&reachedAt===null)reachedAt=r;
        }else{
          out.push({...token,baseSlot:false,baseIndex:null});
        }
      }
      // Sau khi đủ N lớp, chỉ cho phép thêm đúng 1 hàng để chứa +/P; không kéo sang cụm kế tiếp.
      if(reachedAt!==null&&r>reachedAt)break;
    }
    out.baseCount=baseCount;out.classCount=limit;out.complete=baseCount>=limit;return out;
  }
  function explicitGroupAnchorAt(ws,row,col,parser=null,locationKey=''){
    if(!ws?.getCell)return null;
    const origin=Number(row),column=Number(col),first=Math.max(1,origin-4);
    for(let r=origin-1;r>=first;r--){
      if(!sameLocation(parser,ws,origin,r,locationKey))continue;
      const merge=mergeFor(ws,r,column),cell=masterCell(ws,r,column),value=txt(cellText(cell)).replace(/\s+/g,' ').trim();
      if(!value)continue;
      const period=explicitGroupPeriod(value),meta=classMetaOf(parser,value);
      const combined=meta&&txt(meta.classType).toLowerCase()==='combined';
      if(!period||!combined||!merge)continue;
      if(column<merge.c1||column>merge.c2)continue;
      const anchor={row:r,col:column,period,sourceText:value,merge,meta,locationKey:txt(locationKey)};
      const roster=groupRosterCells(ws,anchor,parser);
      if(!roster.some(x=>Number(x.row)===origin&&Number(x.col)===column))continue;
      return{...anchor,roster,rosterBaseCount:Number(roster.baseCount)||0,rosterComplete:Boolean(roster.complete)};
    }
    return null;
  }

  function periodHintAt(ws,row,col,locationResolver=null,originLocationKey=''){
    if(!ws?.getCell||!Number.isFinite(Number(row))||!Number.isFinite(Number(col)))return null;
    const origin=Number(row),first=Math.max(1,origin-6),last=Math.min(Number(ws.rowCount||origin+2),origin+2);
    let baseKey=txt(originLocationKey);
    if(!baseKey&&typeof locationResolver==='function'){
      try{baseKey=txt(locationResolver(ws,origin)?.locationKey)}catch{}
    }
    for(let r=first;r<=last;r++){
      if(baseKey&&typeof locationResolver==='function'){
        let rowKey='';try{rowKey=txt(locationResolver(ws,r)?.locationKey)}catch{}
        if(rowKey&&rowKey!==baseKey)continue;
      }
      const value=cellText(masterCell(ws,r,Number(col))),period=periodHintFromText(value);
      if(period)return{period,row:r,col:Number(col),sourceText:value,locationKey:baseKey};
    }
    return null;
  }

  // TKB Phú Bình / Phú Hậu ghi giờ học trong nhãn cơ sở; Thuận An ghi
  // trong tiêu đề gộp ngay trên các lớp. Cả THỨ, BUỔI và TIẾT đều là
  // thông tin thực tế; cột Excel chỉ là tọa độ nguồn, không phải giờ dạy.
  function explicitScheduleFromText(value){
    const m=fold(value).match(/\bHOC\s+TIET\s*([1-5])\s+(SANG|CHIEU)\s+THU\s*([2-7])\b/);
    if(!m)return null;
    return{period:Number(m[1]),session:m[2]==='SANG'?'Sáng':'Chiều',day:Number(m[3]),sourceText:txt(value)};
  }

  // Phú Bình (16T11): hai khối dạy song song theo chiều NGANG.
  // Nhãn site nằm ở AB81:AC94 và AQ81:AR94, chứ không phải cột C.
  // Dòng 95 chứa mã P cuối khối dù B95 đã bắt đầu trường Hương Vinh.
  function mergedPhuBinhSiteAt(ws,row,col,parser=null){
    if(!ws?.getCell||!parser?.locationAt)return null;
    const r=Number(row),c=Number(col);
    if(!Number.isInteger(r)||!Number.isInteger(c))return null;
    for(const m of mergeRanges(ws)){
      if(c<=m.c2||c>m.c2+4||r<m.r1||r>m.r2+1)continue;
      const sourceText=cellText(ws.getCell(m.r1,m.c1)),f=fold(sourceText);
      const match=f.match(/^CO SO PHU (BINH|HAU)\s+HOC\s+TIET\s*[1-5]/);
      if(!match)continue;
      const schedule=explicitScheduleFromText(sourceText);
      if(!schedule)continue;
      if(r===m.r2+1 && !/P$/i.test(txt(cellText(ws.getCell(r,c)))))continue;
      let schoolLoc={};try{schoolLoc=parser.locationAt(ws,m.r1)||{}}catch{}
      if(fold(schoolLoc.schoolName||schoolLoc.school)!=='PHU BINH')continue;
      // 07T9–09T11: cơ sở cũ là identity bền vững để nối tiến độ GA.
      // 16T11 chỉ đổi nhãn ô gộp; KHÔNG phải địa điểm/chuỗi GA mới.
      const phuBinhOld=match[1]==='BINH';
      const siteName=phuBinhOld?'Phú Bình':'Phú Hậu';
      const siteRaw='CƠ SỞ '+siteName.toUpperCase();
      const legacySiteNumber=phuBinhOld?2:1;
      const legacySiteName=phuBinhOld?'PHÚ BÌNH CŨ':'PHÚ HẬU CŨ';
      const siteKey=fold('Cơ sở '+legacySiteNumber+'|'+legacySiteName);
      // Alias chỉ dùng ĐỌC các GA đã lưu dưới key sai của bản 13/11 trước;
      // tuyệt đối không xóa/ghi đè lịch sử hay quy đổi GA ngầm.
      const wrongNewKey=fold('PHÚ BÌNH')+'|'+fold('Cơ sở|'+siteName);
      const location={
        ...schoolLoc,school:'PHÚ BÌNH',schoolName:'PHÚ BÌNH',
        schoolKey:fold('PHÚ BÌNH'),
        siteRaw,siteType:'Cơ sở',siteName,
        siteDisplay:'Cơ sở: '+siteName,siteKey,
        locationKey:fold('PHÚ BÌNH')+'|'+siteKey,
        locationLabel:'PHÚ BÌNH\\nCơ sở: '+siteName,
        gaLegacyLocationKeys:[wrongNewKey],
        legacySiteHistoryIdentity:legacySiteNumber
      };
      return{...schedule,row:m.r1,col:c,source:'phu-binh-merged-site',
        blockEndRow:m.r2,blockFirstClassCol:m.c2+1,blockLastClassCol:m.c2+4,
        sourceText,location};
    }
    return null;
  }

  // VỸ DẠ: Các sheet 16T11, 23T11 (và tuần sau có cùng ghi chú) có nhãn
  // AX40 "TẤT CẢ HỌC TIẾT 4, CHIỀU THỨ 6", AZ39 "HỌC TIẾT 4".
  // Giáo viên chính nằm AZ:BA, trợ giảng AY/BB. Chỉ áp dụng khi đúng
  // tên trường B41, đúng vùng và cả hai ghi chú; không dựa vào tuần cố định.
  function vyDaFridayAt(ws,row,col,parser=null){
    const shift=parser?.layoutColumns?.(ws)?.shift||0;
    const r=Number(row),c=Number(col)-shift;
    if(!/^\d{1,2}T\d{1,2}$/.test(txt(ws?.name).toUpperCase())||!ws?.getCell||!parser?.locationAt||
       !Number.isInteger(r)||!Number.isInteger(c)||r<41||r>56||![51,52,53,54].includes(c))return null;
    const note=fold(cellText(ws.getCell(40,50+shift))).replace(/[,.;:]/g,' ').replace(/\s+/g,' ').trim();
    if(note!=='TAT CA HOC TIET 4 CHIEU THU 6')return null;
    const title=fold(cellText(ws.getCell(39,52+shift)));
    if(title!=='HOC TIET 4')return null;
    // B41 in the real workbook contains "VỸ\n DẠ"; parser.locationAt returns
    // only the first word "VỸ". Check the complete block label instead.
    if(fold(cellText(ws.getCell(41,2+shift)))!=='VY DA')return null;
    return{day:6,session:'Chiều',period:4,row:40,col:Number(col),
      source:'vy-da-friday-16t11',sourceText:cellText(ws.getCell(40,50+shift))};
  }
  // Trợ giảng cùng dòng nhưng khác cột: X nằm sau W (thứ 3),
  // AY đứng TRƯỚC AZ hoặc BB đứng sau BA (thứ 6).
  // Mã GV và lớp phải được đối chiếu thêm ở nơi gọi, không ghép mặc định.
  function vyDaAssistMainColAt(ws,row,col,parser=null){
    const shift=parser?.layoutColumns?.(ws)?.shift||0;
    const r=Number(row),c=Number(col)-shift;
    if(!/^\d{1,2}T\d{1,2}$/.test(txt(ws?.name).toUpperCase())||!ws?.getCell||!parser?.locationAt||
       !Number.isInteger(r)||r<42||r>56)return null;
    if(c===51||c===54){if(vyDaFridayAt(ws,r,col,parser))return (c===51?52:53)+shift;return null}
    // New workbook (2) has BA56=D.PHƯƠNGP for AZ56=D.PHƯƠNG (class 2/8).
    // BA is used as a P column only for this verified row and matching code.
    if(c===53&&r===56&&vyDaFridayAt(ws,r,col,parser)){
      const main=txt(cellText(ws.getCell(r,52+shift))).toUpperCase(),
        assist=txt(cellText(ws.getCell(r,53+shift))).toUpperCase();
      return main&&assist===main+'P'?52+shift:null;
    }
    if(c!==24||r>55)return null;
    if(fold(cellText(ws.getCell(41,2+shift)))!=='VY DA')return null;
    return txt(cellText(ws.getCell(4,23+shift)))==='4'?23+shift:null;
  }
  // A Thuận An 2 roster header may be immediately ABOVE the merged campus
  // label. Verify the two class rows, seven distinct classes and each paired
  // main/P cell instead of rejecting the header by its own location key.
  function thuanAn2SevenClassHintAt(ws,row,col,parser=null){
    const r=Number(row),c=Number(col);
    if(!ws?.getCell||!parser?.locationAt||!Number.isInteger(r)||!Number.isInteger(c))return null;
    const campus=loc=>/\bTHUAN AN\s*2\s*CU\b/.test(fold([loc?.siteRaw,loc?.siteDisplay,loc?.siteName,loc?.locationKey].join(' ')));
    for(const offset of [2,3,5,6]){
      const h=r-offset;if(h<1)continue;
      const merge=mergeFor(ws,h,c);
      if(!merge||merge.r1!==h||merge.r2!==h||merge.c2-merge.c1+1!==5)continue;
      const sourceText=cellText(ws.getCell(h,merge.c1));
      if(!/^HOC\s+TIET\s*4\s+CHIEU\s+THU\s*[56]\s*[-–—:]?\s*MOI\s+GV\s*\/\s*LOP\s*\(\s*7\s*GV\s*\)$/.test(fold(sourceText)))continue;
      const schedule=explicitScheduleFromText(sourceText);
      const classes=new Set();let target=false,valid=true,location=null;
      for(const cr of [h+1,h+4]){
        const loc=parser.locationAt(ws,cr);
        if(!campus(loc)||!fold(loc.schoolName||loc.school||loc.locationKey).includes('THUAN AN')){valid=false;break}
        if(location&&txt(location.locationKey)!==txt(loc.locationKey)){valid=false;break}
        location=loc;
        for(let cc=merge.c1;cc<=merge.c2;cc++){
          const cls=txt(cellText(ws.getCell(cr,cc))).replace(/\s/g,'');
          if(!cls)continue;
          if(!/^[1-5]\/\d{1,2}$/.test(cls)||classes.has(cls)){valid=false;break}
          const main=fold(cellText(ws.getCell(cr+1,cc))),p=fold(cellText(ws.getCell(cr+2,cc)));
          if(!main||p!==main+'P'){valid=false;break}
          classes.add(cls);
          if(cc===c&&(r===cr+1||r===cr+2))target=true;
        }
        if(!valid)break;
      }
      if(valid&&target&&classes.size===7)return{...schedule,row:h,col:c,source:'thuan-an-2-seven-class-roster',location};
    }
    return null;
  }

  function specialScheduleHintAt(ws,row,col,parser=null,entryOrLocation=null){
    if(!ws||!Number.isInteger(Number(row))||!Number.isInteger(Number(col)))return null;
    const mergedSite=mergedPhuBinhSiteAt(ws,row,col,parser);
    if(mergedSite)return mergedSite;
    const vyDa=vyDaFridayAt(ws,row,col,parser);
    if(vyDa)return vyDa;
    const thuanAn2=thuanAn2SevenClassHintAt(ws,row,col,parser);
    if(thuanAn2)return thuanAn2;
    let loc=entryOrLocation||{};
    if(!loc.siteRaw&&parser?.locationAt){try{loc=parser.locationAt(ws,Number(row))||{}}catch{}}
    const place=fold([loc.schoolName||loc.school,loc.siteRaw,loc.siteDisplay].filter(Boolean).join(' '));
    const phu=/(?:PHU BINH|PHU HAU)/.test(place),thuan=/THUAN AN/.test(place);
    if(!phu&&!thuan)return null;
    if(phu){
      const siteHint=explicitScheduleFromText(loc.siteRaw||'');
      if(siteHint)return{...siteHint,row:Number(row),col:Number(col),source:'site-label'};
    }
    const resolver=parser?.locationAt?(w,r)=>parser.locationAt(w,r):null;
    const header=periodHintAt(ws,row,col,resolver,txt(loc.locationKey));
    if(!header||Number(header.row)>Number(row))return null;
    const fromHeader=explicitScheduleFromText(header.sourceText);
    return fromHeader?{...fromHeader,row:Number(header.row),col:Number(col),source:'roster-header'}:null;
  }
  function applySpecialScheduleHint(entry,hint){
    if(!entry||!hint||txt(entry.classType).toLowerCase()!=='single')return entry;
    const slot=Number(entry.slotPeriod??entry.period)||null;
    return{...entry,
      slotDay:Number(entry.slotDay??entry.day),slotSession:txt(entry.slotSession||entry.session),slotPeriod:slot,
      day:Number(hint.day),session:txt(hint.session),teachingPeriod:Number(hint.period),
      rosterTeachingPeriod:Number(hint.period),rosterTeachingPeriodSource:txt(hint.sourceText),
      specialTeachingSchedule:true,specialTeachingScheduleSource:txt(hint.source),
      specialTeachingScheduleRow:Number(hint.row)||null
    };
  }
  function applyHint(entry,hint){
    if(!entry||typeof entry!=='object'||!hint||!Number.isFinite(Number(hint.period)))return entry;
    if(txt(entry.classType).toLowerCase()!=='single')return entry;
    const slot=Number(entry.slotPeriod??entry.period)||null,period=Number(hint.period);
    return{...entry,slotPeriod:slot,teachingPeriod:period,rosterTeachingPeriod:period,rosterTeachingPeriodSource:txt(hint.sourceText),rosterTeachingPeriodRow:Number(hint.row)||null};
  }
  function applyGroupContinuation(entry,anchor){
    if(!entry||typeof entry!=='object'||!anchor?.meta)return entry;
    const currentType=txt(entry.classType).toLowerCase();
    if(currentType&&currentType!=='unknown')return entry;
    const meta=anchor.meta,slot=Number(entry.slotPeriod??entry.period)||null;
    return{
      ...entry,
      className:txt(meta.classDisplay||meta.classRaw),
      classRaw:txt(meta.classRaw||anchor.sourceText),
      classType:txt(meta.classType)||'combined',
      classCount:Number(meta.classCount)||1,
      groupNote:txt(meta.groupNote)||`TIẾT ${anchor.period}`,
      slotPeriod:slot,
      teachingPeriod:Number(anchor.period),
      groupContinuation:true,
      groupContinuationSource:txt(anchor.sourceText),
      groupContinuationRow:Number(anchor.row)||null,
      groupContinuationMerge:txt(anchor.merge?.ref)
    };
  }
  function normalizeEntry(ws,entry,parser=null){
    const located=repairBoundaryLocation(ws,entry,parser);
    const locKey=txt(located?.locationKey),anchor=explicitGroupAnchorAt(ws,located?.row,located?.col,parser,locKey);
    const repaired=applyGroupContinuation(located,anchor);
    const resolver=parser?.locationAt?(w,r)=>parser.locationAt(w,r):null;
    const normalized=applyHint(repaired,periodHintAt(ws,repaired?.row,repaired?.col,resolver,repaired?.locationKey));
    const hint=specialScheduleHintAt(ws,normalized?.row,normalized?.col,parser,normalized);
    const timed=applySpecialScheduleHint(normalized,hint);
    // Các cụm đã xác minh dùng period là tiết thực, slotPeriod giữ tọa độ nguồn;
    // slotPeriod vẫn bảo toàn tiết/cột nguồn Excel để truy vết.
    const result=['phu-binh-merged-site','thuan-an-2-seven-class-roster'].includes(hint?.source)
      ?{...timed,...hint.location,period:Number(hint.period)}
      :hint?.source==='vy-da-friday-16t11'
        ?{...timed,period:Number(hint.period)}
        :timed;
    // The compact layout uses roster columns for names, not the actual times.
    // Align period with teachingPeriod for detail, conflict and reporting paths;
    // the physical slotPeriod and address remain unchanged.
    return parser?.layoutColumns?.(ws)?.compact&&[1,2,3,4,5].includes(Number(result?.teachingPeriod))
      ?{...result,period:Number(result.teachingPeriod)}:result;
  }

  // Xác nhận thực dạy 18/11/2026, Phú Bình cơ sở Phú Bình: ĐỨC 3/7; NHUNG 2/7.
  // Chỉ hoán đổi khi CẢ HAI mã/lớp gốc cùng xuất hiện trong đúng buổi này.
  // Không sửa file nguồn, các phiên bản TKB khác, cơ sở Phú Hậu hay tuần sau.
  function confirmedNov18PhuBinh(entries,ws){
    if(txt(ws?.name).toUpperCase()!=='16T11'||!Array.isArray(entries))return entries;
    const matching=e=>Number(e?.day)===4&&txt(e?.session)==='Chiều'&&
      fold(e?.schoolName||e?.school)==='PHU BINH'&&
      (fold(e?.siteName)==='PHU BINH'||fold(e?.siteDisplay)==='CO SO: PHU BINH')&&
      txt(e?.classType).toLowerCase()==='single';
    const duc=entries.filter(e=>matching(e)&&txt(e.code).toUpperCase()==='ĐỨC'&&txt(e.classRaw||e.className)==='2/7');
    const nhung=entries.filter(e=>matching(e)&&txt(e.code).toUpperCase()==='NHUNG'&&txt(e.classRaw||e.className)==='3/7');
    if(duc.length!==1||nhung.length!==1||Number(duc[0].period)!==Number(nhung[0].period)||
       txt(duc[0].locationKey)!==txt(nhung[0].locationKey))return entries;
    const corrections=new Map([[duc[0],'3/7'],[nhung[0],'2/7']]);
    return entries.map(e=>{
      const cls=corrections.get(e);if(!cls)return e;
      return{...e,className:cls,classRaw:cls,classType:'single',classCount:1,
        confirmedClassCorrection:'2026-11-18-phu-binh-duc-nhung',
        confirmedOriginalClass:txt(e.classRaw||e.className),confirmedActualClass:cls};
    });
  }
  // Trợ giảng P mượn đúng lớp của giáo viên chính đã xác nhận, cùng cột và hàng liền trước.
  function confirmedNov18Assist(ws,row,col,code,parser){
    if(txt(ws?.name).toUpperCase()!=='16T11'||!parser?.scanAssignments)return null;
    const key=txt(code).toUpperCase();if(!['ĐỨC','NHUNG'].includes(key))return null;
    let arr=[];try{arr=parser.scanAssignments(ws,key)||[]}catch{return null}
    const found=arr.filter(e=>e.confirmedClassCorrection==='2026-11-18-phu-binh-duc-nhung'&&
      Number(e.row)===Number(row)-1&&Number(e.col)===Number(col));
    if(found.length!==1)return null;
    const e=found[0];
    return{className:e.className,classRaw:e.classRaw,classType:'single',classCount:1,
      groupNote:txt(e.groupNote),confirmedClassCorrection:e.confirmedClassCorrection};
  }
  function scanPlusGroupedAssignments(ws,onlyCode='',parser=null){
    if(!ws||!parser?.timetableColumns||!parser?.colInfoFor||!parser?.resolveTeacherCode)return[];
    const want=txt(onlyCode).toUpperCase(),out=[],start=Math.max(1,Number(parser.buildHeader?.(ws)?.headerRow||4)+1);
    const summary=parser.teacherSummary?.(ws),nameFor=code=>txt(summary?.byCode?.get?.(code)?.name||code);
    for(const col of parser.timetableColumns(ws)||[]){
      const info=parser.colInfoFor(ws,col);if(!info)continue;
      for(let row=start;row<=Number(ws.rowCount||0);row++){
        const raw=txt(cellText(ws.getCell(row,col))).toUpperCase(),m=raw.match(/^(.+?)\+$/);if(!m)continue;
        let resolved=null;try{resolved=parser.resolveTeacherCode(ws,m[1])}catch{}
        const code=txt(resolved?.code).toUpperCase();if(!code||(want&&code!==want))continue;
        let loc={};try{loc=parser.locationAt?.(ws,row)||{}}catch{}
        const anchor=explicitGroupAnchorAt(ws,row,col,parser,txt(loc?.locationKey));if(!anchor)continue;
        const meta=anchor.meta,slot=Number(info.period)||null;
        out.push({
          day:Number(info.day),session:txt(info.session),period:slot,slotPeriod:slot,teachingPeriod:Number(anchor.period),
          school:txt(loc.schoolName||loc.school),schoolName:txt(loc.schoolName||loc.school),schoolNote:txt(loc.schoolNote),
          siteRaw:txt(loc.siteRaw),siteType:txt(loc.siteType),siteName:txt(loc.siteName),siteDisplay:txt(loc.siteDisplay),
          locationLabel:txt(loc.locationLabel),locationKey:txt(loc.locationKey),locationNotes:Array.isArray(loc.notes)?loc.notes:[],
          className:txt(meta.classDisplay||meta.classRaw),classRaw:txt(meta.classRaw||anchor.sourceText),classType:txt(meta.classType)||'combined',
          classCount:Number(meta.classCount)||1,groupNote:txt(meta.groupNote)||`TIẾT ${anchor.period}`,
          code,sourceCode:raw,resolution:'grouped-plus',teacherName:nameFor(code),address:ws.getCell(row,col).address,row,col,
          isPlus:true,reportOnlyPlus:true,payUnits:0,payEligible:false,makeUp:false,
          groupContinuation:true,groupContinuationSource:txt(anchor.sourceText),groupContinuationRow:Number(anchor.row)||null,groupContinuationMerge:txt(anchor.merge?.ref),
          atomicKey:ws.getCell(row,col).address
        });
      }
    }
    return out.sort((a,b)=>a.day-b.day||((a.session==='Sáng'?0:1)-(b.session==='Sáng'?0:1))||a.teachingPeriod-b.teachingPeriod||a.row-b.row||a.col-b.col);
  }

  if(typeof module==='object'&&module.exports){
    return{VERSION,periodHintFromText,explicitGroupPeriod,periodHintAt,explicitScheduleFromText,thuanAn2SevenClassHintAt,mergedPhuBinhSiteAt,vyDaFridayAt,vyDaAssistMainColAt,specialScheduleHintAt,applySpecialScheduleHint,directSiteAt,isThuyPhu1ThreeClassHandoff,repairBoundaryLocation,assignmentToken,groupRosterCells,explicitGroupAnchorAt,applyHint,applyGroupContinuation,normalizeEntry,confirmedNov18PhuBinh,confirmedNov18Assist,scanPlusGroupedAssignments};
  }

  function installOnce(){
    const parser=root.LBGTkbParserV2;
    if(!parser?.scanAssignments||!parser.__lbgAtomicTeachingV1||!parser.__lbgClassTypoFixV1)return false;
    if(parser.__lbgRosterGroupPeriodSafeV1===VERSION)return true;
    const original=parser.scanAssignments.bind(parser);
    const wrapped=function(ws,onlyCode=''){
      const special=txt(ws?.name).toUpperCase()==='16T11';
      const list=(original(ws,special?'':onlyCode)||[]).map(e=>normalizeEntry(ws,e,parser));
      const corrected=confirmedNov18PhuBinh(list,ws);
      const want=txt(onlyCode).toUpperCase();
      return special&&want?corrected.filter(e=>txt(e.code).toUpperCase()===want):corrected;
    };
    wrapped.__lbgRosterGroupPeriodSafeV1=VERSION;
    wrapped.__lbgOriginalScanAssignments=original;
    parser.scanAssignments=wrapped;
    parser.confirmedNov18Assist=(ws,row,col,code)=>confirmedNov18Assist(ws,row,col,code,parser);
    parser.rosterTeachingPeriodHintAt=(ws,row,col)=>{
      const loc=parser.locationAt?.(ws,row)||{};
      const special=specialScheduleHintAt(ws,row,col,parser,loc);
      if(special)return special;
      const resolver=parser.locationAt?(w,r)=>parser.locationAt(w,r):null;
      return periodHintAt(ws,row,col,resolver);
    };
    parser.specialScheduleHintAt=(ws,row,col)=>specialScheduleHintAt(ws,row,col,parser);
    parser.vyDaAssistMainColAt=(ws,row,col)=>vyDaAssistMainColAt(ws,row,col,parser);
    parser.rosterTeachingPeriodAt=(ws,row,col)=>parser.rosterTeachingPeriodHintAt(ws,row,col)?.period||null;
    parser.explicitGroupAnchorAt=(ws,row,col)=>explicitGroupAnchorAt(ws,row,col,parser,txt(parser.locationAt?.(ws,row)?.locationKey));
    parser.scanPlusGroupedAssignments=(ws,onlyCode='')=>{
      if(!ws)return[];
      if(!plusCache.has(ws))plusCache.set(ws,scanPlusGroupedAssignments(ws,'',parser));
      const want=txt(onlyCode).toUpperCase();return plusCache.get(ws).filter(e=>!want||txt(e.code).toUpperCase()===want).map(e=>({...e,locationNotes:(e.locationNotes||[]).slice()}));
    };
    parser.__lbgRosterGroupPeriodSafeV1=VERSION;
    try{root.document.dispatchEvent(new CustomEvent('lbg-tkb-roster-group-period-ready',{detail:{version:VERSION}}))}catch{}
    return true;
  }
  function install(){
    let tries=0;
    const tick=()=>{tries++;if(installOnce())return;if(tries<600)setTimeout(tick,50)};
    tick();
    root.document.addEventListener('lbg-atomic-teaching-v1-ready',installOnce);
    root.document.addEventListener('lbg-runtime-ready',installOnce);
    return true;
  }
  function clearReadCache(ws){mergeCache.delete(ws);mergeColumnCache.delete(ws);plusCache.delete(ws)}
  return{VERSION,periodHintFromText,explicitGroupPeriod,periodHintAt,directSiteAt,isThuyPhu1ThreeClassHandoff,repairBoundaryLocation,assignmentToken,groupRosterCells,explicitGroupAnchorAt,applyHint,applyGroupContinuation,normalizeEntry,confirmedNov18PhuBinh,confirmedNov18Assist,scanPlusGroupedAssignments,install,clearReadCache};
});
