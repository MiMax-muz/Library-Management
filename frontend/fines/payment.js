import {table,heading} from '../shared/forms.js';

const money=n=>Number(n).toLocaleString('vi-VN')+' đ';
export function paymentView(host,rows,overdue){
 const summary=document.createElement('section'), history=document.createElement('section'), content=document.createElement('section');
 const ledger=document.createElement('div');ledger.className='fine-ledger';ledger.append(summary,content,history);host.append(ledger);

  const recordedIds=new Set(rows.filter(row=>!row.paid_through).map(row=>String(row.loan_item_id)));
  const estimated=overdue.filter(item=>!recordedIds.has(String(item.loan_item_id)) && Number(item.accrued_fee)>0)
   .map(item=>({...item,total:Number(item.accrued_fee)}));
  const due=[...rows.filter(r=>!r.payment_id && Number(r.total)>0),...estimated];
  const paid=rows.filter(r=>r.payment_id);
  const sum=(items,key)=>items.reduce((n,r)=>n+Number(r[key]),0);
  heading(summary,'Tình hình thanh toán');
  table(summary,[{total:money(sum(rows,'total')+sum(estimated,'total')),paid:money(sum(paid,'paid_amount')),due:money(sum(due,'total'))}],[['total','Tổng tiền phạt'],['paid','Đã thanh toán'],['due',estimated.length?'Còn phải nộp (gồm phí tạm tính)':'Còn phải nộp']]);

   heading(history,'Lịch sử thanh toán');
   table(history,paid.map(r=>({...r,date:new Date(r.paid_at.replace(' ','T')+'Z').toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}),amount:money(r.paid_amount),via:r.method==='transfer'?'Chuyển khoản':'Tiền mặt'})),[['date','Ngày thanh toán'],['ten_sach','Tên sách'],['amount','Số tiền'],['via','Hình thức thanh toán']]);
  heading(content,'Các sách cần thanh toán tiền phạt');
  table(content,due.map(r=>({...r,amount:money(r.total),status:r.fine_id?'Thanh toán tại quầy':'Tạm tính · Chờ trả sách'})),[['ma_ban_sach','Mã bản'],['ten_sach','Tên sách'],['amount','Tiền phạt'],['status','Trạng thái thanh toán']]);
  const total=document.createElement('p');total.className='fine-total';
  total.textContent='Tổng cộng '+money(sum(due,'total'));content.append(total);
}
