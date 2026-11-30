import {request} from '../../shared/api.js';
import {esc} from '../shared/forms.js';
import {toast} from '../../shared/ui.js';
import {createPager} from '../shared/pagination.js';

const safeCover = /^\/api\/ebooks\/covers\/[a-f0-9]{32}\.(?:jpg|png|webp)$/;
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const message = error => error?.message || 'Không thể hoàn tất thao tác.';
const statusText = {pending:'Chờ duyệt',approved:'Đã duyệt',rejected:'Đã từ chối'};
const cover = (row, large = false) => safeCover.test(row.cover_path || '')
  ? `<img class="ebooks-cover${large ? ' large' : ''}" src="${esc(row.cover_path)}" alt="Bìa eBook ${esc(row.ten_sach)}" loading="lazy">`
  : `<span class="ebooks-cover ebooks-cover-empty${large ? ' large' : ''}" aria-label="Chưa có ảnh bìa">${esc((row.ten_sach || '?').charAt(0).toLocaleUpperCase('vi'))}</span>`;
const date = value => value ? esc(value) + ' UTC' : '—';
const isActive = row => Number(row.active) === 1;
const mode = row => row.access_mode === 'public' ? '<span class="ebooks-pill green">Công khai</span>' : '<span class="ebooks-pill amber">Cần mượn</span>';

