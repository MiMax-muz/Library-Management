import {currentUser} from '../shared/session.js';
import {request} from '../shared/api.js';
import {heading,table,button} from '../shared/forms.js';
import {link,paragraph} from '../shared/actions.js';

function prefix(){
 return 'unilib.borrow.'+currentUser().tai_khoan_id+'.';
}
export function addToCart(book,copy){
 const item={title:book.ten_sach,code:copy.ma_ban_sach,id:Number(copy.ban_sach_id)};
 const key=prefix()+book.sach_id;
 if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(item));
}
export function requestedCopies(requests){
 return new Set(requests.filter(row=>['pending','approved'].includes(row.status))
  .flatMap(row=>row.copies.map(copy=>Number(copy.ban_sach_id))));
}
export function renderCart(host,limit,signal,refresh,requests){
 const requested=requestedCopies(requests);
 const section=document.createElement('section');
 section.className='panel';
 host.append(section);
 const namespace=prefix();
 let sending=false;
 function draw(message=''){
  section.replaceChildren();
  heading(section,'Giỏ mượn sách');
  const rows=Object.keys(localStorage).filter(key=>key.startsWith(namespace))
   .map(key=>({...JSON.parse(localStorage.getItem(key)),key}));
  const duplicates=rows.filter(row=>requested.has(row.id));
  for(const row of duplicates)localStorage.removeItem(row.key);
  if(duplicates.length){
   draw('Đã bỏ khỏi giỏ các bản sách có trong phiếu đang xử lý: '+duplicates.map(row=>row.title).join(', '));
   return;
  }
  if(rows.length){
   table(section,rows,[['title','Tên sách'],['code','Mã bản sách']],[['Bỏ khỏi giỏ',row=>{
    if(sending)return;
    localStorage.removeItem(row.key);
    draw();
   }]]);
   paragraph(section,'Đã chọn '+rows.length+' cuốn. Mỗi phiếu được mượn tối đa '+limit+' cuốn.');
   const submit=button(section,'Gửi yêu cầu mượn',async()=>{
    if(sending)return;
    sending=true;
    section.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
     await request('/loans/requests',{method:'POST',body:{copy_ids:rows.map(r=>r.id)},signal});
     for(const row of rows)localStorage.removeItem(row.key);
     if(!signal.aborted)await refresh();
    }catch(error){
     if(!signal.aborted && error.code==='DUPLICATE_REQUEST')await refresh();
     else if(!signal.aborted)draw(error.message);
    }finally{sending=false;}
   });
   submit.className='btn';
   submit.disabled=rows.length>limit;
  }else paragraph(section,'Giỏ mượn đang trống.');
  link(section,'Đến danh mục sách','#/books');
  if(message)paragraph(section,message).setAttribute('role','alert');
 }
 draw();
 window.addEventListener('storage',event=>{
  if(section.isConnected&&!sending&&(!event.key||event.key.startsWith(namespace)))draw();
 },{signal});
}
