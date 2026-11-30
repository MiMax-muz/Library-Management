import {request} from '../shared/api.js';
import {currentUser} from '../shared/session.js';
import {data,form,field,select,table,heading} from '../shared/forms.js';
import {action,paragraph,link,states} from '../shared/actions.js';
export async function mount({container,signal}){
 const staff=currentUser().vai_tro!=='user';const [rows,books]=await Promise.all([data('/ebooks',signal),staff?data('/books',signal):Promise.resolve([])]);if(signal.aborted)return;container.replaceChildren();const list=document.createElement('section'),editor=document.createElement('section');
 const edit=(row={})=>{editor.replaceChildren();heading(editor,row.ebook_id?'Sửa eBook':'Thêm eBook');form(editor,[select('sach_id','Đầu sách',books.map(b=>[b.sach_id,b.ten_sach])),select('access_mode','Quyền đọc',[['restricted','Cần mượn eBook'],['public','Công khai, khách cũng đọc được']]),select('active','Hoạt động',[[1,'Có'],[0,'Ngừng']])],row,async d=>{await request('/ebooks'+(row.ebook_id?'/'+row.ebook_id:''),{method:row.ebook_id?'PUT':'POST',body:d,signal});await mount({container,signal});});};
 const detail=async row=>{const e=await data('/ebooks/'+row.ebook_id,signal);if(signal.aborted)return;editor.replaceChildren();heading(editor,e.ten_sach);paragraph(editor,e.access_mode==='public'?'eBook công khai, đọc trực tiếp.':e.can_read?'Quyền đọc còn hiệu lực.':'Cần mượn để có quyền đọc.');if(e.access)paragraph(editor,'Hết hạn quyền đọc: '+e.access.expires_at+' UTC'+(e.access.revoked_at?' · Đã thu hồi':''));
 if(!staff){link(editor,'Tủ sách cá nhân','#/favorites');if(e.access_mode==='restricted'&&!e.can_read)action(editor,'Yêu cầu mượn eBook',async()=>{await request('/ebook-access',{method:'POST',body:{ebook_ids:[e.ebook_id]},signal});alert('Yêu cầu đã được tiếp nhận. Chờ nhân viên duyệt để đọc.');await mount({container,signal});});}
 table(editor,e.versions,[['file_version','Phiên bản'],['size_bytes','Dung lượng (byte)'],['created_at','Ngày tải']],e.can_read?[['Đọc PDF',f=>{location.hash='#/reader/'+f.ebook_file_id;}]]:[]);
 if(e.can_read)link(editor,'Lịch sử sách','#/bookshelf');
 if(staff){action(editor,'Sửa thông tin',()=>edit(e));const f=document.createElement('form');f.className='panel';const label=document.createElement('label');label.textContent='Tải phiên bản PDF mới (tối đa 20 MB)';const input=document.createElement('input');input.type='file';input.accept='application/pdf,.pdf';input.required=true;input.name='pdf';label.append(input);const b=document.createElement('button');b.className='btn';b.textContent='Tải PDF';const status=document.createElement('p');status.setAttribute('role','status');f.append(label,b,status);f.onsubmit=async event=>{event.preventDefault();b.disabled=true;try{await request('/ebooks/'+e.ebook_id+'/files',{method:'POST',body:new FormData(f),signal});await detail(e);}catch(err){status.textContent=err.message;}finally{b.disabled=false;}};editor.append(f);}
 };
 form(container,[field('q','Tìm tên / mã sách','text',false),select('mode','Quyền đọc',[['all','Tất cả'],['public','Đọc trực tiếp'],['restricted','Cần mượn']])],{},async d=>draw(rows.filter(e=>(e.ten_sach+' '+e.ma_sach).toLowerCase().includes(d.q.toLowerCase())&&(d.mode==='all'||d.mode===e.access_mode))),'Tìm kiếm');
 if(staff)action(container,'Thêm eBook',()=>edit());
 const draw=items=>{list.replaceChildren();table(list,items,[['ten_sach','Sách'],['latest_version','Phiên bản mới nhất'],['access_mode','Quyền đọc']],[['Chi tiết',detail], ['Xem nội dung', async row=>{
   const ebook=await data('/ebooks/'+row.ebook_id,signal);
   if(signal.aborted)return;
   if(ebook.can_read && ebook.versions.length){location.hash='#/reader/'+ebook.versions[0].ebook_file_id;return;}
   await detail(row);
   if(!signal.aborted){
     if(!ebook.versions.length)paragraph(editor,'Sách chưa có tệp PDF.');
     editor.scrollIntoView({block:'start'});
   }
 }]]);};container.append(list,editor);draw(rows);
 const requests=await data('/ebook-requests',signal);if(signal.aborted)return;heading(container,'Yêu cầu mượn điện tử');const review=async(r,approve)=>{await request('/ebook-requests/'+r.request_id,{method:'POST',body:{approve},signal});await mount({container,signal});};table(container,requests.map(r=>({...r,state:states[r.status]})),[['request_id','Mã'],['email','Tài khoản'],['ten_sach','Sách'],['state','Trạng thái']],staff?[['Duyệt',r=>{if(r.status==='pending')return review(r,true);}],['Từ chối',r=>{if(r.status==='pending')return review(r,false);}]]:[]);
 if(staff){const grants=await data('/ebook-access',signal);if(signal.aborted)return;heading(container,'Quyền mượn điện tử');table(container,grants,[['email','Tài khoản'],['ten_sach','Sách'],['expires_at','Hết hạn UTC'],['revoked_at','Thu hồi UTC']],[['Thu hồi',async g=>{if(confirm('Thu hồi quyền đọc eBook này?')){await request('/ebooks/'+g.ebook_id+'/revoke',{method:'POST',body:{tai_khoan_id:g.tai_khoan_id},signal});await mount({container,signal});}}]]);}
}
