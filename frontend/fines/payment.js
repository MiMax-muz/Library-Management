import {table,heading} from '../shared/forms.js';

const money=value=>Number(value).toLocaleString('vi-VN')+' đ';
const violations={
 overdue:'Quá hạn trả sách',
 lost:'Làm mất sách',
 damaged:'Làm hỏng sách không thể phục hồi',
 repair:'Làm hỏng sách cần sửa chữa'
};
const recordedAt=value=>{
 const date=new Date(String(value||'').replace(' ','T')+'Z');
 return Number.isNaN(date.getTime())?'Chưa rõ':new Intl.DateTimeFormat('vi-VN',{
  timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 }).format(date);
};
const violationText=row=>{
 const parts=[violations[row.violation]||'Vi phạm khác'];
 try{
  const calculation=typeof row.calculation_json==='string'?JSON.parse(row.calculation_json):row.calculation_json;
  const days=Number(calculation?.days);
  if(Number.isInteger(days)&&days>0)parts.push(`Quá hạn ${days} ngày`);
 }catch{}
 if(typeof row.evidence==='string'&&row.evidence.trim())parts.push(`Căn cứ: ${row.evidence.trim()}`);
 return parts.join(' · ');
};

export function paymentView(host,rows){
 const unpaid=rows.filter(row=>!row.payment_id && Number(row.total)>0);
 const total=unpaid.reduce((amount,row)=>amount+Number(row.total),0);
 const ledger=document.createElement('div');ledger.className='fine-ledger';host.append(ledger);

 const summary=document.createElement('section');ledger.append(summary);
 heading(summary,'Tình hình vi phạm');
 table(summary,[{count:unpaid.length,amount:money(total)}],[['count','Số khoản vi phạm chưa thanh toán'],['amount','Số tiền cần nộp tại quầy']]);
 const instruction=document.createElement('p');instruction.className='fine-counter-note';
 instruction.textContent=total>0
  ? 'Vui lòng đến quầy thủ thư để thanh toán. Sau khi thủ thư ghi nhận đã thu, bạn có thể làm thủ tục trả sách hoặc đề nghị gia hạn theo chính sách thư viện.'
  : 'Bạn không có khoản phạt đã xác nhận cần thanh toán.';
 summary.append(instruction);

 if(!unpaid.length)return;
 const details=document.createElement('section');ledger.append(details);
 heading(details,'Chi tiết vi phạm chưa thanh toán');
 table(details,unpaid.map(row=>({
  violation:violationText(row),
  book:`${row.ten_sach||'Chưa rõ tên sách'} · ${row.ma_ban_sach||'Chưa rõ mã bản'}`,
  amount:money(row.total),
  recorded:recordedAt(row.created_at)
 })),[
  ['violation','Nội dung vi phạm'],
  ['book','Sách liên quan'],
  ['amount','Số tiền phạt'],
  ['recorded','Thời điểm ghi nhận (giờ Việt Nam)']
 ]);
}
