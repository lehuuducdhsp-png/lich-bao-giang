'use strict';
(function(){
  const selected=new Map();let reports=[],previewIndex=0,ready=false,selectionSyncQueued=false,analyzing=false;
  const q=id=>document.getElementById(id),t=v=>String(v??'').trim(),h=v=>typeof esc==='function'?esc(v):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot',"'":'&#39;'}[c]));
  const key=v=>t(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/Đ/g,'D').replace(/đ/g,'d').toUpperCase().replace(/\s+/g,' ');
  const yieldUi=()=>new Promise(resolve=>{if(document.hidden||typeof requestAnimationFrame!=='function')setTimeout(resolve,0);else requestAnimationFrame(()=>resolve())});

  function css(){if(q('multiV5Css'))return;const s=document.createElement('style');s.id='multiV5Css';s.textContent=`.lbg-multi{position:relative;width:100%}.lbg-multi-btn{width:100%;min-height:43px;padding:10px 12px;border:1px solid #dbe6eb;border-radius:11px;background:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:left;cursor:pointer}.lbg-multi-btn span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lbg-multi-btn:disabled{opacity:.55}.lbg-multi-panel{position:absolute;z-index:60;left:0;right:0;top:calc(100% + 6px);background:#fff;border:1px solid #cbd5e1;border-radius:14px;box-shadow:0 18px 48px rgba(15,23,42,.2);padding:11px;display:none}.lbg-multi.open .lbg-multi-panel{display:block}.lbg-multi-search{width:100%;padding:9px 10px;border:1px solid #dbe6eb;border-radius:10px;margin-bottom:8px}.lbg-multi-actions{display:flex;gap:7px;margin-bottom:8px}.lbg-multi-list{max-height:310px;overflow:auto;border-top:1px solid #eef2f7;padding-top:5px}.lbg-teacher-option{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:8px 6px;border-radius:9px;cursor:pointer}.lbg-teacher-option:hover{background:#f0fdfa}.lbg-teacher-option small{color:#64748b}.lbg-export-options{display:none;margin-top:10px;padding:11px 13px;border:1px solid #dbe6eb;border-radius:12px;background:#f8fafc}.lbg-export-options.show{display:flex;gap:18px;align-items:center;flex-wrap:wrap}.lbg-export-options label{display:flex!important;grid-template-columns:none!important;align-items:center;gap:6px!important}.lbg-preview-picker{display:none;align-items:center;gap:8px}.lbg-preview-picker.show{display:flex}.lbg-preview-picker select{padding:8px 10px;border:1px solid #dbe6eb;border-radius:10px;background:#fff;max-width:340px}.lbg-multi-table{margin-top:12px}.lbg-multi-table td,.lbg-multi-table th{white-space:normal}@media(max-width:950px){.lbg-multi-panel{position:fixed;left:14px;right:14px;top:90px;max-height:calc(100vh - 120px)}}@media(max-width:620px){.lbg-export-options.show{display:grid;gap:8px}.lbg-preview-picker.show{display:grid;width:100%}.lbg-preview-picker select{max-width:none;width:100%}}`;document.head.appendChild(s);}
  function teacherList(){try{const ws=wb?.getWorksheet(q('week')?.value);return ws&&window.teachers?(window.teachers(ws)||[]):[]}catch{return []}}
  function drawOptions(){const box=q('multiTeacherList');if(!box)return;const all=teacherList(),search=key(q('multiTeacherSearch')?.value||'');const list=all.filter(x=>!search||key(`${x.name} ${x.code}`).includes(search));box.innerHTML=list.length?list.map(x=>`<label class="lbg-teacher-option"><input type="checkbox" value="${h(x.code)}" ${selected.has(x.code)?'checked':''}><span>${h(x.name)} — <b>${h(x.code)}</b></span><small>${Number(x.expected)||0} tiết</small></label>`).join(''):'<div class="empty">Không tìm thấy giáo viên.</div>';box.querySelectorAll('input').forEach(i=>i.onchange=()=>{const x=all.find(v=>v.code===i.value);if(i.checked&&x)selected.set(x.code,x);else selected.delete(i.value);queueSelectionSync();});}
  function sync(){const s=q('teacher'),first=[...selected.values()][0];if(!s)return;const next=first?.code||'';if(s.value===next)return;s.value=next;s.dispatchEvent(new Event('change',{bubbles:true}));}
  function status(){const b=q('multiTeacherButton'),all=teacherList(),list=[...selected.values()];if(!b)return;b.disabled=!all.length;const label=!all.length?'Chọn tuần trước':!list.length?'Chọn một hoặc nhiều giáo viên…':list.length===1?`${list[0].name} — ${list[0].code}`:`Đã chọn ${list.length} giáo viên`;if(b.firstElementChild.textContent!==label)b.firstElementChild.textContent=label;q('analyze').disabled=analyzing||!list.length;q('compare').disabled=list.length!==1||versions.length<2;q('compare').title=list.length>1?'So sánh chỉ hỗ trợ một giáo viên mỗi lần.':'';q('export').disabled=true;const exportLabel=list.length>1?`⇩ Xuất Excel (${list.length} GV)`:'⇩ Xuất Excel';if(q('export').textContent!==exportLabel)q('export').textContent=exportLabel;q('multiExportOptions')?.classList.toggle('show',list.length>1);}
  function finishSelectionSync(){selectionSyncQueued=false;sync();status();document.dispatchEvent(new CustomEvent('lbg-multi-selection-change',{detail:{count:selected.size,codes:[...selected.keys()]}}));}
  function queueSelectionSync(){if(selectionSyncQueued)return;selectionSyncQueued=true;if(typeof requestAnimationFrame==='function')requestAnimationFrame(finishSelectionSync);else setTimeout(finishSelectionSync,0)}
  function ui(){const s=q('teacher');if(!s||q('multiTeacherBox'))return;s.style.display='none';const label=s.closest('label')||s.parentElement,box=document.createElement('div');box.id='multiTeacherBox';box.className='lbg-multi';box.innerHTML=`<button type="button" class="lbg-multi-btn" id="multiTeacherButton" disabled><span>Chọn tuần trước</span><span>▾</span></button><div class="lbg-multi-panel" id="multiTeacherPanel"><input class="lbg-multi-search" id="multiTeacherSearch" placeholder="Tìm tên hoặc mã giáo viên…"><div class="lbg-multi-actions"><button type="button" class="btn outline mini" id="multiSelectAll">Chọn tất cả</button><button type="button" class="btn outline mini" id="multiClearAll">Bỏ chọn</button></div><div class="lbg-multi-list" id="multiTeacherList"></div></div>`;label.appendChild(box);q('multiTeacherButton').onclick=e=>{e.stopPropagation();box.classList.toggle('open')};q('multiTeacherPanel').onclick=e=>e.stopPropagation();document.addEventListener('click',()=>box.classList.remove('open'));q('multiTeacherSearch').oninput=drawOptions;q('multiSelectAll').onclick=()=>{teacherList().forEach(x=>selected.set(x.code,x));drawOptions();finishSelectionSync()};q('multiClearAll').onclick=()=>{selected.clear();drawOptions();finishSelectionSync()};new MutationObserver(()=>{const valid=new Set(teacherList().map(x=>x.code));[...selected.keys()].forEach(c=>{if(!valid.has(c))selected.delete(c)});drawOptions();status()}).observe(s,{childList:true,subtree:true,attributes:true});q('week')?.addEventListener('change',()=>{selected.clear();setTimeout(()=>{drawOptions();finishSelectionSync()},80)});const controls=q('analyze')?.closest('.controls');if(controls&&!q('multiExportOptions')){const o=document.createElement('div');o.id='multiExportOptions';o.className='lbg-export-options';o.innerHTML='<strong>Cách xuất nhiều giáo viên:</strong><label><input type="radio" name="multiExportMode" value="workbook" checked> A — Một file Excel chung, mỗi giáo viên một sheet</label><label><input type="radio" name="multiExportMode" value="zip"> B — Một file ZIP, mỗi giáo viên một file Excel riêng</label>';controls.insertAdjacentElement('afterend',o)}drawOptions();status();}
  function picker(){const card=q('previewCard');if(!card)return;let p=q('multiPreviewPicker');if(!p){p=document.createElement('div');p.id='multiPreviewPicker';p.className='lbg-preview-picker';p.innerHTML='<b>Xem giáo viên:</b><select id="multiPreviewSelect"></select>';card.querySelector('.head')?.appendChild(p);q('multiPreviewSelect').onchange=e=>show(Number(e.target.value)||0)}p.classList.toggle('show',reports.length>1);const s=q('multiPreviewSelect');if(s){s.innerHTML=reports.map((r,i)=>`<option value="${i}">${h(r.teacherName)} — ${h(r.code)} (${r.total} tiết)</option>`).join('');s.value=String(previewIndex)}}
  function summary(){if(reports.length<2)return;const total=reports.reduce((a,r)=>a+r.total,0),schools=new Set(reports.flatMap(r=>r.entries.map(e=>key(e.school)).filter(Boolean)));q('summary').innerHTML=`<div class="sumgrid"><div class="sum"><b>${reports.length}</b><span>Giáo viên đã chọn</span></div><div class="sum"><b>${total}</b><span>Tổng số ô tiết</span></div><div class="sum"><b>${schools.size}</b><span>Số trường</span></div><div class="sum"><b>${h(q('week')?.value||'—')}</b><span>Sheet TKB</span></div></div><div class="wrap lbg-multi-table"><table><thead><tr><th>STT</th><th>Giáo viên</th><th>Mã</th><th>Tổng tiết</th><th>Cảnh báo</th></tr></thead><tbody>${reports.map((r,i)=>`<tr><td>${i+1}</td><td>${h(r.teacherName)}</td><td>${h(r.code)}</td><td><b>${r.total}</b></td><td>${r.warnings.length?`${r.warnings.length} nội dung cần xem`:'Không'}</td></tr>`).join('')}</tbody></table></div>`;const n=reports.reduce((a,r)=>a+r.warnings.length,0);q('warnings').innerHTML=n?`<div class="alert warn"><b>Đã kiểm tra ${reports.length} giáo viên:</b> có ${n} cảnh báo từ dữ liệu nguồn. Chọn từng giáo viên ở phần xem trước để kiểm tra.</div>`:'<div class="alert ok">Không phát hiện dữ liệu thiếu ở các giáo viên đã chọn.</div>'}
  function show(i){if(!reports.length)return;previewIndex=Math.max(0,Math.min(i,reports.length-1));result=reports[previewIndex];render(result);summary();picker();const save=q('saveSheets');if(save&&reports.length>1){save.textContent='☁ Lưu GV đang xem vào Google Sheets';save.title='Google Sheets lưu riêng giáo viên đang xem.'}}
  function analyze(){
    const b=q('analyze');if(!b)return;
    b.onclick=async()=>{
      if(analyzing)return;
      const list=[...selected.values()].map(x=>({...x})),book=wb,week=q('week')?.value,ws=book?.getWorksheet(week),codes=list.map(x=>x.code);
      if(!list.length)return toast('Hãy chọn ít nhất một giáo viên.');
      if(!ws)return toast('Không tìm thấy sheet tuần đã chọn.');
      const current=()=>wb===book&&q('week')?.value===week&&selected.size===codes.length&&[...selected.keys()].every((code,i)=>code===codes[i]);
      analyzing=true;
      const old=b.textContent;
      b.disabled=true;b.textContent=`Đang kiểm tra 0/${list.length} giáo viên…`;q('export').disabled=true;
      q('summary').innerHTML='<div class="empty">Đang đọc và đối chiếu thời khóa biểu…</div>';
      try{
        const next=[];
        reports=[];
        for(let i=0;i<list.length;i++){
          const x=list[i];b.textContent=`Đang kiểm tra ${i+1}/${list.length}: ${x.name||x.code}`;
          await yieldUi(); // one paint opportunity per teacher, not two consecutive waits
          if(!current())return;
          next.push(analyzeNow(ws,x.code,x.name));
        }
        if(!current())return;
        reports=next;previewIndex=0;show(0);
        q('export').disabled=!reports.some(r=>r.total>0);q('export').textContent=list.length>1?`⇩ Xuất Excel (${list.length} GV)`:'⇩ Xuất Excel';
        toast(`Đã kiểm tra ${list.length} giáo viên, tổng ${reports.reduce((a,r)=>a+r.total,0)} tiết.`);
        setTimeout(()=>{if(current())q('previewCard')?.scrollIntoView({behavior:'smooth',block:'start'})},100);
      }catch(e){
        console.error(e);
        if(current()){
          reports=[];result=null;q('summary').innerHTML=`<div class="alert warn"><b>Không kiểm tra được lịch:</b> ${h(e?.message||String(e))}</div>`;q('previewCard').hidden=true;q('detailCard').hidden=true;q('export').disabled=true;
        }
      }finally{
        analyzing=false;b.textContent=old;b.disabled=!selected.size;
        if(!current()){
          reports=[];result=null;q('export').disabled=true;
          q('previewCard').hidden=true;q('detailCard').hidden=true;
          q('summary').innerHTML='<div class="empty">Đã thay đổi tuần hoặc giáo viên. Hãy bấm Kiểm tra để tạo lịch mới.</div>';
        }
      }
    }
  }
  // The document capture handler in report-engine-v4 handles Excel and ZIP.
  // Do not bypass class reconciliation while that module is loading.
  function exportFiles(){
    const b=q('export');if(b)b.onclick=()=>window.toast?.('Hãy chờ tải bộ xuất Excel rồi thử lại.');
  }
  function refreshBindings(){analyze();exportFiles();const save=q('saveSheets');if(save&&reports.length>1){save.textContent='☁ Lưu GV đang xem vào Google Sheets';save.title='Google Sheets lưu riêng giáo viên đang xem.'}}
  function init(){if(ready)return;ready=true;css();ui();picker();refreshBindings();document.addEventListener('lbg-tkb-parser-v2-ready',refreshBindings);document.addEventListener('lbg-atomic-teaching-v1-ready',refreshBindings);document.addEventListener('lbg-runtime-ready',refreshBindings);setTimeout(refreshBindings,600);setTimeout(refreshBindings,2200)}
  (function wait(){if(typeof analyzeNow==='function'&&typeof ExcelJS!=='undefined'&&q('teacher')&&q('analyze'))init();else setTimeout(wait,120)})();
})();
