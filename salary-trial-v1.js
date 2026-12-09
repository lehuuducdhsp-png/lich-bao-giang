'use strict';
(function(){
function calculate(v){
  const integer=(k)=>{const a=v[k];if(a===undefined||a===null||a==="")return 0;const n=Number(a);if(!Number.isSafeInteger(n)||n<0)throw Error("Số liệu không hợp lệ: "+k);return n};
  const full=v.type==="full";if(!full&&v.type!=="part")throw Error("Chọn loại giáo viên");
  const rawRate=full?integer("rate"):48,rate=full?(rawRate>0&&rawRate<1000?rawRate*1000:rawRate):48000,quota=full?integer("quota"):0;
  const hsl=full?Number(v.hsl):0;if(full&&(!Number.isFinite(hsl)||hsl<=0||!quota||!rate))throw Error("Cần nhập HSL, định mức và đơn giá");
  const main=integer("main"),assist=integer("assist"),extra=integer("extra"),topic=integer("topic"),lead=integer("lead")*5;
  const periods=main+topic+lead,missing=full?Math.max(0,quota-periods):0,over=full?Math.max(0,periods-quota):periods;
  const base=full?Math.round(hsl*1000000):0,mainPay=over*rate,assistPay=assist*20000,extraPay=extra*20000;
  const supplies=integer("supplies"),gas=integer("gas1")*10000+integer("gas2")*25000+integer("gas3")*35000,meal=integer("meal")*25000,bonus=integer("bonus");
  const bh=full?integer("bh"):0,cd=full?integer("cd"):0,deduct=integer("deduct"),paid=integer("paid");
  const gross=base+mainPay+assistPay+extraPay+supplies+gas+meal+bonus,net=gross-bh-cd-deduct,diff=net-paid;
  const support=assistPay+extraPay,possible=missing?Math.min(missing,Math.floor(support/rate)):0,used=possible*rate;
  return {full,rate,quota,main,topic,lead,periods,missing,over,base,mainPay,assistPay,extraPay,supplies,gas,meal,bonus,bh,cd,deduct,gross,net,paid,diff,possible,used,stillMissing:missing-possible,supportRemaining:support-used,provisional:missing>0,receive:Math.max(0,diff),refund:Math.max(0,-diff)};
}
function compileDraft(raw){
  const v={...raw.values}, lines=raw.lines||{};
  const sum=(kind)=>{const rows=lines[kind]||[];if(!Array.isArray(rows)||rows.length>200)throw Error("Danh sách phát sinh không hợp lệ");return rows.reduce((s,row)=>{const n=Number(row.value);if(!Number.isSafeInteger(n)||n<=0)throw Error("Khoản "+kind+" phải là số nguyên dương");return s+n},0)};
  const plus=(k,x)=>{const n=Number(v[k]||0);if(!Number.isSafeInteger(n)||n<0)throw Error("Số liệu không hợp lệ: "+k);v[k]=n+x};
  const levels=[2,3,4,5];let quick=0;
  for(const level of levels){const count=Number(v["topic"+level]||0);if(!Number.isSafeInteger(count)||count<0)throw Error("Số chuyên đề phải là số nguyên không âm");quick+=count*level}
  if(quick&&(Number(v.topic||0)||Number(v.lead||0)||(lines.topic||[]).length))throw Error("Chỉ dùng một cách nhập chuyên đề: số lượng theo mức hoặc danh sách chi tiết/dữ liệu cũ.");
  plus("topic",sum("topic")+quick);plus("supplies",sum("supplies"));
  const known=String(v.paid??"").trim()!==""||(lines.paid||[]).length>0;
  plus("paid",sum("paid"));
  return {v,known};
}
function parsePayrollWorkbook(book,expectedPeriod){
  const norm=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[đĐ]/g,"d").toLowerCase().replace(/\s+/g," ").trim();
  const str=v=>String(v??"").replace(/\s+/g," ").trim();
  const value=(ws,r,c)=>{let v=ws.getCell(r,c).value;if(v&&typeof v==="object"&&!(v instanceof Date)){if("formula" in v||"sharedFormula" in v){if(v.result===undefined||v.result===null)throw Error(ws.name+"!"+ws.getCell(r,c).address+": công thức chưa có kết quả lưu. Mở Excel, tính lại và lưu.");v=v.result}else if(Array.isArray(v.richText))v=v.richText.map(x=>x.text).join("");else if("text" in v)v=v.text;else throw Error("Ô không đọc được: "+ws.name+"!"+ws.getCell(r,c).address)}return v};
  const cell=(w,r,c)=>str(value(w,r,c)), folded=(w,r,c)=>norm(value(w,r,c));
  const num=(w,r,c,blankZero=false)=>{const v=value(w,r,c);if(v===null||v===undefined||v==="")return blankZero?0:null;const x=typeof v==="number"?v:/^\d+$/.test(str(v))?Number(str(v)):NaN;if(!Number.isSafeInteger(x)||x<0)throw Error("Số liệu không hợp lệ tại "+w.name+"!"+w.getCell(r,c).address);return x};
  const sheet=name=>{const a=book.worksheets.filter(w=>norm(w.name)===norm(name));if(a.length!==1)throw Error("Cần đúng một sheet "+name);if(a[0].rowCount>1000||a[0].columnCount>100)throw Error("Sheet quá lớn: "+name);return a[0]};
  const t=sheet("Tiết dạy"),s=sheet("Đồ dùng"),g=sheet("Xăng xe"),p=sheet("Chi phí");
  const title=norm(cell(t,2,1)),match=title.match(/thang\s+(\d{1,2})\s+nh\s+(\d{4})\s*[-–]\s*(\d{4})/);
  if(!match||Number(match[1])<1||Number(match[1])>12||Number(match[3])!==Number(match[2])+1)throw Error("Không xác định được tháng/năm học từ tiêu đề Tiết dạy.");
  const month=Number(match[1]),year=month>=8?Number(match[2]):Number(match[3]),period=String(month).padStart(2,"0")+"/"+year;
  if(expectedPeriod&&period!==expectedPeriod)throw Error("File tổng kê "+period+" không khớp tháng đang chọn "+expectedPeriod+".");
  const find=(w,r,pred,label,optional=false)=>{const matches=[];for(let c=1;c<=w.columnCount;c++){const x=w.getCell(r,c);if(x.isMerged&&x.master?.address!==x.address)continue;if(pred(folded(w,r,c)))matches.push(c)}if(optional&&!matches.length)return null;if(matches.length!==1)throw Error("Không xác định duy nhất cột "+label+" tại sheet "+w.name);return matches[0]};
  const th=find(t,3,x=>x==="kns tieu hoc","KNS Tiểu học"),tc=find(t,3,x=>x==="kns thcs","KNS THCS");
  for(const c of [th,tc])if(folded(t,4,c)!=="giang chinh"||folded(t,4,c+1)!=="tro giang")throw Error("Cặp cột chính/trợ không đúng.");
  const lead=find(t,3,x=>x==="truong nhom","Trưởng nhóm"),topic=find(t,3,x=>x==="cd -ho tro"||x.replace(/\s/g,"")==="cd-hotro","CĐ hỗ trợ"),hh=find(t,3,x=>x==="hh-cd 2t","HH-CĐ 2T"),meal=find(t,3,x=>x==="ht com trua","HT cơm trưa"),notes=find(t,3,x=>x==="ghi chu","Ghi chú");
  const totalSupply=find(s,1,x=>x==="tong","Tổng đồ dùng"),gasCols=[find(g,1,x=>/10\s*[-–]\s*18\s*km/.test(x),"Xăng 10–18",true),find(g,1,x=>/18\s*[-–]\s*25\s*km/.test(x),"Xăng 18–25",true),find(g,1,x=>/25\s*[-–]\s*40\s*km/.test(x),"Xăng 25–40",true),find(g,1,x=>x.includes("ho tro tiet le"),"Tiết lẻ",true)];
  const gas40=find(g,1,x=>/40\s*km\s*tro len/.test(x),"Xăng từ 40 km",true),specialTopic=find(t,3,x=>x.includes("ht-cd")&&x.includes("3t"),"HT-CĐ 3T",true);
  const named=(w,start)=>{const rows=new Map();for(let r=start;r<=w.rowCount;r++){const id=value(w,r,1),name=cell(w,r,2);if(!/^\d+$/.test(str(id))||!name)continue;const k=norm(name);if(rows.has(k))throw Error("Tên trùng trong "+w.name+": "+name);rows.set(k,{r,name})}return rows};
  const ts=named(t,5),ss=named(s,2),gs=named(g,2);if(!ts.size)throw Error("Không có giáo viên trong bảng tổng kê.");
  const weeks=[];for(let c=3;c<th;c++)if(folded(t,4,c)==="giang chinh"&&folded(t,4,c+1)==="tro giang")weeks.push(c);
  const rows=[];
  for(const [key,{r,name}] of ts){
    const warnings=[], fields={};
    const read=(w,row,c,zero=false)=>{try{return num(w,row,c,zero)}catch(e){warnings.push(e.message);return null}};
    const pm=read(t,r,th),pa=read(t,r,th+1),cm=read(t,r,tc,true),ca=read(t,r,tc+1,true);
    if(pm!==null&&cm!==null)fields.main=pm+cm;else warnings.push("Thiếu tổng tiết chính: không tự thay bằng 0.");
    if(pa!==null&&ca!==null)fields.assist=pa+ca;else warnings.push("Thiếu tổng tiết trợ: không tự thay bằng 0.");
    if(weeks.length){for(const [i,total,label] of [[0,pm,"chính"],[1,pa,"trợ"]]){const nums=weeks.map(c=>read(t,r,c+i,true));if(total!==null&&nums.every(x=>x!==null)&&nums.reduce((a,b)=>a+b,0)!==total)warnings.push("Tổng Tiểu học "+label+" khác cộng từng tuần; ưu tiên cột tổng sau khi kiểm tra.")}}
    const put=(k,v)=>{if(v!==null)fields[k]=v};
    put("meal",read(t,r,meal,true));
    const sr=ss.get(key)?.r,gr=gs.get(key)?.r;
    if(sr){const amount=read(s,sr,totalSupply);put("supplies",amount);if(amount===null)warnings.push("Tổng đồ dùng trống hoặc không hợp lệ; giữ số đã nhập.")}else warnings.push("Không thấy đúng tên ở sheet Đồ dùng.");
    if(gr){for(const [i,k] of ["gas1","gas2","gas3","extra"].entries()){if(!gasCols[i])continue;const x=read(g,gr,gasCols[i],k!=="extra");put(k,x);if(k==="extra"&&x===null)warnings.push("Tiết lẻ trống hoặc không hợp lệ; giữ số đã nhập.")}}else warnings.push("Không thấy đúng tên ở sheet Xăng xe.");
    const flags={lead:read(t,r,lead,true),topicSupport:read(t,r,topic,true),topic2:read(t,r,hh,true),topic3Special:specialTopic?read(t,r,specialTopic,true):0,gas40:gr&&gas40?read(g,gr,gas40,true):0,note:cell(t,r,notes)};
    if(flags.gas40)warnings.push("Xăng từ 40 km: "+flags.gas40+" lượt. Chưa có đơn giá được chốt; nhập khoản bổ sung sau khi kiểm tra.");
    if(flags.topic3Special)warnings.push("HT-CĐ N.Trãi + V.Dạ 3T: "+flags.topic3Special+". Kiểm tra vai trò và số chuyên đề trước khi nhập.");
    if(flags.note)warnings.push("Ghi chú tổng kê: "+flags.note);
    if(flags.lead||flags.topicSupport||flags.topic2)warnings.push("Có trưởng nhóm/chuyên đề: kiểm tra số tiết và nhập riêng, không tự suy diễn số tiết.");
    rows.push({key,name,row:r,fields,flags,warnings});
  }
  const costs=[];
  if(folded(p,2,6)!=="so tien"||folded(p,2,7)!=="nguoi nhan")throw Error("Cấu trúc sheet Chi phí không khớp mẫu.");
  const costTitle=norm(cell(p,1,1));if(!new RegExp("thang\\s+0?"+month+"\\b").test(costTitle)||!costTitle.includes(String(Number(match[2])))||!costTitle.includes(String(Number(match[3]))))throw Error("Tiêu đề sheet Chi phí không khớp tháng/năm học.");
  for(let r=3;r<=p.rowCount;r++){
    const receiver=cell(p,r,7);if(!receiver)continue;
    let amount=null,error="";try{amount=num(p,r,6)}catch(e){error=e.message}
    const d=value(p,r,3),date=d instanceof Date?d.toLocaleDateString("vi-VN",{timeZone:"UTC"}):str(d);
    costs.push({row:r,receiver,amount,date,place:cell(p,r,2),topic:cell(p,r,4),note:[cell(p,r,5),cell(p,r,8),cell(p,r,9),error].filter(Boolean).join(" · ")});
  }
  return {period,rows,costs};
}
function prepareSalarySource(q, syncAssist) {
  const read=e=>{const s=e?.textContent?.trim()||"";return /^\d+$/.test(s)?Number(s):NaN};
  const readTotals=()=>{
    const main=read(q("month2Main")),assist=read(q("month2Assist"));
    const boxes=q("month2Summary")?.querySelectorAll?.(".sum b");
    const weeks=boxes?.length>=4?String(boxes[3].textContent||"").trim().match(/^(\d+)\s*\/\s*(\d+)$/):null;
    const usable=Number.isSafeInteger(main)&&Number.isSafeInteger(assist)&&(!weeks||Number(weeks[1])>0);
    return {main,assist,usable};
  };
  const context=()=>[q("month2Teacher")?.value,q("month2Select")?.value,q("year")?.value].join("|");
  const before=context();let totals=readTotals(),attempted=false,error="";
  if(!totals.usable){
    const build=q("month2Build");
    if(build&&!build.disabled&&typeof build.click==="function"){attempted=true;try{build.click()}catch(e){error=String(e?.message||e)}}
  }
  if(before!==context())return {usable:false,main:NaN,assist:NaN,attempted,error:"Tháng hoặc giáo viên đã thay đổi; hãy chọn lại."};
  totals=readTotals();
  if(totals.usable&&typeof syncAssist==="function"){
    try{
      // Existing monthly assist patch requires rendered weekly cells; do not overwrite an independently supplied total when none exist.
      const preview=q("month2Preview");
      if(preview?.querySelector?.(".mt-assist"))syncAssist();
      totals=readTotals();
    }catch(e){return {usable:false,main:NaN,assist:NaN,attempted,error:"Không thể đồng bộ tiết trợ: "+String(e?.message||e)}}
  }
  if(before!==context())return {usable:false,main:NaN,assist:NaN,attempted,error:"Ngữ cảnh bảng kê đã thay đổi."};
  return {...totals,attempted,error};
}
function matchSharedTeacher(entry,name){
  const norm=x=>String(x??"").normalize("NFC").trim().toLowerCase().replace(/\s+/g," ");
  const key=norm(name);if(!key||!Array.isArray(entry?.data?.rows))return null;
  const matches=entry.data.rows.filter(row=>norm(row.name)===key);
  return matches.length===1?matches[0]:null;
}
function sharedTeacherFields(row){
  return Object.fromEntries(["main","assist","extra","supplies","gas1","gas2","gas3","meal"].filter(k=>Number.isSafeInteger(row?.fields?.[k])&&row.fields[k]>=0).map(k=>[k,row.fields[k]]));
}
if(typeof module!=='undefined'&&module.exports){module.exports={calculate,compileDraft,parsePayrollWorkbook,prepareSalarySource,matchSharedTeacher,sharedTeacherFields};return;}
function install(calc,compile){
  const q=id=>document.getElementById(id),owner=()=>window.LBGAccess?.context?.is_owner===true,fmt=n=>n.toLocaleString("vi-VN")+" đ";
  const drafts=new Map(),imports=new Map(),kinds={topic:["Chuyên đề","Số tiết"],supplies:["Đồ dùng","Số tiền (đ)"],paid:["Chuyển khoản","Số tiền (đ)"]};
  const clone=x=>JSON.parse(JSON.stringify(x));
  let epoch=0,refreshSeq=0,uploadBusy=false,openBusy=false;
  let authClient=window.LBGAuth?.client||null;
  const cloud=()=>authClient||window.LBGAuth?.client;
  const periodNow=()=>{const month=Number(q("month2Select")?.value),year=Number(q("year")?.value);return Number.isInteger(month)&&month>=1&&month<=12&&Number.isInteger(year)&&year>=2000&&year<=2100?String(month).padStart(2,"0")+"/"+(month>=8?year:year+1):""};
  const validEntry=(row,period)=>{if(!row||row.payload?.period!==period||!Array.isArray(row.payload.rows)||row.payload.rows.length>1000||!Array.isArray(row.payload.costs))throw Error("Dữ liệu tổng kê lưu trên máy chủ không hợp lệ.");return {file:row.file_name,data:row.payload,revision:row.updated_at}};
  async function loadShared(period){
    const token=epoch;if(!owner()||!period)throw Error("Chưa chọn tháng hoặc chưa có quyền.");
    const client=cloud();if(!client?.from)throw Error("Kết nối lưu tổng kê chưa sẵn sàng.");
    const {data,error}=await client.from("payroll_month_sources").select("file_name,payload,updated_at").eq("period",period).maybeSingle();
    if(token!==epoch||!owner())throw Error("Phiên đăng nhập đã thay đổi.");
    if(error)throw Error(error.message||"Không đọc được tổng kê.");
    if(data){const entry=validEntry(data,period);imports.set(period,entry);return entry}
    imports.delete(period);return null;
  }
  async function saveShared(period,file,data){
    const token=epoch,client=cloud();if(!owner()||!client?.auth?.getUser)throw Error("Kết nối lưu tổng kê chưa sẵn sàng.");
    const {data:auth,error:authError}=await client.auth.getUser();
    if(authError||!auth?.user?.id||token!==epoch||!owner())throw Error("Phiên đăng nhập không hợp lệ.");
    const {data:row,error}=await client.from("payroll_month_sources").upsert({user_id:auth.user.id,period,file_name:file,payload:data,updated_at:new Date().toISOString()},{onConflict:"user_id,period"}).select("file_name,payload,updated_at").single();
    if(token!==epoch||!owner())throw Error("Phiên đăng nhập đã thay đổi.");
    if(error)throw Error(error.message||"Không lưu được tổng kê.");
    const entry=validEntry(row,period);imports.set(period,entry);return entry;
  }
  function describeShared(period,entry){return entry?"Tháng "+period+" · "+entry.data.rows.length+" giáo viên · "+entry.file:"Tháng "+period+" · Chưa có Excel, dùng TKB dự kiến"}
  async function refreshShared(){
    const status=q("lbgPayrollSharedStatus"),period=periodNow(),seq=++refreshSeq,token=epoch;if(!status||!owner()||uploadBusy)return;
    if(!period){status.textContent="Chọn tháng cần tính lương.";return}
    status.textContent="Đang đọc tổng kê tháng "+period+"…";
    try{const entry=await loadShared(period);if(seq===refreshSeq&&token===epoch&&owner()&&period===periodNow())status.textContent=describeShared(period,entry)}
    catch(e){if(seq===refreshSeq&&token===epoch&&owner())status.textContent="Không đọc được tổng kê: "+e.message+" · có thể thử lại."}
  }
  async function uploadShared(input){
    if(!owner()||uploadBusy)return;
    const files=Array.from(input.files||[]),status=q("lbgPayrollSharedStatus"),button=q("lbgPayrollSharedUpload"),token=epoch;
    if(!files.length)return;
    if(files.length>24){input.value="";return alert("Tối đa 24 file mỗi lần tải.")}
    uploadBusy=true;++refreshSeq;if(button)button.disabled=true;
    const results=[],parsed=[],counts=new Map();
    try{
      if(typeof ExcelJS==="undefined")throw Error("Thư viện Excel chưa sẵn sàng.");
      for(const file of files){
        if(token!==epoch||!owner())return;
        if(status)status.textContent="Đang kiểm tra "+file.name+"…";
        try{
          if(!/\.xlsx$/i.test(file.name)||file.size>10*1024*1024)throw Error("Chỉ nhận .xlsx tối đa 10 MB.");
          const book=new ExcelJS.Workbook();await book.xlsx.load(await file.arrayBuffer());
          if(token!==epoch||!owner())return;
          const data=parsePayrollWorkbook(book);
          parsed.push({file,data});counts.set(data.period,(counts.get(data.period)||0)+1);
        }catch(e){results.push(file.name+": lỗi – "+e.message)}
      }
      for(const {file,data} of parsed){
        if(token!==epoch||!owner())return;
        const period=data.period;
        if(counts.get(period)>1){results.push(file.name+": bỏ qua – có nhiều file cùng tháng "+period+" trong lần tải; chọn lại một bản.");continue}
        try{
          const existing=await loadShared(period);
          if(token!==epoch||!owner())return;
          const prompt=(existing?"Thay tổng kê đang lưu tháng ":"Lưu tổng kê tháng ")+period+" ("+data.rows.length+" giáo viên)? Bản nháp riêng không bị ghi đè.";
          if(!window.confirm(prompt)){results.push(period+": giữ nguyên, không cập nhật");continue}
          const entry=await saveShared(period,file.name.slice(0,250),data);
          results.push(period+": đã lưu "+entry.data.rows.length+" giáo viên");
        }catch(e){results.push(period+": lỗi – "+e.message)}
      }
      if(token===epoch&&owner()&&status)status.textContent=results.join(" | ")+" · "+describeShared(periodNow(),imports.get(periodNow()));
    }catch(e){if(token===epoch&&owner()&&status)status.textContent="Không lưu tổng kê: "+e.message}
    finally{if(token===epoch){uploadBusy=false;input.value="";if(button)button.disabled=false}}
  }
  async function openShared(){
    if(!owner()||openBusy||uploadBusy)return;
    const period=periodNow(),teacher=q("month2Teacher")?.value,button=q("lbgSalaryTrialOpen"),token=epoch;
    if(!period||!teacher||q("month2Teacher")?.disabled)return alert("Chọn tháng và giáo viên trước.");
    openBusy=true;if(button)button.disabled=true;
    let loadError="";
    try{await loadShared(period)}catch(e){loadError=e.message}
    finally{if(token===epoch){openBusy=false;if(button)button.disabled=false}}
    if(token!==epoch||!owner()||period!==periodNow()||teacher!==q("month2Teacher")?.value)return;
    if(loadError){const status=q("lbgPayrollSharedStatus");if(status)status.textContent="Không đồng bộ tổng kê: "+loadError;if(!window.confirm("Không kiểm tra được Excel đã lưu. Mở bản dự kiến từ TKB hoặc nguồn đã đọc trong phiên?"))return}
    open(loadError);
  }
  const valueKeys=["type","hsl","quota","rate","bh","cd","main","assist","extra","topic","lead","topic2","topic3","topic4","topic5","supplies","gas1","gas2","gas3","meal","bonus","deduct","paid"];
  function clean(raw,key){
    if(!raw||raw.schema!==2||raw.key!==key||!raw.values||!raw.lines)throw Error("Bản nháp không đúng giáo viên/tháng hoặc định dạng.");
    const v={};for(const k of valueKeys){const x=raw.values[k];if(x===null||x===undefined){v[k]="";continue}if(!["string","number"].includes(typeof x)||String(x).length>30)throw Error("Dữ liệu không hợp lệ: "+k);v[k]=String(x)}
    const lines={};for(const kind of Object.keys(kinds)){const a=raw.lines[kind]||[];if(!Array.isArray(a)||a.length>200)throw Error("Danh sách phát sinh không hợp lệ.");lines[kind]=a.map(r=>({date:String(r.date||"").slice(0,10),place:String(r.place||"").slice(0,150),note:String(r.note||"").slice(0,500),value:String(r.value??"").slice(0,20)}))}
    const out={schema:2,key,values:v,lines,override:raw.override===true,reason:String(raw.reason||"").slice(0,500),note:String(raw.note||"").slice(0,1000),checked:false,source:raw.source||null,excel:raw.excel&&typeof raw.excel==="object"?{file:String(raw.excel.file||"").slice(0,250),name:String(raw.excel.name||"").slice(0,150),period:String(raw.excel.period||""),revision:String(raw.excel.revision||""),row:Number(raw.excel.row)||0,fields:Object.fromEntries(["main","assist","extra","supplies","gas1","gas2","gas3","meal"].filter(k=>Number.isSafeInteger(raw.excel.fields?.[k])&&raw.excel.fields[k]>=0).map(k=>[k,raw.excel.fields[k]]))}:null};
    calc(compile(out).v);return out;
  }
  function download(data,name,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  function open(loadError=""){
    if(!owner())return;
    const teacher=q("month2Teacher"),code=teacher?.value,month=q("month2Select")?.value,year=Number(q("year")?.value);
    if(!code||!month||!year||!teacher.selectedOptions[0]||teacher.disabled)return alert("Hãy chọn giáo viên và tháng trong bảng kê.");
    const prepared=prepareSalarySource(q,()=>window.LBGAssistPSummaryMonthlySafe?.syncMonthlyAssist?.());
    const hasTKB=prepared.usable,m=hasTKB?prepared.main:0,a=hasTKB?prepared.assist:0;
    const name=teacher.selectedOptions[0]?.dataset?.name||teacher.selectedOptions[0]?.textContent||code,period=String(month).padStart(2,"0")+"/"+(Number(month)>=8?year:year+1),key=code+"|"+period;
    const source={main:hasTKB?m:null,assist:hasTKB?a:null};let excelSource=null;
    let dirty=false;
    const warnings=q("month2Summary")?.querySelector(".alert.warn")?.textContent||"";
    const snapshot=()=>[q("month2Teacher")?.value,q("month2Select")?.value,q("year")?.value,q("month2Main")?.textContent,q("month2Assist")?.textContent,q("month2Summary")?.querySelector(".alert.warn")?.textContent||""].join("|");
    const signature=snapshot();
    q("lbgSalaryTrialDialog")?.remove();
    const d=document.createElement("dialog");d.id="lbgSalaryTrialDialog";d.style.cssText="width:min(980px,94vw);max-height:90vh;overflow:auto;box-sizing:border-box;border:1px solid #dab99f;border-radius:16px;padding:18px;color:#4d3529;background:#fffaf6";
    const add=(tag,t,parent=d)=>{const el=document.createElement(tag);if(t)el.textContent=t;parent.append(el);return el};
    const button=(label,parent,fn)=>{const b=add("button",label,parent);b.type="button";b.className="btn outline";b.onclick=fn;return b};
    const header=add("div");header.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap";
    const head=add("div","",header);add("h2","Bảng lương cá nhân · BẢN THỬ",head);const title=add("strong",name+" · "+period,head);
    button("Đóng",header,()=>requestClose());
    add("p","Tổng kê Excel lưu chung theo tháng; TKB là dự kiến nếu chưa có Excel. Bản nháp lương cá nhân vẫn lưu trong phiên hoặc xuất JSON.");if(loadError)add("p","Cảnh báo đồng bộ tổng kê: "+loadError).style.color="#92400e";
    if(warnings)add("p","Cảnh báo nguồn: "+warnings).style.color="#a45b16";
    const status=add("p","");status.setAttribute("role","status");status.style.cssText="color:#785030;font-weight:700";
    const sections=add("div");sections.style.cssText="display:grid;gap:14px";
    function section(label,description){
      const el=add("section","",sections);el.style.cssText="padding:14px;border:1px solid #e7cdb9;border-radius:12px;background:#fff";
      add("h3",label,el).style.margin="0 0 6px";if(description)add("p",description,el).style.cssText="font-size:13px;color:#765e51;margin:0 0 10px";
      const grid=add("div","",el);grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px";return {el,grid}
    }
    const inputs={};
    function style(el){el.style.cssText="width:100%;box-sizing:border-box;padding:9px;border:1px solid #d8c5b7;border-radius:7px;background:#fff;color:#4d3529"}
    function field(parent,k,label,value,step="1"){
      const wrap=add("label",label,parent);wrap.style.cssText="display:grid;gap:4px;font-size:13px;font-weight:600";
      const el=add("input","",wrap);el.type="number";el.min="0";el.step=step;el.value=String(value);style(el);inputs[k]=el;return wrap;
    }
    const imp=section("00 · Nguồn dữ liệu tính lương","Excel tổng kê dùng chung theo tháng, tự điền nếu khớp chính xác họ tên. Muốn tải file mới, đóng bảng lương và dùng nút tải tổng kê tháng ở ngoài.");
    imp.grid.style.display="block";
    const sourceText=add("p",hasTKB?"Đã tự lấy TKB: "+m+" chính / "+a+" trợ":"Không đọc được TKB của tháng đang chọn. Kiểm tra TKB, tải Excel hoặc nhập số tiết thủ công.",imp.grid);
    if(prepared.error)add("p",prepared.error,imp.grid).style.color="#92400e";
    const importPanel=add("div","",imp.grid);
    const sharedDetails=add("details","",imp.grid);add("summary","Đối chiếu Excel / chọn dòng khác",sharedDetails);const comparePanel=add("div","",sharedDetails);
    function renderImport(){
      importPanel.replaceChildren();comparePanel.replaceChildren();
      if(excelSource)add("p","Đang dùng số liệu Excel: "+excelSource.file+" · "+excelSource.name+" · dòng "+excelSource.row,importPanel);
      const entry=imports.get(period);sharedDetails.hidden=!entry;if(!entry)return;
      add("p",entry.file+" · "+entry.data.rows.length+" giáo viên · "+entry.data.period,importPanel);
      const matched=matchSharedTeacher(entry,name);
      if(!matched){add("p","Không khớp duy nhất họ tên. Hãy mở phần đối chiếu và chọn đúng giáo viên.",importPanel).style.color="#92400e";sharedDetails.open=true}
      else{for(const w of matched.warnings||[])add("p","⚠ "+w,importPanel).style.color="#92400e";if(!excelSource||excelSource.revision!==entry.revision){add("p","Có tổng kê dùng chung chưa áp dụng hoặc đã cập nhật. Bản nháp riêng được giữ nguyên; mở đối chiếu để cập nhật.",importPanel).style.color="#92400e";sharedDetails.open=true}}
      const choose=add("select","",comparePanel);style(choose);const blank=add("option","Chọn đúng giáo viên trong Excel",choose);blank.value="";
      for(const [i,row] of entry.data.rows.entries()){const o=add("option",row.name,choose);o.value=String(i)}
      const preview=add("div","",comparePanel);
      const labels={main:"Tiết chính",assist:"Tiết trợ",extra:"Tiết lẻ",supplies:"Tổng đồ dùng",gas1:"Xăng 10–18",gas2:"Xăng 18–25",gas3:"Xăng 25–40",meal:"Cơm"};
      const normName=x=>String(x).normalize("NFC").trim().toLowerCase().replace(/\s+/g," ");
      const candidates=entry.data.rows.map((r,i)=>[r,i]).filter(([r])=>normName(r.name)===normName(name));
      if(candidates.length===1)choose.value=String(candidates[0][1]);
      function compare(){
        preview.replaceChildren();if(choose.value==="")return;
        const row=entry.data.rows[Number(choose.value)];if(!row)return;
        const table=add("table","",preview);table.style.cssText="width:100%;font-size:13px;border-collapse:collapse;margin:10px 0";
        const h=add("tr","",table);for(const k of ["Áp dụng","Khoản","Đang dùng / TKB","Excel","Chênh"])add("th",k,h);
        const selections={};
        for(const [k,v] of Object.entries(sharedTeacherFields(row))){const tr=add("tr","",table),td=add("td","",tr),cb=add("input","",td);cb.type="checkbox";cb.checked=true;selections[k]=cb;const old=inputs[k]?.value===""?null:Number(inputs[k]?.value||0);for(const val of [labels[k]||k,old===null?"—":old.toLocaleString("vi-VN"),v.toLocaleString("vi-VN"),old===null?"—":(v-old).toLocaleString("vi-VN")]){const z=add("td",val,tr);z.style.cssText="padding:6px;border-bottom:1px solid #eee"}}
        for(const w of row.warnings)add("p","⚠ "+w,preview).style.color="#92400e";
        add("p","Trưởng nhóm: "+(row.flags.lead??"chưa rõ")+" · CĐ hỗ trợ: "+(row.flags.topicSupport??"chưa rõ")+" · HH-CĐ 2T: "+(row.flags.topic2??"chưa rõ")+". Đối chiếu rồi nhập riêng.",preview);
        button("Áp dụng khoản đã chọn",preview,()=>{
          if(!owner()||signature!==snapshot())return alert("Ngữ cảnh đã thay đổi.");
          const selected=Object.keys(selections).filter(k=>selections[k].checked);if(!selected.length)return alert("Chọn ít nhất một khoản.");
          if(!window.confirm("Xác nhận "+row.name+" trong Excel là "+name+" đang tính lương? Các khoản được chọn sẽ thay thế giá trị đang nhập, không cộng dồn. Kiểm tra các dòng chi tiết đã nhập để tránh trùng."))return;
          const same=excelSource?.revision===entry.revision&&excelSource?.row===row.row;
          if(excelSource&&!same&&!window.confirm("Đang có nguồn Excel khác. Thay thế các khoản đã chọn?"))return;
          const fields=same?{...excelSource.fields}:{};
          for(const k of selected){inputs[k].value=String(row.fields[k]);fields[k]=row.fields[k]}
          excelSource={file:entry.file,period,revision:entry.revision,name:row.name,row:row.row,fields};
          override.checked=true;reason.value="Đối chiếu tổng kê Excel: "+entry.file+" / "+row.name+" (dòng "+row.row+")";
          changed();renderImport();
        });
      }
      choose.onchange=compare;compare();
      if(entry.data.costs.length){add("h4","Chi phí chuyên đề – cần duyệt người nhận",comparePanel);add("p","Không tự gán theo tên viết tắt. Các dòng này chưa được cộng vào bảng lương.",comparePanel);for(const item of entry.data.costs){add("p",item.receiver+" · "+item.place+" · "+item.date+" · "+item.topic+" · "+(item.amount===null?"chưa rõ số tiền":fmt(item.amount))+" · "+item.note,comparePanel)}}
    }

    const s1=section("01 · Cấu hình lương","Có thể sửa loại giáo viên, HSL, định mức, đơn giá và khoản khấu trừ theo từng tháng.");
    const tw=add("label","Loại giáo viên",s1.grid),type=add("select","",tw);style(type);for(const [k,label] of [["","Chọn loại"],["full","Cơ hữu"],["part","Thỉnh giảng"]]){const o=add("option",label,type);o.value=k}inputs.type=type;
    const config=[field(s1.grid,"hsl","HSL","","0.01"),field(s1.grid,"quota","Định mức",""),field(s1.grid,"rate","Đơn giá (50 hoặc 50.000 đ)",""),field(s1.grid,"bh","Bảo hiểm (đ)",496650),field(s1.grid,"cd","Công đoàn (đ)",48000)];
    const partNote=add("p","Thỉnh giảng: 48.000 đ/tiết quy đổi; BH và CĐ bằng 0.",s1.el);
    const s2=section("02 · Tiết dạy","Chính và trợ lấy từ bảng kê. Có thể điều chỉnh khi cần.");
    field(s2.grid,"main","Tiết chính",hasTKB?m:"");field(s2.grid,"assist","Tiết trợ",hasTKB?a:"");field(s2.grid,"extra","Tiết lẻ",0);
    const overrideLabel=add("label","",s2.el),override=add("input","",overrideLabel);override.type="checkbox";overrideLabel.append(document.createTextNode(" Cho phép điều chỉnh tiết chính/trợ"));
    const reason=add("textarea","",s2.el);style(reason);reason.rows=2;reason.maxLength=500;reason.placeholder="Lý do điều chỉnh (bắt buộc nếu số tiết khác nguồn)";
    add("p",hasTKB?"Nguồn bảng kê: "+m+" chính · "+a+" trợ":"Chưa có số tiết TKB; không mặc định 0 là số thực dạy.",s2.el).style.fontSize="13px";
    const topics=section("03 · Chuyên đề","Nhập số chuyên đề theo mức được duyệt. Mỗi chuyên đề chỉ tính một lần.");
    for(const [level,label] of [[5,"Số CĐ nhóm trưởng (5 tiết)"],[4,"Số CĐ thành viên (4 tiết)"],[3,"Số CĐ thành viên (3 tiết)"],[2,"Số CĐ thành viên (2 tiết)"]])field(topics.grid,"topic"+level,label,0);
    const topicTotal=add("p","",topics.el);topicTotal.style.cssText="font-weight:700;color:#785030";
    const legacy=add("details","",topics.el);add("summary","Dữ liệu chuyên đề cũ (nếu có)",legacy);
    add("p","Chỉ dùng cho bản nháp cũ. Kiểm tra và chuyển sang số lượng theo mức ở trên; không nhập trùng.",legacy);
    field(legacy,"topic","Số tiết chuyên đề đã nhập cũ",0);field(legacy,"lead","Số lượt nhóm trưởng đã nhập cũ",0);
    const s3=section("04 · Hỗ trợ và khấu trừ","Các giá trị tổng bổ sung bên dưới không bao gồm các khoản đã nhập tại danh sách chi tiết.");
    for(const [k,label] of [["supplies","Đồ dùng khác (đ)"],["gas1","Xăng 10–18 km"],["gas2","Xăng 18–25 km"],["gas3","Xăng 25–40 km"],["meal","Cơm (suất)"],["bonus","Khoản cộng khác (đ)"],["deduct","Khấu trừ khác (đ)"]])field(s3.grid,k,label,0);
    const s4=section("05 · Chi tiết phát sinh","Mở khi cần ghi từng khoản. Chuyên đề chi tiết là cách nhập thay thế các ô số lượng ở trên.");
    s4.grid.style.display="block";
    let lines={topic:[],supplies:[],paid:[]};
    const containers={};
    function renderLines(){
      for(const [kind,[label,unit]] of Object.entries(kinds)){
        const block=containers[kind];block.replaceChildren();const bar=add("div","",block);bar.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:8px 0";
        add("strong",label,bar);button("+ Thêm",bar,()=>{if(lines[kind].length>=200)return alert("Tối đa 200 dòng.");lines[kind].push({date:"",place:"",note:"",value:""});renderLines();changed()});
        if(!lines[kind].length)add("small","Chưa có dòng chi tiết.",block);
        lines[kind].forEach((row,i)=>{
          const g=add("div","",block);g.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:6px;align-items:end;margin-bottom:8px;padding:8px;background:#fff8f2;border-radius:8px";
          for(const [k,caption,t,max] of [["date","Ngày","date",10],["place",kind==="paid"?"Tham chiếu":"Trường/cơ sở","text",150],["note","Nội dung","text",500],["value",unit,"number",20]]){
            const l=add("label",kind==="topic"&&k==="value"?"Vai trò / mức tiết":caption,g);l.style.fontSize="12px";const e=add(kind==="topic"&&k==="value"?"select":"input","",l);
            if(kind==="topic"&&k==="value"){for(const [v,label] of [["","Chọn mức"],["5","Nhóm trưởng · 5 tiết"],["4","Thành viên · 4 tiết"],["3","Thành viên · 3 tiết"],["2","Thành viên · 2 tiết"]]){const o=add("option",label,e);o.value=v}if(row.value&&!["2","3","4","5"].includes(String(row.value))){const o=add("option","Mức cũ: "+row.value+" — cần kiểm tra",e);o.value=String(row.value)}}
            else{e.type=t;e.maxLength=max;if(t==="number"){e.min="1";e.step="1"}}e.value=row[k];style(e);e.addEventListener("input",()=>{row[k]=e.value});e.addEventListener("change",()=>{row[k]=e.value})
          }
          button("Xóa dòng",g,()=>{lines[kind].splice(i,1);renderLines();changed()});
        });
      }
    }
    for(const kind of Object.keys(kinds)){const details=add("details","",s4.grid);add("summary",kind==="topic"?"Chuyên đề chi tiết (tùy chọn)":kind==="supplies"?"Đồ dùng chi tiết":"Các lần chuyển khoản",details);containers[kind]=add("div","",details);containers[kind].style.cssText="border-bottom:1px solid #ecdacf;padding:8px 0"}
    const s5=section("06 · Quyết toán","Để trống nếu chưa biết đã chuyển bao nhiêu. Nhập 0 nếu xác nhận chưa chuyển. Các lần chuyển chi tiết được cộng tự động.");
    field(s5.grid,"paid","Tiền đã chuyển khác (đ)","");
    const note=add("textarea","",s5.el);style(note);note.rows=2;note.maxLength=1000;note.placeholder="Ghi chú riêng cho bảng lương";
    const confirm=add("label","",s5.el);confirm.style.display="block";const check=add("input","",confirm);check.type="checkbox";confirm.append(document.createTextNode(" Tôi đã kiểm tra số tiết thực dạy và tất cả khoản phát sinh"));
    const summary=section("07 · Kết quả tính lương","Chỉ hiển thị các khoản có phát sinh. Mở chi tiết đối chiếu nếu cần.");
    const result=summary.grid;result.style.display="block";result.setAttribute("aria-live","polite");
    const footer=add("div");footer.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px";
    const save=button("Lưu nháp trong phiên",footer,()=>{const data=current();if(!data)return;drafts.set(key,clone(data.raw));dirty=false;status.textContent="Đã lưu nháp trong phiên cho "+name+" · "+period+". Xuất tệp để giữ sau khi đóng trang."});
    const backup=button("Tải bản nháp JSON",footer,()=>{const data=current();if(!data)return;download(JSON.stringify(data.raw,null,2),"luong-"+period.replace("/","-")+".json","application/json");status.textContent="Đã yêu cầu tải tệp nháp. Tệp chứa dữ liệu lương riêng tư."});
    const file=add("input","",footer);file.type="file";file.accept=".json,application/json";file.hidden=true;
    button("Mở bản nháp JSON",footer,()=>file.click());
    file.onchange=async()=>{try{if(!owner())return;const f=file.files[0];if(!f)return;if(f.size>1024*1024)throw Error("Tệp quá lớn.");const raw=clean(JSON.parse(await f.text()),key);if(!owner()||!d.isConnected)return;apply(raw);dirty=true;status.textContent="Đã mở nháp; cần xác nhận lại dữ liệu."}catch(e){status.textContent=e.message}finally{file.value=""}};
    const excel=button("Xuất Excel dự kiến",footer,async()=>{const data=current();if(!data||!check.checked)return;if(typeof ExcelJS==="undefined"||typeof saveAs==="undefined")return alert("Thư viện Excel chưa sẵn sàng.");excel.disabled=true;try{const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet("Bảng lương");ws.addRow(["BẢNG LƯƠNG DỰ KIẾN",period]);ws.addRow(["Giáo viên",name+(data.r.missing?" (*)":"")]);ws.addRow(["Nội dung","Giá trị"]);for(const row of data.rows)ws.addRow(row);ws.columns=[{width:42},{width:70}];ws.getRow(1).font={bold:true,size:16};ws.getRow(3).font={bold:true};const detail=wb.addWorksheet("Phát sinh");detail.addRow(["Loại","Ngày","Trường / tham chiếu","Nội dung","Số tiết / tiền"]);for(const [k,arr] of Object.entries(lines))for(const item of arr)detail.addRow([kinds[k][0],item.date,item.place,item.note,Number(item.value)]);detail.columns=[{width:18},{width:15},{width:30},{width:55},{width:20}];const b=await wb.xlsx.writeBuffer();if(owner()&&d.isConnected)saveAs(new Blob([b],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),"bang-luong-du-kien-"+period.replace("/","-")+".xlsx")}catch(e){status.textContent=e.message}finally{render()}});
    button("Đóng",footer,()=>requestClose());
    function collect(){return {schema:2,key,values:Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,e.value])),lines:clone(lines),override:override.checked,reason:reason.value.trim(),note:note.value.trim(),checked:check.checked,source,excel:excelSource}};
    function rowsFor(raw,r,known){
      const rows=[["Loại",r.full?"Cơ hữu":"Thỉnh giảng"],["Nguồn TKB chính / trợ",hasTKB?m+" / "+a:"Chưa tổng hợp"],["Nguồn Excel",raw.excel?raw.excel.file+" | "+raw.excel.name+" | dòng "+raw.excel.row:"Chưa nhập"],["Khoản lấy từ Excel",raw.excel?Object.entries(raw.excel.fields).map(([k,v])=>({main:"Chính",assist:"Trợ",extra:"Lẻ",supplies:"Đồ dùng",gas1:"Xăng 1",gas2:"Xăng 2",gas3:"Xăng 3",meal:"Cơm"}[k]||k)+": "+v).join("; "):"—"],["Tiết chính sử dụng",r.main],["Tiết trợ sử dụng",Number(raw.values.assist)],["Tiết lẻ",Number(raw.values.extra)],["Tiết chuyên đề (gồm nhóm trưởng)",r.topic+r.lead],...[5,4,3,2].filter(n=>Number(raw.values["topic"+n])>0).map(n=>[n===5?"Số CĐ nhóm trưởng (5 tiết)":"Số CĐ thành viên ("+n+" tiết)",Number(raw.values["topic"+n])]),["Tổng tiết tính lương",r.periods],["Đơn giá",r.rate],...(r.full?[["HSL",Number(raw.values.hsl)],["Định mức",r.quota],["Tiết vượt",r.over],[r.missing?"Lương cơ bản tạm tính":"Lương cơ bản",r.base]]:[]),["Tiền tiết chính"+(r.full?" vượt":""),r.mainPay],["Tiền trợ",r.assistPay],["Tiền lẻ",r.extraPay],["Đồ dùng",r.supplies],["Xăng",r.gas],["Cơm",r.meal],["Khoản cộng khác",r.bonus],["Tổng thu nhập",r.gross],["Bảo hiểm",r.bh],["Công đoàn",r.cd],["Khấu trừ khác",r.deduct],["Thực nhận dự kiến",r.net]];
      if(r.missing)rows.push(["(*) Thiếu định mức",r.missing],["Gợi ý bù trợ + lẻ (tiết nguyên)",r.possible],["Giá trị gợi ý bù (chưa trừ)",r.used],["Còn thiếu sau gợi ý",r.stillMissing],["Lưu ý","Chưa chốt cách bù/giảm lương; không tự điều chỉnh"]);
      if(known)rows.push(["Đã chuyển",r.paid],["Dự kiến nhận thêm",r.receive],["Dự kiến hoàn trả",r.refund]);else rows.push(["Quyết toán","Chưa nhập tiền đã chuyển"]);
      if(raw.reason)rows.push(["Lý do điều chỉnh",raw.reason]);if(raw.note)rows.push(["Ghi chú",raw.note]);if(warnings)rows.push(["Cảnh báo nguồn",warnings]);return rows
    }
    function current(show=true){
      try{
        if(!owner()||signature!==snapshot())throw Error("Nguồn hoặc quyền truy cập đã thay đổi. Đóng và tổng hợp lại.");
        const raw=collect();if(!hasTKB&&(!raw.override||!raw.reason||raw.values.main===""||raw.values.assist===""))throw Error("Không có số tiết TKB hợp lệ. Tải Excel hoặc bật Cho phép điều chỉnh tiết chính/trợ, điền cả hai số tiết và lý do.");if((Number(raw.values.main)!==m||Number(raw.values.assist)!==a)&&(!raw.override||!raw.reason))throw Error("Cần cho phép điều chỉnh và ghi lý do thay đổi tiết.");
        if((raw.lines.topic||[]).some(x=>![2,3,4,5].includes(Number(x.value))))throw Error("Chuyên đề chi tiết phải chọn mức 2, 3, 4 hoặc 5 tiết.");const {v,known}=compile(raw),r=calc(v);return {raw,r,known,rows:rowsFor(raw,r,known)};
      }catch(e){if(show)status.textContent=e.message;return null}
    }
    function render(){
      if(!owner()){d.close();return}
      config.forEach(w=>{w.style.display=type.value==="full"?"grid":"none";w.querySelector("input").disabled=type.value!=="full"});partNote.hidden=type.value!=="part";
      inputs.main.readOnly=inputs.assist.readOnly=!override.checked;reason.hidden=!override.checked;
      const amount=Number(inputs.rate.value);inputs.rate.title=amount>0&&amount<1000?fmt(amount*1000):"Nhập 50 hoặc 50000 để tính 50.000 đ/tiết";
      topicTotal.textContent="Số tiết theo các ô số lượng: "+[2,3,4,5].reduce((s,n)=>s+n*(Number(inputs["topic"+n].value)||0),0)+" tiết";
      result.replaceChildren();const data=current(false);save.disabled=backup.disabled=!data;excel.disabled=!data||!check.checked;
      if(!data){title.textContent=name+" · "+period;title.style.color="";current(true);const x=add("p","Chưa đủ dữ liệu hợp lệ. "+status.textContent,result);x.style.color="#b45309";return}
      const r=data.r;topicTotal.textContent="Tổng chuyên đề: "+(r.topic+r.lead)+" tiết";title.textContent=name+(r.missing?" (*)":"")+" · "+period;title.style.color=r.missing?"#b42318":"";
      const top=add("div","",result);top.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:8px;margin-bottom:10px";
      for(const [label,val,color] of [[r.full?(r.missing?"Thiếu định mức":"Đủ định mức"):"Tiết tính lương",r.full?(r.missing?"Thiếu "+r.missing+" tiết":"Vượt "+r.over+" tiết"):String(r.periods),"#5b3828"],["Thực nhận dự kiến",fmt(r.net),"#276749"],[data.known?(r.diff<0?"Hoàn trả dự kiến":r.diff>0?"Nhận thêm dự kiến":"Đã chuyển đủ"):"Chưa đối soát",data.known?fmt(Math.abs(r.diff)):"—",r.diff<0?"#b42318":"#276749"]]){const b=add("div","",top);b.style.cssText="padding:10px;border-radius:10px;background:#fff1e6";add("small",label,b);const p=add("div",val,b);p.style.cssText="font-size:21px;font-weight:800;color:"+color}
      if(r.missing){const warning=add("p","(*) Thiếu "+r.missing+" tiết. Gợi ý bù "+r.possible+" tiết theo giá trị trợ + lẻ; chưa tự trừ tiền. Chưa đủ căn cứ chốt lương.",result);warning.style.cssText="background:#fff3cd;padding:10px;color:#92400e;border-radius:8px"}
      const compact=[];
      if(r.full)compact.push(["Lương cơ bản"+(r.missing?" (tạm tính)":""),"HSL "+data.raw.values.hsl+" · "+r.quota+" tiết",r.base]);
      compact.push(["Tiết chính",r.main+" tiết",null]);
      if(r.topic+r.lead)compact.push(["Chuyên đề",r.topic+r.lead+" tiết",null]);
      compact.push([r.full?"Tiền tiết vượt":"Tiền tiết chính",r.over+" × "+fmt(r.rate),r.mainPay]);
      const addPay=(label,quantity,amount)=>{if(amount)compact.push([label,quantity,amount])};
      addPay("Tiết trợ",Number(data.raw.values.assist)+" tiết",r.assistPay);addPay("Tiết lẻ",Number(data.raw.values.extra)+" tiết",r.extraPay);
      addPay("Đồ dùng","",r.supplies);addPay("Xăng xe","",r.gas);addPay("Cơm",data.raw.values.meal+" suất",r.meal);addPay("Khoản cộng khác","",r.bonus);
      compact.push(["Tổng thu nhập","",r.gross]);addPay("Bảo hiểm","",-r.bh);addPay("Công đoàn","",-r.cd);addPay("Khấu trừ khác","",-r.deduct);
      compact.push(["Thực nhận dự kiến","",r.net]);
      if(data.known){compact.push(["Đã chuyển","",r.paid],[r.diff<0?"Hoàn trả":r.diff>0?"Nhận thêm":"Đã chuyển đủ","",Math.abs(r.diff)])}
      const table=add("table","",result);table.style.cssText="width:100%;border-collapse:collapse;font-size:13px";
      for(const [k,qty,amount] of compact){const tr=add("tr","",table);for(const v of [k,qty,amount===null?"":fmt(amount)]){const td=add("td",v,tr);td.style.cssText="padding:8px 4px;border-bottom:1px solid #eee";if(k==="Tổng thu nhập"||k==="Thực nhận dự kiến")td.style.fontWeight="800"}tr.lastElementChild.style.textAlign="right"}
      const details=add("details","",result);add("summary","Xem chi tiết nguồn và cách tính",details);const fullTable=add("table","",details);fullTable.style.cssText="width:100%;font-size:12px";
      for(const [k,v] of data.rows){const tr=add("tr","",fullTable);add("td",k,tr);const z=add("td",typeof v==="number"?v.toLocaleString("vi-VN"):String(v),tr);z.style.cssText="text-align:right;overflow-wrap:anywhere"}
    }
    function changed(){dirty=true;check.checked=false;status.textContent="Có thay đổi chưa lưu.";render()}
    function apply(raw){excelSource=raw.excel?.period===period?raw.excel:null;for(const k of valueKeys)if(k in raw.values)inputs[k].value=raw.values[k];override.checked=raw.override;reason.value=raw.reason;note.value=raw.note;lines=clone(raw.lines);if(!override.checked){inputs.main.value=hasTKB?m:"";inputs.assist.value=hasTKB?a:""}legacy.open=!!(Number(inputs.topic.value)||Number(inputs.lead.value));check.checked=false;renderLines();render();renderImport()}
    override.addEventListener("change",()=>{if(!override.checked){inputs.main.value=hasTKB?m:"";inputs.assist.value=hasTKB?a:"";reason.value="";if(excelSource){const fields={...excelSource.fields};delete fields.main;delete fields.assist;excelSource=Object.keys(fields).length?{...excelSource,fields}:null}renderImport()}});
    d.addEventListener("input",e=>{if(e.target!==check&&e.target!==file)changed();else render()});d.addEventListener("change",e=>{if(e.target!==check&&e.target!==file)changed();else render()});
    function requestClose(){if(!dirty||window.confirm("Có dữ liệu chưa lưu nháp. Bạn có muốn đóng?"))d.close()}
    d.addEventListener("cancel",e=>{e.preventDefault();requestClose()});
    d.addEventListener("close",()=>d.remove());document.body.append(d);d.showModal();
    const saved=drafts.get(key);if(saved){apply(saved);status.textContent="Đã mở nháp của phiên này. Kiểm tra lại trước khi xuất."}else{const entry=imports.get(period),row=matchSharedTeacher(entry,name);if(row){const fields=sharedTeacherFields(row);for(const [k,v] of Object.entries(fields))inputs[k].value=String(v);excelSource={file:entry.file,period,revision:entry.revision,name:row.name,row:row.row,fields};override.checked=Object.hasOwn(fields,"main")||Object.hasOwn(fields,"assist");if(override.checked)reason.value="Tự lấy tổng kê tháng: "+entry.file+" / "+row.name;status.textContent="Đã tự điền tổng kê theo họ tên. Kiểm tra trước khi xác nhận."}renderLines();render();renderImport()}
    const prior=[...drafts.entries()].reverse().find(([k])=>k!==key&&k.startsWith(code+"|"))?.[1];
    if(prior)button("Dùng cấu hình lương từ tháng khác",s1.el,()=>{for(const k of ["type","hsl","quota","rate","bh","cd"])inputs[k].value=prior.values[k];changed()});
  }
  function sync(){
    if(!owner()){epoch++;refreshSeq++;uploadBusy=openBusy=false;q("lbgSalaryTrialDialog")?.remove();q("lbgPayrollSharedPanel")?.remove();q("lbgSalaryTrialOpen")?.remove();drafts.clear();imports.clear();return}
    if(q("lbgPayrollSharedPanel"))return;
    const anchor=q("month2Extras");if(!anchor)return;
    const panel=document.createElement("section");panel.id="lbgPayrollSharedPanel";panel.style.cssText="margin-top:12px;padding:12px;border:1px solid #e7cdb9;border-radius:12px;background:#fffaf6";
    const title=document.createElement("strong");title.textContent="Tổng kê Excel dùng chung – tự nhận diện tháng";panel.append(title);
    const status=document.createElement("p");status.id="lbgPayrollSharedStatus";status.setAttribute("role","status");status.style.cssText="margin:8px 0;font-size:13px;overflow-wrap:anywhere";panel.append(status);
    const file=document.createElement("input");file.type="file";file.accept=".xlsx";file.multiple=true;file.hidden=true;file.onchange=()=>uploadShared(file);panel.append(file);
    const actions=document.createElement("div");actions.style.cssText="display:flex;flex-wrap:wrap;gap:8px";panel.append(actions);
    const button=(id,label,fn)=>{const b=document.createElement("button");b.id=id;b.type="button";b.className="btn outline";b.textContent=label;b.onclick=fn;actions.append(b);return b};
    button("lbgPayrollSharedUpload","Tải / cập nhật Excel (nhiều tháng)",()=>file.click());
    button("lbgPayrollSharedRefresh","Làm mới",refreshShared);
    button("lbgSalaryTrialOpen","Quản lý bảng lương (BẢN THỬ)",openShared);
    anchor.insertAdjacentElement("afterend",panel);refreshShared();
  }
  window.LBGAuth?.onReady?.(a=>{authClient=a?.client||window.LBGAuth?.client||null;if(owner())refreshShared()});
  sync();document.addEventListener("lbg-access-ready",sync);document.addEventListener("lbg-patch-runtime-ready",sync);
  document.addEventListener("change",e=>{if(["month2Select","year"].includes(e.target?.id)&&owner())refreshShared()});
  window.LBGAuth?.onLogout?.(()=>{authClient=null;epoch++;refreshSeq++;uploadBusy=openBusy=false;drafts.clear();imports.clear();q("lbgSalaryTrialDialog")?.remove();q("lbgPayrollSharedPanel")?.remove();q("lbgSalaryTrialOpen")?.remove()});
}
install(calculate,compileDraft);
})();
