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
if(typeof module!=='undefined'&&module.exports){module.exports=calculate;return;}
function install(calc){
  const q=id=>document.getElementById(id),owner=()=>window.LBGAccess?.context?.is_owner===true;
  const fmt=n=>n.toLocaleString("vi-VN")+" đ";
  function open(){
    if(!owner())return;
    const code=q("month2Teacher")?.value,month=q("month2Select")?.value,year=Number(q("year")?.value),main=q("month2Main"),assist=q("month2Assist");
    if(!code||!month||!year||!main||!assist||q("month2Export")?.disabled)return alert("Hãy tổng hợp bảng kê tháng và kiểm tra dữ liệu trước.");
    const parse=e=>{const s=e.textContent.trim();return /^\d+$/.test(s)?Number(s):NaN};
    const m=parse(main),a=parse(assist);if(!Number.isSafeInteger(m)||!Number.isSafeInteger(a))return alert("Không đọc được tổng tiết.");
    const name=q("month2Teacher").selectedOptions[0]?.textContent||code,period=String(month).padStart(2,"0")+"/"+(Number(month)>=8?year:year+1);
    const warnings=q("month2Summary")?.querySelector(".alert.warn")?.textContent||"";
    const snapshot=()=>[q("month2Teacher")?.value,q("month2Select")?.value,q("year")?.value,q("month2Main")?.textContent,q("month2Assist")?.textContent,q("month2Summary")?.querySelector(".alert.warn")?.textContent||"",q("month2Export")?.disabled].join("|");
    const signature=snapshot();
    q("lbgSalaryTrialDialog")?.remove();
    const d=document.createElement("dialog");d.id="lbgSalaryTrialDialog";d.style.cssText="width:min(720px,94vw);max-height:88vh;overflow:auto;border:1px solid #dab99f;border-radius:16px;padding:20px;color:#4d3529;background:#fffaf6";
    const add=(tag,t,parent=d)=>{const el=document.createElement(tag);if(t)el.textContent=t;parent.append(el);return el};
    add("h2","Tính lương – bản thử");
    const title=add("p",name+" · "+period);
    add("p","Chỉ dùng số liệu bảng kê đã kiểm tra. Chưa lưu dữ liệu, chưa khóa lương, chưa thanh toán. Các khoản khác nhập thủ công.");
    if(warnings)add("p","Cảnh báo nguồn: "+warnings);
    const grid=add("div");grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px";
    const inputs={};
    function field(k,label,value,step="1",readonly=false){
      const wrap=add("label",label,grid);wrap.style.cssText="display:grid;gap:4px;font-size:13px;font-weight:600";
      const el=add("input","",wrap);el.type="number";el.min="0";el.step=step;el.value=String(value);el.readOnly=readonly;el.style.cssText="width:100%;box-sizing:border-box;padding:8px;border:1px solid #d8c5b7;border-radius:7px";inputs[k]=el;return wrap;
    }
    const tw=add("label","Loại giáo viên",grid),type=add("select","",tw);for(const [key,label] of [["","Chọn loại"],["full","Cơ hữu"],["part","Thỉnh giảng"]]){const o=add("option",label,type);o.value=key}inputs.type=type;
    const config=[field("hsl","HSL","","0.01"),field("quota","Định mức",""),field("rate","Đơn giá tiết chính",""),field("bh","Bảo hiểm",496650),field("cd","Công đoàn",48000)];
    field("main","Tiết chính (từ bảng kê)",m,"1",true);field("assist","Tiết trợ (từ bảng kê)",a,"1",true);
    field("extra","Tiết lẻ (nhập riêng)",0);field("topic","Tổng số tiết chuyên đề",0);field("lead","Số lượt trưởng nhóm đã duyệt",0);
    field("supplies","Đồ dùng (đ)",0);field("gas1","Xăng mức 1 (lượt)",0);field("gas2","Xăng mức 2 (lượt)",0);field("gas3","Xăng mức 3 (lượt)",0);field("meal","Cơm (suất)",0);field("bonus","Khoản cộng khác (đ)",0);field("deduct","Khấu trừ khác (đ)",0);field("paid","Đã chuyển khoản (đ)","");
    const confirm=add("label","",d);confirm.style.display="block";confirm.style.marginTop="12px";const check=add("input","",confirm);check.type="checkbox";confirm.append(document.createTextNode(" Đã kiểm tra số liệu bảng kê và các khoản nhập tay"));
    const result=add("div");result.style.cssText="margin:14px 0;padding:12px;border:1px solid #e4c9b7;border-radius:10px;white-space:pre-line;font-variant-numeric:tabular-nums";
    const close=add("button","Đóng");close.type="button";close.className="btn outline";close.onclick=()=>d.close();
    function render(){
      if(!owner()){d.close();return}
      config.forEach(w=>{w.hidden=type.value!=="full";w.querySelector("input").disabled=type.value!=="full"});
      if(signature!==snapshot()){result.textContent="Nguồn đã thay đổi. Đóng và mở lại để lấy dữ liệu mới.";return}
      if(!type.value){result.textContent="Chọn loại giáo viên.";return}
      try{
        const r=calc(Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,e.value])));
        title.textContent=name+(r.missing?" (*)":"")+" · "+period;
        const rows=[["Tổng tiết chính quy đổi",r.periods+" tiết"],["Tiết chuyên đề",r.topic+" tiết"],["Tiết trưởng nhóm",r.lead+" tiết"],...(r.full?[["Định mức",r.quota+" tiết"],["Tiết vượt",r.over+" tiết"],["Lương cơ bản",fmt(r.base)]]:[]),["Tiền tiết chính"+(r.full?" vượt":""),fmt(r.mainPay)],["Tiền trợ",fmt(r.assistPay)],["Tiền lẻ",fmt(r.extraPay)],["Đồ dùng",fmt(r.supplies)],["Xăng",fmt(r.gas)],["Cơm",fmt(r.meal)],["Bổ sung",fmt(r.bonus)],["Tổng thu nhập",fmt(r.gross)],["Bảo hiểm",fmt(r.bh)],["Công đoàn",fmt(r.cd)],["Khấu trừ khác",fmt(r.deduct)],["Thực nhận (tạm tính)",fmt(r.net)]];
        if(r.missing)rows.push(["(*) Thiếu định mức",r.missing+" tiết"],["Gợi ý bù theo giá trị trợ + lẻ",r.possible+" tiết nguyên; còn thiếu "+r.stillMissing+" tiết"],["Giá trị dự kiến dùng để bù",fmt(r.used)+" (chưa khấu trừ)"],["Ghi chú","Chưa chốt lương cơ bản khi thiếu định mức; không tự điều chỉnh."]);
        if(inputs.paid.value!=="")rows.push(["Đã chuyển",fmt(r.paid)],[r.diff<0?"Dự kiến hoàn trả":r.diff>0?"Dự kiến nhận thêm":"Dự kiến đã thanh toán đủ",fmt(Math.abs(r.diff))]);else rows.push(["Quyết toán","Chưa nhập tiền đã chuyển"]);
        result.textContent=(check.checked?"Đã xác nhận dữ liệu đầu vào (bản thử)":"CHƯA XÁC NHẬN DỮ LIỆU")+"\n"+rows.map(([k,v])=>k+": "+v).join("\n");
      }catch(e){result.textContent=e.message}
    }
    d.addEventListener("input",render);d.addEventListener("change",render);d.addEventListener("close",()=>d.remove());document.body.append(d);d.showModal();render();
  }
  function mount(){
    if(!owner()||q("lbgSalaryTrialOpen"))return;
    const card=q("monthCardFixed"),anchor=q("month2Extras");if(!card||!anchor)return;
    const b=document.createElement("button");b.id="lbgSalaryTrialOpen";b.type="button";b.className="btn outline";b.textContent="Tính lương (BẢN THỬ)";b.style.marginTop="12px";b.onclick=open;anchor.insertAdjacentElement("afterend",b);
  }
  function sync(){if(!owner()){q("lbgSalaryTrialDialog")?.remove();q("lbgSalaryTrialOpen")?.remove();return}mount()}
  sync();document.addEventListener("lbg-access-ready",sync);document.addEventListener("lbg-patch-runtime-ready",sync);
  window.LBGAuth?.onLogout?.(()=>{q("lbgSalaryTrialDialog")?.remove();q("lbgSalaryTrialOpen")?.remove()});
}
install(calculate);
})();
