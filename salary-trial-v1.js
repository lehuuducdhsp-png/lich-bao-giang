'use strict';
(function(){
function calculate(v){
  const integer=(k)=>{const a=v[k];if(a===undefined||a===null||a==="")return 0;const n=Number(a);if(!Number.isSafeInteger(n)||n<0)throw Error("Số liệu không hợp lệ: "+k);return n};
  const full=v.type==="full";if(!full&&v.type!=="part")throw Error("Chọn loại giáo viên");
  const rate=full?integer("rate"):48000,quota=full?integer("quota"):0;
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
  plus("topic",sum("topic"));plus("supplies",sum("supplies"));
  const known=String(v.paid??"").trim()!==""||(lines.paid||[]).length>0;
  plus("paid",sum("paid"));
  return {v,known};
}
if(typeof module!=='undefined'&&module.exports){module.exports={calculate,compileDraft};return;}
function install(calc,compile){
  const q=id=>document.getElementById(id),owner=()=>window.LBGAccess?.context?.is_owner===true,fmt=n=>n.toLocaleString("vi-VN")+" đ";
  const drafts=new Map(),kinds={topic:["Chuyên đề","Số tiết"],supplies:["Đồ dùng","Số tiền (đ)"],paid:["Chuyển khoản","Số tiền (đ)"]};
  const clone=x=>JSON.parse(JSON.stringify(x));
  const valueKeys=["type","hsl","quota","rate","bh","cd","main","assist","extra","topic","lead","supplies","gas1","gas2","gas3","meal","bonus","deduct","paid"];
  function clean(raw,key){
    if(!raw||raw.schema!==2||raw.key!==key||!raw.values||!raw.lines)throw Error("Bản nháp không đúng giáo viên/tháng hoặc định dạng.");
    const v={};for(const k of valueKeys){const x=raw.values[k];if(x===null||x===undefined){v[k]="";continue}if(!["string","number"].includes(typeof x)||String(x).length>30)throw Error("Dữ liệu không hợp lệ: "+k);v[k]=String(x)}
    const lines={};for(const kind of Object.keys(kinds)){const a=raw.lines[kind]||[];if(!Array.isArray(a)||a.length>200)throw Error("Danh sách phát sinh không hợp lệ.");lines[kind]=a.map(r=>({date:String(r.date||"").slice(0,10),place:String(r.place||"").slice(0,150),note:String(r.note||"").slice(0,500),value:String(r.value??"").slice(0,20)}))}
    const out={schema:2,key,values:v,lines,override:raw.override===true,reason:String(raw.reason||"").slice(0,500),note:String(raw.note||"").slice(0,1000),checked:false,source:raw.source||null};
    calc(compile(out).v);return out;
  }
  function download(data,name,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  function open(){
    if(!owner())return;
    const teacher=q("month2Teacher"),code=teacher?.value,month=q("month2Select")?.value,year=Number(q("year")?.value),main=q("month2Main"),assist=q("month2Assist");
    if(!code||!month||!year||!main||!assist)return alert("Hãy tổng hợp bảng kê tháng trước.");
    const parse=e=>{const s=e.textContent.trim();return /^\d+$/.test(s)?Number(s):NaN};
    const m=parse(main),a=parse(assist);if(!Number.isSafeInteger(m)||!Number.isSafeInteger(a))return alert("Không đọc được tổng tiết.");
    const name=teacher.selectedOptions[0]?.textContent||code,period=String(month).padStart(2,"0")+"/"+(Number(month)>=8?year:year+1),key=code+"|"+period;
    const source={main:m,assist:a};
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
    add("p","Dữ liệu bảng kê là số dự kiến; đối chiếu thực dạy trước khi xác nhận. Bản nháp chỉ giữ trong phiên đang mở; xuất tệp riêng để lưu lâu dài. Không đồng bộ Supabase.");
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
    const s1=section("01 · Cấu hình lương","Có thể sửa loại giáo viên, HSL, định mức, đơn giá và khoản khấu trừ theo từng tháng.");
    const tw=add("label","Loại giáo viên",s1.grid),type=add("select","",tw);style(type);for(const [k,label] of [["","Chọn loại"],["full","Cơ hữu"],["part","Thỉnh giảng"]]){const o=add("option",label,type);o.value=k}inputs.type=type;
    const config=[field(s1.grid,"hsl","HSL","","0.01"),field(s1.grid,"quota","Định mức",""),field(s1.grid,"rate","Đơn giá tiết chính (đ)",""),field(s1.grid,"bh","Bảo hiểm (đ)",496650),field(s1.grid,"cd","Công đoàn (đ)",48000)];
    const partNote=add("p","Thỉnh giảng: 48.000 đ/tiết quy đổi; BH và CĐ bằng 0.",s1.el);
    const s2=section("02 · Tiết dạy và quy đổi","Tiết chính và trợ được lấy tự động. Chỉ sửa khi đã đối chiếu; phải ghi lý do.");
    field(s2.grid,"main","Tiết chính",m);field(s2.grid,"assist","Tiết trợ",a);field(s2.grid,"extra","Tiết lẻ (độc lập)",0);field(s2.grid,"topic","Tiết chuyên đề khác (ngoài danh sách)",0);field(s2.grid,"lead","Lượt trưởng nhóm đã duyệt (×5)",0);
    const overrideLabel=add("label","",s2.el),override=add("input","",overrideLabel);override.type="checkbox";overrideLabel.append(document.createTextNode(" Cho phép điều chỉnh tiết chính/trợ"));
    const reason=add("textarea","",s2.el);style(reason);reason.rows=2;reason.maxLength=500;reason.placeholder="Lý do điều chỉnh (bắt buộc nếu số tiết khác nguồn)";
    add("p","Nguồn bảng kê: "+m+" chính · "+a+" trợ",s2.el).style.fontSize="13px";
    const s3=section("03 · Hỗ trợ và khấu trừ","Các giá trị tổng bổ sung bên dưới không bao gồm các khoản đã nhập tại danh sách chi tiết.");
    for(const [k,label] of [["supplies","Đồ dùng khác (đ)"],["gas1","Xăng 10–18 km"],["gas2","Xăng 18–25 km"],["gas3","Xăng 25–40 km"],["meal","Cơm (suất)"],["bonus","Khoản cộng khác (đ)"],["deduct","Khấu trừ khác (đ)"]])field(s3.grid,k,label,0);
    const s4=section("04 · Chi tiết phát sinh","Thêm, sửa hoặc xóa từng chuyên đề, khoản đồ dùng và lần chuyển khoản. Không nhập trùng với các ô tổng.");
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
            const l=add("label",caption,g);l.style.fontSize="12px";const e=add("input","",l);e.type=t;e.value=row[k];e.maxLength=max;if(t==="number"){e.min="1";e.step="1"}style(e);e.addEventListener("input",()=>{row[k]=e.value})
          }
          button("Xóa dòng",g,()=>{lines[kind].splice(i,1);renderLines();changed()});
        });
      }
    }
    for(const kind of Object.keys(kinds)){containers[kind]=add("div","",s4.grid);containers[kind].style.cssText="border-bottom:1px solid #ecdacf;padding:8px 0"}
    const s5=section("05 · Quyết toán","Để trống nếu chưa biết đã chuyển bao nhiêu. Nhập 0 nếu xác nhận chưa chuyển. Các lần chuyển chi tiết được cộng tự động.");
    field(s5.grid,"paid","Tiền đã chuyển khác (đ)","");
    const note=add("textarea","",s5.el);style(note);note.rows=2;note.maxLength=1000;note.placeholder="Ghi chú riêng cho bảng lương";
    const confirm=add("label","",s5.el);confirm.style.display="block";const check=add("input","",confirm);check.type="checkbox";confirm.append(document.createTextNode(" Tôi đã kiểm tra số tiết thực dạy và tất cả khoản phát sinh"));
    const summary=section("06 · Kết quả tính lương","Kết quả là dự kiến; dấu (*) luôn giữ nếu thiếu định mức trước quy đổi trợ/lẻ.");
    const result=summary.grid;result.style.display="block";result.setAttribute("aria-live","polite");
    const footer=add("div");footer.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px";
    const save=button("Lưu nháp trong phiên",footer,()=>{const data=current();if(!data)return;drafts.set(key,clone(data.raw));dirty=false;status.textContent="Đã lưu nháp trong phiên cho "+name+" · "+period+". Xuất tệp để giữ sau khi đóng trang."});
    const backup=button("Tải bản nháp JSON",footer,()=>{const data=current();if(!data)return;download(JSON.stringify(data.raw,null,2),"luong-"+period.replace("/","-")+".json","application/json");status.textContent="Đã yêu cầu tải tệp nháp. Tệp chứa dữ liệu lương riêng tư."});
    const file=add("input","",footer);file.type="file";file.accept=".json,application/json";file.hidden=true;
    button("Mở bản nháp JSON",footer,()=>file.click());
    file.onchange=async()=>{try{if(!owner())return;const f=file.files[0];if(!f)return;if(f.size>1024*1024)throw Error("Tệp quá lớn.");const raw=clean(JSON.parse(await f.text()),key);if(!owner()||!d.isConnected)return;apply(raw);dirty=true;status.textContent="Đã mở nháp; cần xác nhận lại dữ liệu."}catch(e){status.textContent=e.message}finally{file.value=""}};
    const excel=button("Xuất Excel dự kiến",footer,async()=>{const data=current();if(!data||!check.checked)return;if(typeof ExcelJS==="undefined"||typeof saveAs==="undefined")return alert("Thư viện Excel chưa sẵn sàng.");excel.disabled=true;try{const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet("Bảng lương");ws.addRow(["BẢNG LƯƠNG DỰ KIẾN",period]);ws.addRow(["Giáo viên",name+(data.r.missing?" (*)":"")]);ws.addRow(["Nội dung","Giá trị"]);for(const row of data.rows)ws.addRow(row);ws.columns=[{width:42},{width:70}];ws.getRow(1).font={bold:true,size:16};ws.getRow(3).font={bold:true};const detail=wb.addWorksheet("Phát sinh");detail.addRow(["Loại","Ngày","Trường / tham chiếu","Nội dung","Số tiết / tiền"]);for(const [k,arr] of Object.entries(lines))for(const item of arr)detail.addRow([kinds[k][0],item.date,item.place,item.note,Number(item.value)]);detail.columns=[{width:18},{width:15},{width:30},{width:55},{width:20}];const b=await wb.xlsx.writeBuffer();if(owner()&&d.isConnected)saveAs(new Blob([b],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),"bang-luong-du-kien-"+period.replace("/","-")+".xlsx")}catch(e){status.textContent=e.message}finally{render()}});
    button("Đóng",footer,()=>requestClose());
    function collect(){return {schema:2,key,values:Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,e.value])),lines:clone(lines),override:override.checked,reason:reason.value.trim(),note:note.value.trim(),checked:check.checked,source}};
    function rowsFor(raw,r,known){
      const rows=[["Loại",r.full?"Cơ hữu":"Thỉnh giảng"],["Nguồn chính / trợ",m+" / "+a],["Tiết chính sử dụng",r.main],["Tiết trợ sử dụng",Number(raw.values.assist)],["Tiết lẻ",Number(raw.values.extra)],["Tiết chuyên đề",r.topic],["Tiết trưởng nhóm",r.lead],["Tổng tiết quy đổi",r.periods],["Đơn giá",r.rate],...(r.full?[["HSL",Number(raw.values.hsl)],["Định mức",r.quota],["Tiết vượt",r.over],["Lương cơ bản (tạm nếu thiếu)",r.base]]:[]),["Tiền tiết chính"+(r.full?" vượt":""),r.mainPay],["Tiền trợ",r.assistPay],["Tiền lẻ",r.extraPay],["Đồ dùng",r.supplies],["Xăng",r.gas],["Cơm",r.meal],["Khoản cộng khác",r.bonus],["Tổng thu nhập",r.gross],["Bảo hiểm",r.bh],["Công đoàn",r.cd],["Khấu trừ khác",r.deduct],["Thực nhận dự kiến",r.net]];
      if(r.missing)rows.push(["(*) Thiếu định mức",r.missing],["Gợi ý bù trợ + lẻ (tiết nguyên)",r.possible],["Giá trị gợi ý bù (chưa trừ)",r.used],["Còn thiếu sau gợi ý",r.stillMissing],["Lưu ý","Chưa chốt cách bù/giảm lương; không tự điều chỉnh"]);
      if(known)rows.push(["Đã chuyển",r.paid],["Dự kiến nhận thêm",r.receive],["Dự kiến hoàn trả",r.refund]);else rows.push(["Quyết toán","Chưa nhập tiền đã chuyển"]);
      if(raw.reason)rows.push(["Lý do điều chỉnh",raw.reason]);if(raw.note)rows.push(["Ghi chú",raw.note]);if(warnings)rows.push(["Cảnh báo nguồn",warnings]);return rows
    }
    function current(show=true){
      try{
        if(!owner()||signature!==snapshot())throw Error("Nguồn hoặc quyền truy cập đã thay đổi. Đóng và tổng hợp lại.");
        const raw=collect();if((Number(raw.values.main)!==m||Number(raw.values.assist)!==a)&&(!raw.override||!raw.reason))throw Error("Cần cho phép điều chỉnh và ghi lý do thay đổi tiết.");
        const {v,known}=compile(raw),r=calc(v);return {raw,r,known,rows:rowsFor(raw,r,known)};
      }catch(e){if(show)status.textContent=e.message;return null}
    }
    function render(){
      if(!owner()){d.close();return}
      config.forEach(w=>{w.style.display=type.value==="full"?"grid":"none";w.querySelector("input").disabled=type.value!=="full"});partNote.hidden=type.value!=="part";
      inputs.main.readOnly=inputs.assist.readOnly=!override.checked;reason.hidden=!override.checked;
      result.replaceChildren();const data=current(false);save.disabled=backup.disabled=!data;excel.disabled=!data||!check.checked;
      if(!data){title.textContent=name+" · "+period;title.style.color="";const x=add("p","Chưa đủ dữ liệu hợp lệ. Kiểm tra loại giáo viên, cấu hình, lý do điều chỉnh và các dòng phát sinh.",result);x.style.color="#b45309";return}
      const r=data.r;title.textContent=name+(r.missing?" (*)":"")+" · "+period;title.style.color=r.missing?"#b42318":"";
      const top=add("div","",result);top.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:8px;margin-bottom:10px";
      for(const [label,val,color] of [["Tổng tiết quy đổi",String(r.periods),"#5b3828"],["Thực nhận dự kiến",fmt(r.net),"#276749"],[data.known?(r.diff<0?"Hoàn trả dự kiến":r.diff>0?"Nhận thêm dự kiến":"Đã chuyển đủ"):"Chưa đối soát",data.known?fmt(Math.abs(r.diff)):"—",r.diff<0?"#b42318":"#276749"]]){const b=add("div","",top);b.style.cssText="padding:10px;border-radius:10px;background:#fff1e6";add("small",label,b);const p=add("div",val,b);p.style.cssText="font-size:21px;font-weight:800;color:"+color}
      if(r.missing){const warning=add("p","(*) Thiếu "+r.missing+" tiết. Gợi ý bù "+r.possible+" tiết theo giá trị trợ + lẻ; chưa tự trừ tiền. Chưa đủ căn cứ chốt lương.",result);warning.style.cssText="background:#fff3cd;padding:10px;color:#92400e;border-radius:8px"}
      const table=add("table","",result);table.style.cssText="width:100%;border-collapse:collapse;font-size:13px";
      for(const [k,v] of data.rows){const tr=add("tr","",table),l=add("td",k,tr),z=add("td",typeof v==="number"?(v.toLocaleString("vi-VN")):String(v),tr);l.style.cssText="padding:6px;border-bottom:1px solid #eee";z.style.cssText="padding:6px;border-bottom:1px solid #eee;text-align:right;overflow-wrap:anywhere"}
    }
    function changed(){dirty=true;check.checked=false;status.textContent="Có thay đổi chưa lưu.";render()}
    function apply(raw){for(const k of valueKeys)if(k in raw.values)inputs[k].value=raw.values[k];override.checked=raw.override;reason.value=raw.reason;note.value=raw.note;lines=clone(raw.lines);if(!override.checked){inputs.main.value=m;inputs.assist.value=a}check.checked=false;renderLines();render()}
    override.addEventListener("change",()=>{if(!override.checked){inputs.main.value=m;inputs.assist.value=a;reason.value=""}});
    d.addEventListener("input",e=>{if(e.target!==check&&e.target!==file)changed();else render()});d.addEventListener("change",e=>{if(e.target!==check&&e.target!==file)changed();else render()});
    function requestClose(){if(!dirty||window.confirm("Có dữ liệu chưa lưu nháp. Bạn có muốn đóng?"))d.close()}
    d.addEventListener("cancel",e=>{e.preventDefault();requestClose()});
    d.addEventListener("close",()=>d.remove());document.body.append(d);d.showModal();
    const saved=drafts.get(key);if(saved){apply(saved);status.textContent="Đã mở nháp của phiên này. Kiểm tra lại trước khi xuất."}else{renderLines();render()}
    const prior=[...drafts.entries()].reverse().find(([k])=>k!==key&&k.startsWith(code+"|"))?.[1];
    if(prior)button("Dùng cấu hình lương từ tháng khác",s1.el,()=>{for(const k of ["type","hsl","quota","rate","bh","cd"])inputs[k].value=prior.values[k];changed()});
  }
  function sync(){
    if(!owner()){q("lbgSalaryTrialDialog")?.remove();q("lbgSalaryTrialOpen")?.remove();drafts.clear();return}
    if(q("lbgSalaryTrialOpen"))return;
    const anchor=q("month2Extras");if(!anchor)return;
    const b=document.createElement("button");b.id="lbgSalaryTrialOpen";b.type="button";b.className="btn outline";b.textContent="Quản lý bảng lương (BẢN THỬ)";b.style.marginTop="12px";b.onclick=open;anchor.insertAdjacentElement("afterend",b);
  }
  sync();document.addEventListener("lbg-access-ready",sync);document.addEventListener("lbg-patch-runtime-ready",sync);
  window.LBGAuth?.onLogout?.(()=>{drafts.clear();q("lbgSalaryTrialDialog")?.remove();q("lbgSalaryTrialOpen")?.remove()});
}
install(calculate,compileDraft);
})();