export async function mountAdmin({container,signal}) {
  container.replaceChildren();
  const root = document.createElement('div');
  root.className = 'ebooks-admin';
  container.append(root);
  const pager = createPager();
  const state = {ebooks:[],books:[],requests:[],grants:[],detail:null,tab:'books',query:'',mode:'all',status:'all'};
  let previewUrl = null;
  root.innerHTML = '<p class="ebooks-muted">Đang tải sách điện tử…</p>';

  const bookById = id => state.ebooks.find(row => Number(row.ebook_id) === Number(id));
  const pendingCount = () => state.requests.filter(row => row.status === 'pending').length;
  const activeGrants = () => state.grants.filter(row => !row.revoked_at && new Date(String(row.expires_at).replace(' ', 'T') + 'Z') > new Date()).length;

  async function load() {
    const [ebooks,books,requests,grants] = await Promise.all([
      request('/ebooks',{signal}),request('/books',{signal}),request('/ebook-requests',{signal}),request('/ebook-access',{signal})
    ]);
    if (signal.aborted) return;
    state.ebooks=ebooks.data; state.books=books.data; state.requests=requests.data; state.grants=grants.data;
    if (state.detail) state.detail=(await request('/ebooks/'+state.detail.ebook_id,{signal})).data;
    if (!signal.aborted) render();
  }

  function rowHtml(row) {
    const latest = row.latest_version;
    return `<tr><td><div class="ebooks-book-cell">${cover(row)}<span><strong>${esc(row.ten_sach)}</strong><small>${esc(row.ma_sach)}</small></span></div></td><td>${latest ? `Phiên bản ${esc(latest)}` : '<span class="ebooks-muted">Chưa có PDF</span>'}</td><td>${mode(row)}</td><td><span class="ebooks-pill ${isActive(row) ? 'green' : 'gray'}">${isActive(row) ? 'Đang hiển thị' : 'Đang ẩn'}</span></td><td class="ebooks-right">${row.latest_file_id ? `<a class="ebooks-link" href="#/reader/${Number(row.latest_file_id)}">Xem nội dung</a> ` : ''}<button type="button" class="ebooks-link" data-action="detail" data-id="${row.ebook_id}">Chi tiết →</button></td></tr>`;
  }
  function renderRows() {
    const body = root.querySelector('#ebooks-rows');
    if (!body) return;
    const rows = state.ebooks.filter(row => {
      if (!(row.ten_sach+' '+row.ma_sach).toLocaleLowerCase('vi').includes(state.query.toLocaleLowerCase('vi'))) return false;
      if (state.mode !== 'all' && row.access_mode !== state.mode) return false;
      if (state.status === 'ready' && !row.latest_version) return false;
      if (state.status === 'empty' && row.latest_version) return false;
      if (state.status === 'inactive' && isActive(row)) return false;
      return true;
    });
    body.innerHTML=rows.length ? pager.slice('ebooks',rows).map(rowHtml).join('') : '<tr><td colspan="5" class="ebooks-empty">Không tìm thấy eBook phù hợp.</td></tr>';
    pager.mount(body.closest('.ebooks-table-wrap'),'ebooks',rows.length,renderRows);
    root.querySelector('#ebooks-count').textContent=`Hiển thị ${rows.length} / ${state.ebooks.length} eBook`;
  }
  function requestRows() {
    return state.requests.length ? pager.slice('ebook-requests',state.requests).map(row => `<tr><td><strong>${esc(row.email)}</strong></td><td>${esc(row.ten_sach)}</td><td>${date(row.requested_at)}</td><td><span class="ebooks-pill ${row.status==='pending'?'amber':row.status==='approved'?'green':'gray'}">${esc(statusText[row.status] || row.status)}</span></td><td class="ebooks-right">${row.status==='pending' ? `<button type="button" class="ebooks-link" data-action="approve" data-id="${row.request_id}">Duyệt</button><button type="button" class="ebooks-link danger" data-action="reject" data-id="${row.request_id}">Từ chối</button>` : '—'}</td></tr>`).join('') : '<tr><td colspan="5" class="ebooks-empty">Chưa có yêu cầu mượn.</td></tr>';
  }
  function grantRows() {
    return state.grants.length ? pager.slice('ebook-grants',state.grants).map(row => {
      const active=!row.revoked_at && new Date(String(row.expires_at).replace(' ','T')+'Z')>new Date();
      return `<tr><td><strong>${esc(row.email)}</strong></td><td>${esc(row.ten_sach)}</td><td>${date(row.granted_at)}</td><td>${date(row.expires_at)}</td><td><span class="ebooks-pill ${active?'green':'gray'}">${row.revoked_at?'Đã thu hồi':active?'Còn hiệu lực':'Hết hạn'}</span></td><td class="ebooks-right">${active?`<button type="button" class="ebooks-link danger" data-action="revoke" data-id="${row.access_id}">Thu hồi</button>`:'—'}</td></tr>`;
    }).join('') : '<tr><td colspan="6" class="ebooks-empty">Chưa cấp quyền đọc.</td></tr>';
  }
  function detailHtml() {
    const row=state.detail;
    return `<button type="button" class="ebooks-back" data-action="back">← Danh sách eBook</button><div class="ebooks-head"><div><h2>${esc(row.ten_sach)}</h2><p>Thông tin eBook và lịch sử các phiên bản PDF.</p></div><div class="ebooks-actions"><button type="button" class="btn outline" data-action="edit">Sửa thông tin</button><button type="button" class="btn" data-action="upload-pdf">Tải PDF mới</button></div></div><div class="ebooks-detail-grid"><section class="ebooks-card"><h3>Thông tin eBook</h3><div class="ebooks-summary">${cover(row,true)}<dl><dt>Mã sách</dt><dd>${esc(row.ma_sach)}</dd><dt>Quyền truy cập</dt><dd>${mode(row)}</dd><dt>Hiển thị</dt><dd>${isActive(row)?'Có':'Không'}</dd><dt>Phiên bản PDF</dt><dd>${row.versions.length}</dd></dl></div></section><section class="ebooks-card"><h3>Quản lý phiên bản</h3><p class="ebooks-muted">${row.versions.length?'Mỗi lần tải PDF sẽ tạo phiên bản mới. Các bản cũ vẫn được lưu lại.':'Chưa có PDF. Tải phiên bản đầu tiên để độc giả có thể đọc.'}</p><p class="ebooks-muted">Chỉ nhận tệp PDF tối đa 20 MB.</p></section><section class="ebooks-card ebooks-versions"><div class="ebooks-card-head"><h3>Phiên bản PDF</h3><button type="button" class="btn outline" data-action="upload-pdf">Tải PDF mới</button></div><div class="ebooks-table-wrap"><table><thead><tr><th>PHIÊN BẢN</th><th>DUNG LƯỢNG</th><th>NGÀY TẢI</th><th></th></tr></thead><tbody>${row.versions.length?pager.slice('ebook-versions',row.versions).map(file=>`<tr><td><strong>PDF v${esc(file.file_version)}</strong></td><td>${(Number(file.size_bytes)/1048576).toFixed(1)} MB</td><td>${date(file.created_at)}</td><td class="ebooks-right"><a class="ebooks-link" href="#/reader/${file.ebook_file_id}">Đọc PDF →</a></td></tr>`).join(''):'<tr><td colspan="4" class="ebooks-empty">Chưa có phiên bản PDF.</td></tr>'}</tbody></table></div></section></div>`;
  }
  function listHtml() {
    return `<div class="ebooks-head"><div><h2>Quản lý sách điện tử</h2><p>Theo dõi eBook, phiên bản PDF và quyền đọc của độc giả.</p></div><button type="button" class="btn" data-action="add">＋ Thêm eBook</button></div><div class="ebooks-stats"><div><span>Tổng eBook</span><strong>${state.ebooks.length}</strong><small>Đầu sách trong thư viện số</small></div><div><span>Đã có PDF</span><strong>${state.ebooks.filter(row=>row.latest_version).length}</strong><small>Sẵn sàng cho độc giả</small></div><div><span>Chờ duyệt</span><strong>${pendingCount()}</strong><small>Yêu cầu mượn eBook</small></div><div><span>Quyền đọc còn hiệu lực</span><strong>${activeGrants()}</strong><small>Độc giả được cấp quyền</small></div></div><div class="ebooks-tabs" role="tablist" aria-label="Quản lý eBook"><button type="button" role="tab" aria-selected="${state.tab==='books'}" class="${state.tab==='books'?'active':''}" data-tab="books">Danh sách eBook <b>${state.ebooks.length}</b></button><button type="button" role="tab" aria-selected="${state.tab==='requests'}" class="${state.tab==='requests'?'active':''}" data-tab="requests">Yêu cầu mượn <b>${pendingCount()}</b></button><button type="button" role="tab" aria-selected="${state.tab==='grants'}" class="${state.tab==='grants'?'active':''}" data-tab="grants">Quyền đọc <b>${activeGrants()}</b></button></div>${state.tab==='books'?`<section class="ebooks-card"><div class="ebooks-card-head"><div><h3>Danh sách eBook</h3><p>Chọn một đầu sách để quản lý ảnh bìa và các phiên bản PDF.</p></div></div><div class="ebooks-filters"><input class="input" id="ebooks-query" type="search" placeholder="Tìm theo tên hoặc mã sách…" value="${esc(state.query)}" aria-label="Tìm eBook"><select class="select" id="ebooks-mode" aria-label="Quyền truy cập"><option value="all">Tất cả quyền truy cập</option><option value="public" ${state.mode==='public'?'selected':''}>Công khai</option><option value="restricted" ${state.mode==='restricted'?'selected':''}>Cần mượn</option></select><select class="select" id="ebooks-status" aria-label="Tình trạng"><option value="all">Tất cả tình trạng</option><option value="ready" ${state.status==='ready'?'selected':''}>Đã có PDF</option><option value="empty" ${state.status==='empty'?'selected':''}>Chưa có PDF</option><option value="inactive" ${state.status==='inactive'?'selected':''}>Đang ẩn</option></select></div><div class="ebooks-table-wrap"><table><thead><tr><th>SÁCH ĐIỆN TỬ</th><th>PHIÊN BẢN</th><th>TRUY CẬP</th><th>HIỂN THỊ</th><th></th></tr></thead><tbody id="ebooks-rows"></tbody></table></div><div class="ebooks-foot" id="ebooks-count"></div></section>`:state.tab==='requests'?`<section class="ebooks-card"><div class="ebooks-card-head"><div><h3>Yêu cầu mượn điện tử</h3><p>Duyệt quyền đọc đối với các eBook yêu cầu mượn.</p></div></div><div class="ebooks-table-wrap"><table><thead><tr><th>ĐỘC GIẢ</th><th>EBOOK</th><th>NGÀY GỬI</th><th>TRẠNG THÁI</th><th></th></tr></thead><tbody>${requestRows()}</tbody></table></div></section>`:`<section class="ebooks-card"><div class="ebooks-card-head"><div><h3>Quyền đọc điện tử</h3><p>Xem và thu hồi quyền đọc đã cấp cho độc giả.</p></div></div><div class="ebooks-table-wrap"><table><thead><tr><th>ĐỘC GIẢ</th><th>EBOOK</th><th>NGÀY CẤP</th><th>HẾT HẠN</th><th>TRẠNG THÁI</th><th></th></tr></thead><tbody>${grantRows()}</tbody></table></div></section>`}`;
  }
  function render() {
    if(signal.aborted)return;
    root.innerHTML=(state.detail?detailHtml():listHtml())+'<dialog class="ebooks-dialog" id="ebooks-dialog" aria-labelledby="ebooks-dialog-title"><div class="ebooks-dialog-head"><h3 id="ebooks-dialog-title"></h3><button type="button" class="ebooks-close" data-action="close" aria-label="Đóng">×</button></div><div id="ebooks-dialog-content"></div></dialog>';
    if(state.detail)pager.mount(root.querySelector('.ebooks-versions .ebooks-table-wrap'),'ebook-versions',state.detail.versions.length,render);
    if(!state.detail){if(state.tab==='books')renderRows();else pager.mount(root.querySelector('.ebooks-table-wrap'),state.tab==='requests'?'ebook-requests':'ebook-grants',state.tab==='requests'?state.requests.length:state.grants.length,render);}
  }
  function openModal(title,html){const dialog=root.querySelector('#ebooks-dialog');dialog.querySelector('#ebooks-dialog-title').textContent=title;dialog.querySelector('#ebooks-dialog-content').innerHTML=html;dialog.addEventListener('close',()=>{if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}},{once:true});dialog.showModal();}
  function closeModal(){root.querySelector('#ebooks-dialog')?.close();if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}}
  function bookForm(row=null){
    const options=state.books.filter(book=>!state.ebooks.some(ebook=>Number(ebook.sach_id)===Number(book.sach_id)&&Number(ebook.ebook_id)!==Number(row?.ebook_id)));
    if(!row&&!options.length){toast('Không còn đầu sách chưa có eBook.');return;}
    openModal(row?'Sửa thông tin eBook':'Thêm eBook',`<form id="ebooks-book-form"><div class="ebooks-dialog-body"><label>Đầu sách *<select class="select" name="sach_id" required ${row?'disabled':''}><option value="">Chọn đầu sách trong kho</option>${options.map(book=>`<option value="${book.sach_id}" ${Number(row?.sach_id)===Number(book.sach_id)?'selected':''}>${esc(book.ten_sach)} · ${esc(book.ma_sach)}</option>`).join('')}</select></label><div class="ebooks-field"><span>Ảnh bìa sách <small>(không bắt buộc)</small></span><div class="ebooks-cover-picker"><div class="ebooks-preview" id="ebooks-preview">${row?cover(row,true):'<span>Chưa có ảnh</span>'}</div><div><input type="file" name="cover" id="ebooks-cover-input" accept="image/jpeg,image/png,image/webp"><small>JPG, PNG hoặc WebP · tối đa 5 MB. Ảnh vuông được hiển thị đầy đủ.</small><button type="button" class="ebooks-link danger" id="ebooks-remove-cover" ${row?.cover_path?'':'hidden'}>Bỏ ảnh bìa</button></div></div></div><label>Quyền truy cập *<select class="select" name="access_mode" required><option value="restricted" ${row?.access_mode!=='public'?'selected':''}>Cần mượn — quản trị viên duyệt</option><option value="public" ${row?.access_mode==='public'?'selected':''}>Công khai — đọc trực tiếp</option></select></label><label class="ebooks-check"><input type="checkbox" name="active" ${row&&!isActive(row)?'':'checked'}> Hiển thị eBook trong thư viện số</label><p class="ebooks-hint">Sau khi tạo eBook, mở trang chi tiết để tải PDF phiên bản đầu tiên.</p><p class="ebooks-error" role="alert"></p></div><div class="ebooks-dialog-actions"><button type="button" class="btn outline" data-action="close">Hủy</button><button type="submit" class="btn">${row?'Lưu thay đổi':'Tạo eBook'}</button></div></form>`);
    const remove=root.querySelector('#ebooks-remove-cover');
    remove?.addEventListener('click',()=>{const form=root.querySelector('#ebooks-book-form');form.dataset.removeCover='1';form.querySelector('#ebooks-cover-input').value='';root.querySelector('#ebooks-preview').innerHTML='<span>Chưa có ảnh</span>';remove.hidden=true;if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}});
  }
  function pdfForm(){openModal('Tải phiên bản PDF',`<form id="ebooks-pdf-form"><div class="ebooks-dialog-body"><p class="ebooks-muted">${esc(state.detail.ten_sach)}</p><label>Tệp PDF *<input class="input" name="pdf" type="file" accept="application/pdf,.pdf" required></label><p class="ebooks-hint">Chỉ nhận PDF tối đa 20 MB. Mỗi lần tải lên tạo một phiên bản mới.</p><p class="ebooks-error" role="alert"></p></div><div class="ebooks-dialog-actions"><button type="button" class="btn outline" data-action="close">Hủy</button><button type="submit" class="btn">Tạo phiên bản</button></div></form>`);}

  root.addEventListener('input',event=>{if(event.target.id==='ebooks-query'){state.query=event.target.value;pager.reset('ebooks');renderRows();}});
  root.addEventListener('change',event=>{
    if(event.target.id==='ebooks-mode'){state.mode=event.target.value;pager.reset('ebooks');renderRows();}
    if(event.target.id==='ebooks-status'){state.status=event.target.value;pager.reset('ebooks');renderRows();}
    if(event.target.id==='ebooks-cover-input'){
      const file=event.target.files[0];if(!file)return;
      const error=root.querySelector('#ebooks-book-form .ebooks-error');
      if(!imageTypes.includes(file.type)||file.size>5*1024*1024||file.size<1){
        event.target.value='';error.textContent='Ảnh bìa phải là JPG, PNG hoặc WebP, tối đa 5 MB.';
        if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
        root.querySelector('#ebooks-preview').innerHTML=state.detail?cover(state.detail,true):'<span>Chưa có ảnh</span>';
        root.querySelector('#ebooks-book-form').dataset.removeCover='';
        root.querySelector('#ebooks-remove-cover').hidden=!state.detail?.cover_path;
        return;
      }
      error.textContent='';if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(file);
      const image=document.createElement('img');image.src=previewUrl;image.alt='Xem trước ảnh bìa';image.className='ebooks-cover large';
      root.querySelector('#ebooks-preview').replaceChildren(image);
      root.querySelector('#ebooks-book-form').dataset.removeCover='';
      root.querySelector('#ebooks-remove-cover').hidden=false;
    }
  });
  root.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button||!root.contains(button))return;
    if(button.dataset.tab){state.tab=button.dataset.tab;render();return;}
    const action=button.dataset.action;
    if(action==='add'){bookForm();return;}
    if(action==='edit'){bookForm(state.detail);return;}
    if(action==='upload-pdf'){pdfForm();return;}
    if(action==='close'){closeModal();return;}
    if(action==='back'){state.detail=null;render();return;}
    if(action==='detail'){
      button.disabled=true;try{state.detail=(await request('/ebooks/'+button.dataset.id,{signal})).data;render();}catch(error){if(!signal.aborted)toast(message(error));}return;
    }
    if(['approve','reject','revoke'].includes(action)){
      const row=action==='revoke'?state.grants.find(item=>String(item.access_id)===button.dataset.id):state.requests.find(item=>String(item.request_id)===button.dataset.id);
      if(!row)return;
      const prompt=action==='approve'?`Duyệt yêu cầu mượn eBook của ${row.email}?`:action==='reject'?`Từ chối yêu cầu mượn eBook của ${row.email}?`:`Thu hồi quyền đọc eBook của ${row.email}?`;
      if(!confirm(prompt))return;
      button.disabled=true;
      try{if(action==='revoke')await request('/ebooks/'+row.ebook_id+'/revoke',{method:'POST',body:{tai_khoan_id:row.tai_khoan_id},signal});else await request('/ebook-requests/'+row.request_id,{method:'POST',body:{approve:action==='approve'},signal});await load();toast('Đã cập nhật quyền đọc eBook.');}
      catch(error){if(!signal.aborted){button.disabled=false;toast(message(error));}}
    }
  });
  root.addEventListener('submit',async event=>{
    const form=event.target;if(!['ebooks-book-form','ebooks-pdf-form'].includes(form.id))return;
    event.preventDefault();const button=form.querySelector('[type=submit]');const alert=form.querySelector('.ebooks-error');button.disabled=true;alert.textContent='';
    try{
      if(form.id==='ebooks-book-form'){
        const file=form.querySelector('#ebooks-cover-input').files[0];
        if(file&&(!imageTypes.includes(file.type)||file.size>5*1024*1024||file.size<1))throw new Error('Ảnh bìa phải là JPG, PNG hoặc WebP, tối đa 5 MB.');
        const values=new FormData(form);const id=state.detail?.ebook_id;
        const result=await request(id?'/ebooks/'+id:'/ebooks',{method:id?'PUT':'POST',body:{sach_id:id?Number(state.detail.sach_id):Number(values.get('sach_id')),access_mode:values.get('access_mode'),active:values.has('active')?1:0},signal});
        const ebookId=result.data.ebook_id;let coverError=null;
        try{if(file){const payload=new FormData();payload.append('cover',file);await request('/ebooks/'+ebookId+'/cover',{method:'POST',body:payload,signal});}else if(form.dataset.removeCover==='1'&&id)await request('/ebooks/'+ebookId+'/cover',{method:'DELETE',signal});}catch(error){coverError=error;}
        closeModal();state.detail=(await request('/ebooks/'+ebookId,{signal})).data;await load();
        toast(coverError?'Đã lưu eBook nhưng ảnh bìa chưa cập nhật: '+message(coverError):id?'Đã cập nhật eBook.':'Đã tạo eBook.');
      }else{
        const file=form.querySelector('[name=pdf]').files[0];
        if(!file||file.size>20*1024*1024||file.size<5||(!file.name.toLowerCase().endsWith('.pdf')&&file.type!=='application/pdf'))throw new Error('Chọn PDF hợp lệ, tối đa 20 MB.');
        const payload=new FormData();payload.append('pdf',file);
        await request('/ebooks/'+state.detail.ebook_id+'/files',{method:'POST',body:payload,signal});closeModal();await load();toast('Đã tải phiên bản PDF mới.');
      }
    }catch(error){if(!signal.aborted){alert.textContent=message(error);button.disabled=false;}}
  });
  signal.addEventListener('abort',()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);},{once:true});
  try{await load();}catch(error){if(!signal.aborted)root.innerHTML=`<p class="ebooks-error" role="alert">${esc(message(error))}</p>`;}
}
