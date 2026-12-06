import {heading,table} from '../shared/forms.js';

export function overduePanel(items, staff=false, onConfirm=null){
 const panel=document.createElement('section');
 panel.className='panel';
 heading(panel,'Sách quá hạn chưa trả');
 const money=value=>Number(value).toLocaleString('vi-VN')+' đ';
 const rows=items.map(item=>({...item, due:item.due_date.split('-').reverse().join('/'),
  state:'Quá hạn '+item.overdue_days+' ngày',fee:money(item.accrued_fee)}));
 table(panel,rows,[...(staff?[['ho_ten','Độc giả']]:[]),['ma_ban_sach','Mã bản'],['ten_sach','Tên sách'],['due','Hạn trả'],
  ['state','Trạng thái',()=>'loan-overdue'],['fee','Phí tạm tính']]);
 if(staff && onConfirm){
  const tableElement=panel.querySelector('table');
  const header=document.createElement('th');header.textContent='Thao tác';tableElement.querySelector('thead tr').append(header);
  tableElement.querySelectorAll('tbody tr').forEach((tr,index)=>{
   const cell=document.createElement('td'),button=document.createElement('button');
   button.type='button';button.className='btn outline';button.textContent='Xác nhận phí';
   button.disabled=Number(items[index].accrued_fee)<=0;
   button.addEventListener('click',async()=>{button.disabled=true;try{await onConfirm(items[index]);}finally{button.disabled=false;}});
   cell.append(button);tr.append(cell);
  });
 }
 const total=document.createElement('p');
 total.textContent='Tổng phí quá hạn tạm tính: '+money(items.reduce((sum,item)=>sum+Number(item.accrued_fee),0))+'.';
 panel.append(total);
 if(!staff){
  const notice=document.createElement('p');notice.className='fine-pending-note';
  notice.textContent='Đây là phí tạm tính và có thể tăng cho đến khi bạn trả sách. Thủ thư có thể xác nhận khoản đã phát sinh trước khi bạn trả sách; khi đó khoản này sẽ được cộng vào tổng nợ bên dưới.';
  panel.append(notice);
 }
 return panel;
}
