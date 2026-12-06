import {esc} from '../shared/forms.js';

export function groupReceipts(rows){
 const groups=new Map();
 for(const row of rows){
  const id=String(row.request_id);
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(row);
 }
 return [...groups.values()];
}

export function receiptForm(rows,review,dateText){
 const form=document.createElement('form');
 form.className='receipt-copy-form';
 form.innerHTML='<label><input type="checkbox" data-all> '+(review?'Chọn tất cả bản đủ điều kiện duyệt':'Chọn tất cả bản đang mượn')+'</label>';
 const entries=[];
 for(const row of rows){
  const line=document.createElement('fieldset');
  const code=esc(row.ma_ban_sach);
  const selectable=row.status==='borrowed' && (!review || row.pending_renewal);
  const name=esc(row.ten_sach);
  line.innerHTML='<legend>'+name+' · '+code+'</legend>';
  if(!review){
   const link=document.createElement('button');link.type='button';link.className='manage-table-action';
   link.dataset.item=String(row.loan_item_id);link.textContent='Chi tiết bản sách';line.append(link);
  }
  if(!selectable){
   line.append(document.createTextNode(row.status==='lost'?'Đã ghi nhận mất':row.status==='damaged'?'Đã ghi nhận hỏng':'Đã trả'));
   form.append(line);continue;
  }
  const reason=review && row.renewal_reason;
  line.innerHTML+=`<label><input type="checkbox" data-pick aria-label="Chọn ${code}"> Chọn bản này</label>
   <span>Hạn trả: ${esc(dateText(row.due_date))}</span>
   ${review?`<span>Đã gia hạn: ${Number(row.renewal_count)} lần · ${reason?esc(reason):'Hạn nếu duyệt: '+esc(dateText(row.proposed_due))}</span>`:''}
   <label>${review?'Quyết định':'Tình trạng khi trả'} <select disabled>
   ${review?`${reason?'':'<option value="approve">Duyệt gia hạn</option>'}<option value="reject">Từ chối gia hạn</option>`:
   '<option value="overdue">Bình thường</option><option value="repair">Hỏng có thể sửa</option><option value="damaged">Hỏng không thể phục hồi</option><option value="lost">Mất sách</option>'}</select></label>`;
  if(!review)line.insertAdjacentHTML('beforeend','<div data-repair hidden><label>Chi phí sửa <input type="number" min="0" step="1" required disabled></label><label>Căn cứ sửa chữa <input maxlength="1000" required disabled></label></div>');
  form.append(line);
  entries.push({row,line,reason,box:line.querySelector('[data-pick]'),choice:line.querySelector('select')});
 }
 const all=form.querySelector('[data-all]');
 const submit=document.createElement('button');submit.type='submit';submit.className='manage-button manage-primary';form.append(submit);
 function sync(){
  const available=entries.filter(e=>!e.reason);
  const chosen=entries.filter(e=>e.box.checked);
  all.checked=available.length>0 && available.every(e=>e.box.checked);
  all.indeterminate=!all.checked && available.some(e=>e.box.checked);
  all.disabled=!available.length;submit.disabled=!chosen.length;
  submit.textContent=(review?'Xác nhận quyết định':'Ghi nhận trả')+' ('+chosen.length+' cuốn)';
  for(const {line,box,choice} of entries){
   choice.disabled=!box.checked;
   const repair=line.querySelector('[data-repair]');
   if(repair){
    repair.hidden=!box.checked || choice.value!=='repair';
    for(const input of repair.querySelectorAll('input'))input.disabled=repair.hidden;
   }
  }
 }
 form.onchange=event=>{
  if(event.target===all)for(const entry of entries)if(!entry.reason)entry.box.checked=all.checked;
  sync();
 };
 sync();
 function selected(){
  return entries.filter(e=>e.box.checked).map(({row,line,choice})=>{
   const item={item_id:row.loan_item_id};
   if(review)return {...item,renewal_id:row.pending_renewal,approve:choice.value==='approve'};
   item.violation=choice.value;
   if(choice.value==='repair'){
    const [cost,note]=line.querySelectorAll('[data-repair] input');
    item.repair_cost=Number(cost.value);item.repair_evidence=note.value.trim();
   }
   return item;
  });
 }
 return {form,selected};
}
