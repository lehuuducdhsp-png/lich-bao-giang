'use strict';
const assert=require('node:assert/strict');
const {parsePayrollWorkbook,calculate}=require('./salary-trial-v1.js');
function fixture(){
 const sheet=(name,data,merges=[])=>({name,rowCount:data.length,columnCount:Math.max(...data.map(a=>a.length)),getCell(r,c){const addr=r+":"+c;const master=merges.find(a=>a[0]===r&&c>a[1]&&c<=a[2]);return {address:addr,isMerged:!!master,master:{address:master?r+":"+master[1]:addr},value:data[r-1]?.[(master?master[1]:c)-1]??null}}});
 const t=[["Trung tâm"],["BẢNG TỔNG HỢP KÊ TIẾT DẠY THÁNG 11 NH 2026-2027"],["STT","Tên GV","TUẦN 1",null,"TUẦN 2",null,"TUẦN 3",null,"TUẦN 4",null,"30T11",null,"KNS \nTIỂU HỌC",null,"KNS\n THCS",null,"Trưởng nhóm","CĐ\n-Hỗ trợ","HH-CĐ 2T","HT Cơm trưa","Ghi Chú"],[null,null,"Giảng chính","Trợ giảng","Giảng chính","Trợ giảng","Giảng chính","Trợ giảng","Giảng chính","Trợ giảng","Giảng chính","Trợ giảng","Giảng chính","Trợ giảng","Giảng chính","Trợ giảng"],[1,"GV mẫu A",10,4,11,4,8,4,12,7,2,1,{formula:"C5+E5+G5+I5+K5",result:43},{sharedFormula:"N4",result:20},null,null,null,1],[2,"GV mẫu B",10,4,17,3,8,4,7,3,0,0,37,14,5,0,2,null,null,1,"Chưa gởi bảng kê"]];
 const s=[["STT","TÊN GV","02T11","09T11","23T11","TỔNG"],[1,"GV mẫu A",20000,null,25000,{formula:"C2+E2",result:45000}],[2,"GV mẫu B",null,null,null,60000]];
 const g=[["STT","Tên GV","Từ 10-18km/\n(Tiết lẽ)","Từ 18-25km\n(Số buổi)","Từ 25-40km\n(Số buổi)","Hỗ trợ tiết lẻ\n20K"],[],[1,"GV mẫu A",6,1,null,20],[2,"GV mẫu B",3,9,2,14]];
 const p=[["CHI PHÍ QUÀ VÀ ĐỒ DÙNG CHUYÊN ĐỀ THÁNG 11\nNăm học 2026-2027"],["STT","TÊN ĐƠN VỊ","THỜI GIAN","TÊN CĐ","Nội dung hỗ trợ","Số tiền","Người nhận","Ghi chú"],[1,"Trường mẫu","26/10/2026","Chuyên đề mẫu","Đồ dùng",523000,"Mẫu","Chưa tt","Nhận BS"]];
 const build=()=>({worksheets:[sheet("Tiết dạy",t,[[3,3,4],[3,5,6],[3,7,8],[3,9,10],[3,11,12],[3,13,14],[3,15,16]]),sheet("Đồ dùng",s),sheet("Xăng xe",g),sheet("Chi phí",p)]});
 return {t,s,g,p,build};
}
const f=fixture();const result=parsePayrollWorkbook(f.build(),'11/2026');
assert.equal(result.rows[0].fields.main,43);
assert.equal(result.rows[0].fields.assist,20);
assert.equal(result.rows[1].fields.main,42);
assert.equal(result.rows[0].fields.supplies,45000);
assert.equal(result.rows[0].fields.extra,20);
assert.equal(result.rows[0].flags.topicSupport,1);
assert.equal('topic' in result.rows[0].fields,false);
assert.throws(()=>parsePayrollWorkbook(f.build(),'12/2026'));
const z=fixture();z.t[4][12]={formula:'C5+E5'};assert.equal('main' in parsePayrollWorkbook(z.build(),'11/2026').rows[0].fields,false);
console.log('Payroll import regression passed');
