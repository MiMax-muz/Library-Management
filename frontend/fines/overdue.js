import {heading,table} from '../shared/forms.js';

export function overduePanel(items, staff=false){
 const panel=document.createElement('section');
 panel.className='panel';
 heading(panel,'Sách quá hạn chưa trả');
 const money=value=>Number(value).toLocaleString('vi-VN')+' đ';
 const rows=items.map(item=>({...item, due:item.due_date.split('-').reverse().join('/'),
  state:'Quá hạn '+item.overdue_days+' ngày',fee:money(item.accrued_fee)}));
 table(panel,rows,[...(staff?[['ho_ten','Độc giả']]:[]),['ma_ban_sach','Mã bản'],['ten_sach','Tên sách'],['due','Hạn trả'],
  ['state','Trạng thái',()=>'loan-overdue'],['fee','Phí tạm tính']]);
 const total=document.createElement('p');
 total.textContent='Tổng phí quá hạn tạm tính: '+money(items.reduce((sum,item)=>sum+Number(item.accrued_fee),0))+'.';
 panel.append(total);
 return panel;
}
