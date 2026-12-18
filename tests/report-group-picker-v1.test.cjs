'use strict';
const fs=require('fs');
const vm=require('vm');
const assert=require('assert');

global.window={};
global.document={
  readyState:'loading',
  addEventListener(){},
  getElementById(){return null},
  querySelectorAll(){return[]},
  documentElement:{dataset:{}},
  head:{appendChild(){}},
  body:{}
};
global.MutationObserver=function(){};
global.requestAnimationFrame=fn=>fn();
global.Event=function(){};

const source=fs.readFileSync('report-group-picker-v1.js','utf8');
vm.runInThisContext(source,{filename:'report-group-picker-v1.js'});

const api=window.LBGReportGroupPickerV1;
assert.ok(api&&typeof api.groupCodes==='function','Phải xuất helper groupCodes');
assert.strictEqual(api.normCode(' tâm '),'TÂM','Mã GV phải được chuẩn hóa chữ hoa và bỏ khoảng trắng');
assert.ok(source.includes("rpc('report_picker_groups')"),'Bộ chọn khối/nhóm phải dùng RPC riêng cho phạm vi báo giảng');
assert.ok(!source.includes("rpc('my_group_dashboard')"),'Không được dùng dashboard quản trị để xác định nhóm trong bộ chọn báo giảng');

const group={
  id:'khoi-1',name:'Khối 1',members:[
    {teacher_code:'TÂM'},
    {teacher_code:'lợi'},
    {teacher_code:' TÂM '},
    {teacher_code:''},
    {},
    {teacher_code:'ĐỨC'}
  ]
};

assert.deepStrictEqual(api.groupCodes(group),['TÂM','LỢI','ĐỨC'],'Không lọc quyền thì phải lấy mã hợp lệ, duy nhất, đúng thứ tự');
assert.deepStrictEqual(api.groupCodes(group,new Set(['TÂM','ĐỨC'])),['TÂM','ĐỨC'],'Phải chỉ chọn mã đang có trong tuần/phạm vi quyền');
assert.deepStrictEqual(api.groupCodes(group,new Set(['THANH'])),[],'Không được chọn giáo viên ngoài phạm vi khả dụng');
assert.deepStrictEqual(api.groupCodes({members:[{code:'GVX'}]},new Set(['GVX'])),['GVX'],'Cho phép fallback code khi dữ liệu nhóm dùng thuộc tính code');

const migration=fs.readFileSync('supabase/migrations/20260907190000_report_picker_global_specialist_groups.sql','utf8');
assert.ok(/create or replace function public\.report_picker_groups\(\)/i.test(migration),'Migration phải tạo RPC report_picker_groups');
assert.ok(/can_review_all_reports/i.test(migration),'RPC phải nhận biết quyền Trưởng ban chuyên môn');
assert.ok(/manager_can_review_all_reports/i.test(migration),'RPC phải đồng bộ quyền Quản lý được cấp xem toàn bộ báo giảng');
assert.ok(/or public\.can_view_teacher_group\(g\.id,v_uid\)/i.test(migration),'Tài khoản thường vẫn phải bị giới hạn theo nhóm được xem');
assert.ok(!/create or replace function public\.can_view_teacher_group/i.test(migration),'Không được nới quyền quản lý nhóm chỉ để phục vụ bộ chọn báo giảng');

console.log('OK report group picker: nhóm toàn hệ thống cho quyền báo giảng, quản trị vẫn giữ phạm vi');

// #125: the real picker must not rewrite its options after every DOM mutation.
// Simulate its own childList mutation and unrelated report rendering.
{
  let observer,writes=0,html='',label={},frames=[];
  const controls={classList:{contains:()=>true,add(){}}};
  const select={value:'',disabled:true,get innerHTML(){return html},set innerHTML(v){html=v;writes++;observer?.([])}};
  const elements={lbgReportGroupPicker:select,lbgReportGroupPickerCss:{},analyze:{closest:()=>controls}};
  const ctx={window:{addEventListener(){}},document:{readyState:'loading',getElementById:id=>id==='lbgReportGroupPickerLabel'?label:elements[id],addEventListener(){},body:{}},requestAnimationFrame:fn=>frames.push(fn),MutationObserver:class{constructor(fn){observer=fn}observe(){}disconnect(){}},clearTimeout(){}};
  const exposed=source.replace(/\}\)\(\);\s*$/,'window.test={bind,renderOptions,setGroups:v=>{groups=v}};})();');
  vm.runInNewContext(exposed,ctx);const test=ctx.window.test;test.bind();
  test.renderOptions();test.renderOptions();assert.strictEqual(writes,1);assert.strictEqual(frames.length,0);
  test.setGroups([{id:'1',name:'Nhóm A',members:[]}]);test.renderOptions();assert.strictEqual(writes,2);
  select.value='1';for(let i=0;i<100;i++){observer([]);test.renderOptions()}
  assert.strictEqual(writes,2,'unchanged groups must not mutate DOM');assert.strictEqual(frames.length,0,'unrelated mutations must not enqueue UI rebuild');assert.strictEqual(select.value,'1');
  label=null;observer([]);observer([]);assert.strictEqual(frames.length,1,'missing UI must only queue one repair');
  console.log('OK picker idle: no option rewrite / animation-frame loop, selection preserved, targeted repair');
}
