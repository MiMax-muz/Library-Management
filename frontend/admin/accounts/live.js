import {request,setCsrfToken} from '../../shared/api.js';
import {refreshSession,currentUser} from '../../shared/session.js';
import {form,field,heading,button,esc} from '../shared/forms.js';
import {toast} from '../../shared/ui.js';
import {dialogOpen,formValue,initial,manageRoot} from '../shared/manage.js';
import {createPager} from '../shared/pagination.js';
const roles=[['user','User'],['librarian','Nhân viên thư viện'],['admin','Admin']];
export function mountLogin({container,signal,onLogin}){
 const message=text=>{const p=document.createElement('p');p.setAttribute('role','status');p.textContent=text;container.prepend(p);};
 const registered=(email,result)=>{
 container.replaceChildren();heading(container,'Xác thực tài khoản');
 const notice=document.createElement('section');notice.className='panel';notice.tabIndex=-1;
 const status=document.createElement('p');status.setAttribute('role','status');status.textContent=result.message;
 const recipient=document.createElement('p');recipient.textContent='Email nhận xác thực: '+email;
 const help=document.createElement('p');
 if(result.mail_inbox_url){const link=document.createElement('a');link.href=result.mail_inbox_url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Mở hộp thư thử';help.append(link,document.createTextNode(' để bấm liên kết xác thực. Thư thử không được gửi tới Gmail.'));}
 else help.textContent='Kiểm tra hộp thư đến và thư rác, rồi bấm liên kết xác thực. Nếu chưa nhận được thư, chờ ít nhất 60 giây trước khi gửi lại.';
 notice.append(status,recipient,help);container.append(notice);
 form(container,[],{},async()=>{const r=await request('/accounts/resend-verification',{method:'POST',body:{email},signal});if(!signal.aborted)status.textContent=r.data.message;},'Gửi lại email xác thực');
 button(container,'Về đăng nhập',()=>draw());notice.focus();
 };
 const draw=(mode='login')=>{container.replaceChildren();const register=mode==='register',login=mode==='login';
 heading(container,({login:'Đăng nhập UniLib',register:'Đăng ký tài khoản',forgot:'Quên mật khẩu',resend:'Gửi lại email xác thực'})[mode]);
 const fields=register?[field('ho_ten','Họ tên'),field('email','Email','email'),field('password','Mật khẩu (8 ký tự trở lên)','password'),field('confirm_password','Nhập lại mật khẩu','password')]:login?[field('identifier','Email hoặc MSSV'),field('password','Mật khẩu','password')]:[field('email','Email đã đăng ký','email')];
 form(container,fields,{},async d=>{
 if(register&&d.password!==d.confirm_password)throw new Error('Mật khẩu xác nhận không khớp.');
 const endpoint=({login:'login',register:'register',forgot:'forgot-password',resend:'resend-verification'})[mode];
 const result=await request('/accounts/'+endpoint,{method:'POST',body:d,signal});if(signal.aborted)return;
 if(login){setCsrfToken(result.data.csrf_token);await refreshSession();if(!signal.aborted)onLogin();return;}
 if(register){registered(d.email,result.data);return;}
 draw(mode);message(result.data.message);
 },login?'Đăng nhập':register?'Đăng ký và gửi email':'Gửi liên kết');
 if(!login)button(container,'Về đăng nhập',()=>draw());
 if(login){button(container,'Đăng ký',()=>draw('register'));button(container,'Quên mật khẩu',()=>draw('forgot'));button(container,'Gửi lại email xác thực',()=>draw('resend'));button(container,'Đọc eBook công khai',()=>{location.hash='/public-ebooks';});}
 };draw();
}
export function mountEmailAction({container,signal,action,token}){
 container.replaceChildren();heading(container,action==='verify'?'Xác thực email':'Đặt lại mật khẩu');
 const fields=action==='verify'?[]:[field('password','Mật khẩu mới (8 ký tự trở lên)','password'),field('confirm_password','Nhập lại mật khẩu','password')];
 form(container,fields,{},async d=>{const r=await request('/accounts/'+(action==='verify'?'verify-email':'reset-password'),{method:'POST',body:{...d,token},signal});if(signal.aborted)return;container.replaceChildren();heading(container,r.data.message);button(container,'Về đăng nhập',()=>location.replace(location.pathname));},action==='verify'?'Xác nhận email':'Lưu mật khẩu mới');
 button(container,'Về đăng nhập',()=>location.replace(location.pathname));
}
export async function mount({container,signal}){
 if(currentUser()?.vai_tro!=='admin'){container.textContent='Chỉ Admin được quản lý tài khoản.';return;}
 let [accounts,employees]=await Promise.all([
  request('/accounts',{signal}).then(result=>result.data),
  request('/employees',{signal}).then(result=>result.data)
 ]);
 if(signal.aborted)return;
 const root=manageRoot(container,signal);
 const pager=createPager();
 root.innerHTML=`<section class="manage-stats" aria-label="Tổng quan tài khoản"><div class="manage-stat"><span class="manage-stat-icon green">♙</span><span>Tổng tài khoản</span><strong id="account-total">0</strong><small>Tất cả vai trò</small></div><div class="manage-stat"><span class="manage-stat-icon blue">✓</span><span>Đang hoạt động</span><strong id="account-active">0</strong><small>Có quyền đăng nhập</small></div><div class="manage-stat"><span class="manage-stat-icon amber">⊘</span><span>Đã khóa</span><strong id="account-locked">0</strong><small>Không thể đăng nhập</small></div><div class="manage-stat"><span class="manage-stat-icon violet">▣</span><span>Nhân viên</span><strong id="employee-total">0</strong><small>Hồ sơ nhân viên</small></div></section>
 <div class="manage-tabs" role="tablist" aria-label="Nội dung quản lý"><button class="manage-tab selected" type="button" role="tab" id="account-tab" data-tab="accounts" aria-controls="account-panel">Tài khoản <span class="manage-tab-count" id="account-tab-count">0</span></button><button class="manage-tab" type="button" role="tab" id="employee-tab" data-tab="employees" aria-controls="employee-panel">Nhân viên <span class="manage-tab-count" id="employee-tab-count">0</span></button></div>
 <section class="manage-panel" id="account-panel" role="tabpanel" aria-labelledby="account-tab"><div class="manage-panel-head"><div><h2>Danh sách tài khoản</h2><p>Quản lý thông tin, vai trò và trạng thái đăng nhập.</p></div><button class="manage-button manage-primary" type="button" data-add-account>＋ Thêm tài khoản</button></div><div class="manage-filters"><label class="manage-search"><span aria-hidden="true">⌕</span><input id="account-search" type="search" placeholder="Tìm tên, email hoặc MSSV…" aria-label="Tìm tài khoản"></label><label class="manage-sr-only" for="account-role">Lọc vai trò</label><select id="account-role"><option value="all">Tất cả vai trò</option><option value="user">User</option><option value="librarian">Nhân viên thư viện</option><option value="admin">Admin</option></select><label class="manage-sr-only" for="account-status">Lọc trạng thái</label><select id="account-status"><option value="all">Tất cả trạng thái</option><option value="active">Hoạt động</option><option value="locked">Đã khóa</option></select></div><div class="manage-table-scroll"><table class="manage-table"><thead><tr><th>TÀI KHOẢN</th><th>MSSV</th><th>VAI TRÒ</th><th>TRẠNG THÁI</th><th>THAO TÁC</th></tr></thead><tbody id="account-rows"></tbody></table></div><div class="manage-table-foot"><span id="account-summary"></span><span>Chỉ Admin có quyền chỉnh sửa tài khoản.</span></div></section>
 <section class="manage-panel" id="employee-panel" role="tabpanel" aria-labelledby="employee-tab" hidden><div class="manage-panel-head"><div><h2>Hồ sơ nhân viên</h2><p>Liên kết hồ sơ với tài khoản Admin hoặc nhân viên thư viện.</p></div><button class="manage-button manage-primary" type="button" data-add-employee>＋ Thêm nhân viên</button></div><div class="manage-filters"><label class="manage-search"><span aria-hidden="true">⌕</span><input id="employee-search" type="search" placeholder="Tìm tên, email hoặc mã nhân viên…" aria-label="Tìm nhân viên"></label><label class="manage-sr-only" for="employee-status">Lọc trạng thái nhân viên</label><select id="employee-status"><option value="all">Tất cả trạng thái</option><option value="active">Hoạt động</option><option value="inactive">Ngừng hoạt động</option></select></div><div class="manage-table-scroll"><table class="manage-table"><thead><tr><th>NHÂN VIÊN</th><th>MÃ NHÂN VIÊN</th><th>CHỨC VỤ</th><th>TRẠNG THÁI</th><th>THAO TÁC</th></tr></thead><tbody id="employee-rows"></tbody></table></div><div class="manage-table-foot"><span id="employee-summary"></span><span>Ngừng hồ sơ nhân viên cũng sẽ khóa tài khoản liên kết.</span></div></section>
 <dialog class="manage-dialog" id="account-dialog" aria-labelledby="account-dialog-title"><form id="account-form"><div class="manage-dialog-head"><div><p class="manage-eyebrow">QUẢN LÝ TÀI KHOẢN</p><h2 id="account-dialog-title">Thêm tài khoản</h2><p id="account-dialog-subtitle"></p></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body"><div class="manage-form-grid"><label class="manage-field">Họ và tên <b>*</b><input name="ho_ten" maxlength="150" required></label><label class="manage-field" id="account-email-field">Email <b>*</b><input name="email" type="email" maxlength="191" required></label><div class="manage-field" id="account-email-fixed" hidden></div><label class="manage-field" id="account-mssv-field">MSSV (User)<input name="mssv" maxlength="32"><small>Chỉ áp dụng cho tài khoản User.</small></label><label class="manage-field" id="account-password-field">Mật khẩu <b>*</b><input name="password" type="password" minlength="8" maxlength="72" autocomplete="new-password" required><small>Chỉ nhập khi tạo tài khoản.</small></label><label class="manage-field">Vai trò <b>*</b><select name="vai_tro"><option value="user">User</option><option value="librarian">Nhân viên thư viện</option><option value="admin">Admin</option></select></label><label class="manage-field" id="account-status-field">Trạng thái <b>*</b><select name="trang_thai"><option value="active">Hoạt động</option><option value="locked">Khóa</option></select></label><label class="manage-field" id="account-phone-field">Điện thoại<input name="dien_thoai" type="tel"></label></div><p class="manage-form-note" id="account-note"></p><p class="manage-error" id="account-error" role="alert"></p></div><div class="manage-dialog-actions"><button type="button" id="account-delete" class="manage-button account-delete" hidden>Xóa tài khoản</button><button class="manage-button manage-outline" type="button" data-close>Hủy</button><button class="manage-button manage-primary" type="submit">Lưu tài khoản</button></div></form></dialog>
 <dialog class="manage-dialog" id="employee-dialog" aria-labelledby="employee-dialog-title"><form id="employee-form"><div class="manage-dialog-head"><div><p class="manage-eyebrow">HỒ SƠ NHÂN VIÊN</p><h2 id="employee-dialog-title">Thêm nhân viên</h2><p>Liên kết hồ sơ với tài khoản có vai trò phù hợp.</p></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body"><div class="manage-form-grid"><label class="manage-field full">Tài khoản Admin / nhân viên thư viện <b>*</b><select name="tai_khoan_id" required></select><small>Không thể chọn tài khoản User cho hồ sơ nhân viên.</small></label><label class="manage-field">Mã nhân viên <b>*</b><input name="ma_nhan_vien" maxlength="32" required></label><label class="manage-field">Họ và tên <b>*</b><input name="ho_ten" maxlength="150" required></label><label class="manage-field">Điện thoại<input name="dien_thoai" type="tel" maxlength="20"></label><label class="manage-field">Chức vụ<input name="chuc_vu" maxlength="80"></label><label class="manage-field">Trạng thái <b>*</b><select name="trang_thai"><option value="active">Hoạt động</option><option value="inactive">Ngừng hoạt động</option></select></label></div><p class="manage-form-note">Nếu ngừng hoạt động hồ sơ nhân viên, tài khoản liên kết cũng sẽ bị khóa.</p><p class="manage-error" id="employee-error" role="alert"></p></div><div class="manage-dialog-actions"><button class="manage-button manage-outline" type="button" data-close>Hủy</button><button class="manage-button manage-primary" type="submit">Lưu nhân viên</button></div></form></dialog>`;
 const find=selector=>root.querySelector(selector);
 let tab='accounts',editingAccount=null,editingEmployee=null;
 function switchTab(next){if(!['accounts','employees'].includes(next))return;tab=next;root.querySelectorAll('[data-tab]').forEach(button=>{const active=button.dataset.tab===tab;button.classList.toggle('selected',active);button.setAttribute('aria-selected',String(active));});find('#account-panel').hidden=tab!=='accounts';find('#employee-panel').hidden=tab!=='employees';}
 function draw(){
  const aq=find('#account-search').value.trim().toLocaleLowerCase('vi'),role=find('#account-role').value,status=find('#account-status').value;
  const filtered=accounts.filter(row=>(role==='all'||row.vai_tro===role)&&(status==='all'||row.trang_thai===status)&&`${row.ho_ten} ${row.email} ${row.mssv||''}`.toLocaleLowerCase('vi').includes(aq));
  find('#account-total').textContent=accounts.length;find('#account-active').textContent=accounts.filter(row=>row.trang_thai==='active').length;find('#account-locked').textContent=accounts.filter(row=>row.trang_thai==='locked').length;find('#employee-total').textContent=employees.length;find('#account-tab-count').textContent=accounts.length;find('#employee-tab-count').textContent=employees.length;
  find('#account-summary').textContent=`Hiển thị ${filtered.length} / ${accounts.length} tài khoản`;
  find('#account-rows').innerHTML=filtered.length?pager.slice('accounts',filtered).map(row=>`<tr><td><div class="manage-person"><span class="manage-avatar">${esc(initial(row.ho_ten))}</span><span><strong>${esc(row.ho_ten)}</strong><small>${esc(row.email)} · #${Number(row.tai_khoan_id)}</small></span></div></td><td>${esc(row.mssv||'—')}</td><td><span class="manage-role ${esc(row.vai_tro)}">${esc(Object.fromEntries(roles)[row.vai_tro]||row.vai_tro)}</span></td><td><span class="manage-pill ${row.trang_thai==='locked'?'red':''}">${row.trang_thai==='locked'?'Đã khóa':'Hoạt động'}</span></td><td><button class="manage-table-action" type="button" data-account="${Number(row.tai_khoan_id)}">Sửa</button></td></tr>`).join(''):'<tr><td class="manage-empty" colspan="5">Không tìm thấy tài khoản phù hợp.</td></tr>';
  pager.mount(find('#account-rows').closest('.manage-table-scroll'),'accounts',filtered.length,draw);
  const eq=find('#employee-search').value.trim().toLocaleLowerCase('vi'),es=find('#employee-status').value;
  const staff=employees.filter(row=>(es==='all'||row.trang_thai===es)&&`${row.ho_ten} ${row.email} ${row.ma_nhan_vien}`.toLocaleLowerCase('vi').includes(eq));
  find('#employee-summary').textContent=`Hiển thị ${staff.length} / ${employees.length} hồ sơ nhân viên`;
  find('#employee-rows').innerHTML=staff.length?pager.slice('employees',staff).map(row=>`<tr><td><div class="manage-person"><span class="manage-avatar">${esc(initial(row.ho_ten))}</span><span><strong>${esc(row.ho_ten)}</strong><small>${esc(row.email)}</small></span></div></td><td>${esc(row.ma_nhan_vien)}</td><td>${esc(row.chuc_vu||'—')}</td><td><span class="manage-pill ${row.trang_thai==='inactive'?'gray':''}">${row.trang_thai==='inactive'?'Ngừng hoạt động':'Hoạt động'}</span></td><td><button class="manage-table-action" type="button" data-employee="${Number(row.tai_khoan_id)}">Sửa</button></td></tr>`).join(''):'<tr><td class="manage-empty" colspan="5">Không tìm thấy nhân viên phù hợp.</td></tr>';
  pager.mount(find('#employee-rows').closest('.manage-table-scroll'),'employees',staff.length,draw);
 }
 root.addEventListener('click',async event=>{
  const button=event.target.closest('[data-delete-account]');
  if(!button || button.disabled)return;
  const row=accounts.find(account=>Number(account.tai_khoan_id)===Number(button.dataset.deleteAccount));
  if(!row || !confirm('Xóa vĩnh viễn tài khoản '+row.email+'?'))return;
  button.disabled=true;
  try{
   await request('/accounts/'+row.tai_khoan_id,{method:'DELETE',signal});
   const dialog=find('#account-dialog');
   if(dialog.open && editingAccount===row)dialog.close();
   accounts=accounts.filter(account=>account!==row);
   draw();
   toast('Đã xóa tài khoản.');
  }catch(error){
   if(signal.aborted)return;
   button.disabled=false;
   if(find('#account-dialog').open && editingAccount===row)find('#account-error').textContent=error.message;
   else toast(error.message);
  }
 });
 async function reload(){const[nextAccounts,nextEmployees]=await Promise.all([request('/accounts',{signal}).then(result=>result.data),request('/employees',{signal}).then(result=>result.data)]);if(signal.aborted)return;accounts=nextAccounts;employees=nextEmployees;draw();}
 function showAccount(row=null){
  const deleteButton=find('#account-delete');
  const ownAccount=Boolean(row) && Number(row.tai_khoan_id)===Number(currentUser()?.tai_khoan_id);
  deleteButton.hidden=!row;
  deleteButton.disabled=ownAccount;
  if(!row || ownAccount)delete deleteButton.dataset.deleteAccount;
  else deleteButton.dataset.deleteAccount=String(row.tai_khoan_id);
  editingAccount=row;const form=find('#account-form');form.reset();find('#account-error').textContent='';
  find('#account-dialog-title').textContent=row?'Sửa tài khoản':'Thêm tài khoản';find('#account-dialog-subtitle').textContent=row?`Cập nhật tài khoản #${row.tai_khoan_id}.`:'Nhập thông tin và phân quyền cho tài khoản mới.';
  for(const key of ['ho_ten','email','mssv','dien_thoai'])form.elements.namedItem(key).value=row?.[key]||'';
  form.elements.namedItem('password').value='';form.elements.namedItem('password').required=!row;
  form.elements.namedItem('vai_tro').value=row?.vai_tro||'user';form.elements.namedItem('trang_thai').value=row?.trang_thai||'active';
  find('#account-email-field').hidden=Boolean(row);find('#account-email-fixed').hidden=!row;if(row)find('#account-email-fixed').innerHTML=`Email<strong style="display:block;margin-top:7px">${esc(row.email)}</strong><small>Không thể sửa email tại đây.</small>`;
  find('#account-password-field').hidden=Boolean(row);find('#account-status-field').hidden=!row;find('#account-phone-field').hidden=!row;
  find('#account-mssv-field').hidden=Boolean(row)||formValue(form,'vai_tro')!=='user';
  find('#account-note').textContent=row?'Đổi vai trò sang User sẽ ngừng hồ sơ nhân viên liên kết. Hệ thống giữ ít nhất một Admin hoạt động.':'Tài khoản mới được tạo ở trạng thái hoạt động. Có thể sửa vai trò và trạng thái sau khi tạo.';
  if(ownAccount)find('#account-note').textContent+=' Bạn đang đăng nhập bằng tài khoản này nên không thể tự xóa.';
  dialogOpen(find('#account-dialog'));
 }
 function showEmployee(row=null){
  editingEmployee=row;const form=find('#employee-form');form.reset();find('#employee-error').textContent='';find('#employee-dialog-title').textContent=row?'Sửa nhân viên':'Thêm nhân viên';
  const candidates=accounts.filter(account=>account.vai_tro!=='user'&&(!employees.some(employee=>Number(employee.tai_khoan_id)===Number(account.tai_khoan_id))||Number(account.tai_khoan_id)===Number(row?.tai_khoan_id)));
  const select=form.elements.namedItem('tai_khoan_id');select.innerHTML='<option value="">Chọn tài khoản</option>'+candidates.map(account=>`<option value="${Number(account.tai_khoan_id)}">${esc(account.email)} · ${esc(Object.fromEntries(roles)[account.vai_tro])}</option>`).join('');select.value=row?.tai_khoan_id||'';select.disabled=Boolean(row);
  for(const key of ['ma_nhan_vien','ho_ten','dien_thoai','chuc_vu'])form.elements.namedItem(key).value=row?.[key]||'';
  form.elements.namedItem('trang_thai').value=row?.trang_thai||'active';syncEmployeeStatus();dialogOpen(find('#employee-dialog'));
 }
 function syncEmployeeStatus(){const form=find('#employee-form');const account=accounts.find(item=>Number(item.tai_khoan_id)===Number(formValue(form,'tai_khoan_id')));const inactive=form.elements.namedItem('trang_thai').querySelector('option[value="inactive"]');inactive.disabled=account?.vai_tro==='admin';if(inactive.disabled&&formValue(form,'trang_thai')==='inactive')form.elements.namedItem('trang_thai').value='active';}
 root.addEventListener('input',event=>{if(['account-search','employee-search'].includes(event.target.id)){pager.reset(event.target.id==='account-search'?'accounts':'employees');draw();}});
 root.addEventListener('change',event=>{if(['account-role','account-status','employee-status'].includes(event.target.id)){pager.reset(event.target.id==='employee-status'?'employees':'accounts');draw();}if(event.target.name==='vai_tro'&&!editingAccount)find('#account-mssv-field').hidden=event.target.value!=='user';if(event.target.name==='tai_khoan_id'&&event.target.closest('#employee-form'))syncEmployeeStatus();});
 root.addEventListener('click',event=>{if(event.target.closest('[data-close]')){event.target.closest('dialog')?.close();return;}const t=event.target.closest('[data-tab]');if(t){switchTab(t.dataset.tab);return;}if(event.target.closest('[data-add-account]')){showAccount();return;}if(event.target.closest('[data-add-employee]')){showEmployee();return;}const a=event.target.closest('[data-account]');if(a){showAccount(accounts.find(row=>Number(row.tai_khoan_id)===Number(a.dataset.account)));return;}const e=event.target.closest('[data-employee]');if(e)showEmployee(employees.find(row=>Number(row.tai_khoan_id)===Number(e.dataset.employee)));});
 root.addEventListener('submit',async event=>{
  if(event.target.id==='account-form'){
   event.preventDefault();const form=event.target,save=form.querySelector('[type="submit"]');save.disabled=true;find('#account-error').textContent='';
   const row=editingAccount;
   const body=row?{ho_ten:formValue(form,'ho_ten').trim(),dien_thoai:formValue(form,'dien_thoai').trim(),vai_tro:formValue(form,'vai_tro'),trang_thai:formValue(form,'trang_thai')}:{ho_ten:formValue(form,'ho_ten').trim(),email:formValue(form,'email').trim(),mssv:formValue(form,'vai_tro')==='user'?formValue(form,'mssv').trim():'',password:formValue(form,'password'),vai_tro:formValue(form,'vai_tro')};
   try{await request('/accounts'+(row?`/${row.tai_khoan_id}`:''),{method:row?'PATCH':'POST',body,signal});if(signal.aborted)return;find('#account-dialog').close();await refreshSession();await reload();toast(row?'Đã cập nhật tài khoản.':'Đã thêm tài khoản.');}
   catch(error){if(!signal.aborted)find('#account-error').textContent=error.message;}
   finally{if(!signal.aborted)save.disabled=false;}
  }
  if(event.target.id==='employee-form'){
   event.preventDefault();const form=event.target,save=form.querySelector('[type="submit"]');save.disabled=true;find('#employee-error').textContent='';
   const row=editingEmployee;
   const body={tai_khoan_id:row?Number(row.tai_khoan_id):Number(formValue(form,'tai_khoan_id')),ma_nhan_vien:formValue(form,'ma_nhan_vien').trim(),ho_ten:formValue(form,'ho_ten').trim(),dien_thoai:formValue(form,'dien_thoai').trim(),chuc_vu:formValue(form,'chuc_vu').trim(),trang_thai:formValue(form,'trang_thai')};
   try{await request('/employees',{method:'POST',body,signal});if(signal.aborted)return;find('#employee-dialog').close();await reload();toast(row?'Đã cập nhật nhân viên.':'Đã thêm nhân viên.');}
   catch(error){if(!signal.aborted)find('#employee-error').textContent=error.message;}
   finally{if(!signal.aborted)save.disabled=false;}
  }
 });
 switchTab(tab);draw();
 return()=>container.closest('.content')?.classList.remove('manage-content');
}
