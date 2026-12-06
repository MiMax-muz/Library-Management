import {request,setCsrfToken} from '../shared/api.js';
import {refreshSession,currentUser} from '../shared/session.js';
import {form,field,select,data,table,heading,button} from '../shared/forms.js';
const roles=[['user','User'],['librarian','Nhân viên thư viện'],['admin','Admin']];
export function mountLogin({container: root,signal,onLogin}){
 const card=document.createElement('section');
 card.className='auth-card';
 const brand=document.createElement('header');
 brand.className='auth-brand';
 brand.innerHTML='<span class="auth-mark" aria-hidden="true">▤</span><strong>UniLib</strong><span>Thư viện đại học</span>';
 const container=document.createElement('div');
 container.className='auth-body';
 card.append(brand,container);
 root.replaceChildren(card);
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
 heading(container,({login:'Đăng nhập',register:'Đăng ký tài khoản',forgot:'Quên mật khẩu',resend:'Gửi lại email xác thực'})[mode]);
 const fields=register?[field('ho_ten','Họ tên'),field('email','Email','email'),field('password','Mật khẩu (8 ký tự trở lên)','password'),field('confirm_password','Nhập lại mật khẩu','password')]:login?[field('identifier','Email hoặc MSSV'),field('password','Mật khẩu','password')]:[field('email','Email đã đăng ký','email')];
 const authForm=form(container,fields,{},async d=>{
 if(register&&d.password!==d.confirm_password)throw new Error('Mật khẩu xác nhận không khớp.');
 const endpoint=({login:'login',register:'register',forgot:'forgot-password',resend:'resend-verification'})[mode];
 let result;
 try {
   result=await request('/accounts/'+endpoint,{method:'POST',body:d,signal});
 } catch(error) {
   if(signal.aborted)return;
   if(login && error.code==='LOGIN_FAILED'){
     const identifier=authForm.elements.namedItem('identifier');
     identifier.setAttribute('aria-invalid','true');
     identifier.setAttribute('aria-describedby','login-credential-error');
     authForm.querySelector('#login-credential-error').textContent=error.message;
     return;
   }
   throw error;
 }
 if(signal.aborted || !authForm.isConnected)return;
 if(login){setCsrfToken(result.data.csrf_token);await refreshSession();if(!signal.aborted)onLogin();return;}
 if(register){registered(d.email,result.data);return;}
 draw(mode);message(result.data.message);
 },login?'Đăng nhập':register?'Đăng ký và gửi email':mode==='forgot'?'Gửi liên kết đặt lại mật khẩu':'Gửi liên kết');
 if(login){
   const identifier=authForm.elements.namedItem('identifier');
   const error=document.createElement('p');
   error.id='login-credential-error';
   error.setAttribute('role','alert');
   identifier.closest('label').after(error);
   const clearError=()=>{
     error.textContent='';
     identifier.removeAttribute('aria-invalid');
     identifier.removeAttribute('aria-describedby');
   };
   authForm.addEventListener('input',clearError);
   authForm.addEventListener('submit',clearError,true);
 }
 for (const input of container.querySelectorAll('input[type="password"]')) {
   const label = input.closest('label');
   const row = document.createElement('div');
   row.className = 'auth-password';
   label.before(row);
   row.append(label);
   const toggle = document.createElement('button');
   toggle.type = 'button';
   toggle.className = 'auth-visibility';
   const update = () => {
     const hidden = input.type === 'password';
     toggle.textContent = hidden ? 'Hiện' : 'Ẩn';
     toggle.setAttribute('aria-label', (hidden ? 'Hiện ' : 'Ẩn ') + label.textContent.toLocaleLowerCase('vi'));
   };
   toggle.onclick = () => {
     input.type = input.type === 'password' ? 'text' : 'password';
     update();
   };
   update();
   row.append(toggle);
 }
 if(!login)button(container,'Về đăng nhập',()=>draw());
 if(login){
   const recovery=document.createElement('p');
   recovery.className='auth-register-prompt';
   button(recovery,'Quên mật khẩu?',()=>{
     const identifier=authForm.elements.identifier.value.trim();
     draw('forgot');
     const email=container.querySelector('input[name="email"]');
     if(identifier.includes('@'))email.value=identifier;
     email.focus();
   });
   container.append(recovery);
   const prompt=document.createElement('p');
   prompt.className='auth-register-prompt';
   prompt.append('Bạn chưa có tài khoản? Đăng ký ');
   button(prompt,'tại đây',()=>draw('register'));
   prompt.append('.');
   container.append(prompt);
 }
 };draw();
}
export function mountEmailAction({container,signal,action,token}){
 container.replaceChildren();heading(container,action==='verify'?'Xác thực email':'Đặt lại mật khẩu');
 const fields=action==='verify'?[]:[field('password','Mật khẩu mới (8 ký tự trở lên)','password'),field('confirm_password','Nhập lại mật khẩu','password')];
 form(container,fields,{},async d=>{const r=await request('/accounts/'+(action==='verify'?'verify-email':'reset-password'),{method:'POST',body:{...d,token},signal});if(signal.aborted)return;container.replaceChildren();heading(container,r.data.message);button(container,'Về đăng nhập',()=>location.replace(location.pathname));},action==='verify'?'Xác nhận email':'Lưu mật khẩu mới');
 button(container,'Về đăng nhập',()=>location.replace(location.pathname));
}
export async function mount({container,signal}){
 container.replaceChildren();heading(container,'Quản lý tài khoản');
 if(currentUser().vai_tro!=='admin')return;
 const [accounts,employees]=await Promise.all([data('/accounts',signal),data('/employees',signal)]);if(signal.aborted)return;
 heading(container,'Tài khoản');const editor=document.createElement('section');container.append(editor);
 const edit=row=>{editor.replaceChildren();form(editor,row?[field('ho_ten','Họ tên'),field('dien_thoai','Điện thoại','tel',false),select('vai_tro','Vai trò',roles),select('trang_thai','Trạng thái',[['active','Hoạt động'],['locked','Khóa']])]:[field('ho_ten','Họ tên'),field('email','Email','email'),field('mssv','MSSV (User)','text',false),field('password','Mật khẩu','password'),select('vai_tro','Vai trò',roles)],row||{},async d=>{await request('/accounts'+(row?'/'+row.tai_khoan_id:''),{method:row?'PATCH':'POST',body:d,signal});await refreshSession();await mount({container,signal});});};
 button(container,'Thêm tài khoản',()=>edit());table(container,accounts,[['tai_khoan_id','ID'],['email','Email'],['mssv','MSSV'],['ho_ten','Họ tên'],['vai_tro','Vai trò'],['trang_thai','Trạng thái']],[['Sửa',edit]]);
 heading(container,'Nhân viên');const emp=document.createElement('section');container.append(emp);
 const editEmployee=(row={})=>{emp.replaceChildren();form(emp,[select('tai_khoan_id','Tài khoản',accounts.filter(a=>a.vai_tro!=='user').map(a=>[a.tai_khoan_id,a.email])),field('ma_nhan_vien','Mã nhân viên'),field('ho_ten','Họ tên'),field('dien_thoai','Điện thoại','tel',false),field('chuc_vu','Chức vụ','text',false),select('trang_thai','Trạng thái',[['active','Hoạt động'],['inactive','Ngừng hoạt động']])],row,async d=>{await request('/employees',{method:'POST',body:d,signal});await mount({container,signal});});};
 button(container,'Thêm nhân viên',()=>editEmployee());table(container,employees,[['ma_nhan_vien','Mã'],['email','Email'],['ho_ten','Họ tên'],['trang_thai','Trạng thái']],[['Sửa',editEmployee]]);
}
