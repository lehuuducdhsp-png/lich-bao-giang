'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const ui=read('ui-redesign-v1.js'),brand=read('branding-runtime-v2.js');
const teacher=read('teacher-intelligence-v6.js'),weekly=read('weekly-stats-enhancement-v8.js');
const assist=read('assist-p-preview-position-hotfix-v1.js'),entry=read('index.html');
const loader=read('app-runtime-v1.js'),analysis=read('analysis-fix-v2.js'),bridge=read('teacher-fix-v2.js');
assert.match(entry,/lbg-performance-preview" content="20261106\.1"/);
assert.match(entry,/app-runtime-v1\.js\?v=20261127\.2/);
assert.match(entry,/teacher-fix-v2\.js\?v=20261129\.115/);
assert.match(loader,/ui-redesign-v1\.js\?v=20261106\.1/);
assert.match(loader,/branding-runtime-v2\.js\?v=20261106\.1/);
assert.match(bridge,/analysis-fix-v2\.js\?v=20261129\.115/);
assert.match(analysis,/teacher-intelligence-v6\.js\?v=20261127\.2/);
assert.match(analysis,/weekly-stats-enhancement-v8\.js\?v=20261122\.1/);
assert.match(ui,/structureChanged\(records\)/);
assert.match(ui,/target\.closest\?\.\('h2,h3'\)/);
assert.match(brand,/brandingDomChanged\(records\)/);
assert.match(brand,/lastLiveSignature/);
assert.doesNotMatch(teacher,/setInterval\(\(\)=>\{if\(!document\.hidden\)start\(\)\},3500\)/,'Không được quét toàn bộ giao diện mỗi 3,5 giây');
assert.match(teacher,/if\(q\('gaSuggestV6'\)&&q\('weeklyStatsV6'\)\)\{clearInterval\(timer\);return;\}/,'Tắt polling khi các thành phần đã sẵn sàng');
assert.match(weekly,/setInterval\(\(\)=>\{if\(!root\.document\?\.hidden\)tick\(\)\},4000\)/);
assert.match(assist,/reportObserver\?\.disconnect\(\)/);
assert.doesNotMatch(assist,/setInterval\(queue,900\)/);
assert.ok(!/lbg-performance-preview/.test(read('index-core.html')),'Không thay đổi lõi bài giảng');
console.log('PASS: hiệu năng TEST có cập nhật bằng sự kiện, chống vòng lặp DOM và giữ nguyên lõi Giáo án.');

// Maintenance decisions execute the actual function from the auth source.
const vm=require('node:vm'),auth=read('auth-core-v2.js');
new vm.Script(auth);
const decisionSource=auth.match(/function maintenanceDecision\(data,error\)\{[^\n]+\}/)?.[0];
assert.ok(decisionSource,'maintenance status validator missing');
const decision=vm.runInNewContext('('+decisionSource+')');
for(const [data,error,expected] of [
 [{enabled:false,is_owner:false},null,'allowed'],
 [{enabled:false,is_owner:true},null,'allowed'],
 [{enabled:true,is_owner:false},null,'blocked'],
 [{enabled:true,is_owner:true},null,'allowed'],
 [null,null,'unknown'],
 [{enabled:true},null,'unknown'],
 [{enabled:'false',is_owner:true},null,'unknown'],
 [{enabled:false,is_owner:true},{message:'offline'},'unknown']
])assert.equal(decision(data,error),expected);
assert.ok(auth.indexOf('const maintenance=await readMaintenance()')<auth.indexOf('const profile=await profileFor(session)'));
assert.match(auth,/rpc\('lbg_set_maintenance',\{p_enabled:next\}\)/);
assert.match(auth,/maintenanceStatus\?\.is_owner!==true/);
assert.match(auth,/setInterval\(\(\)=>\{if\(!document\.hidden\)refreshMaintenance\(\)\},30000\)/);
assert.match(analysis,/auth-core-v2\.js\?v=20261129\.115/);
console.log('PASS: 8 maintenance decision cases, server status before profile, owner toggle, polling and cache chain');

require('./mobile-auth-recovery-117.test.cjs');

require('./mobile-history-memory-117.test.cjs');
