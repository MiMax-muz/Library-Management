import {request} from '../../shared/api.js';
import {esc} from '../shared/forms.js';
import {toast} from '../../shared/ui.js';
import {createPager} from '../shared/pagination.js';

const safeCover = /^\/api\/ebooks\/covers\/[a-f0-9]{32}\.(?:jpg|png|webp)$/;
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const message = error => error?.message || 'Không thể hoàn tất thao tác.';
const cover = (row, large = false) => safeCover.test(row.cover_path || '')
  ? `<img class="ebooks-cover${large ? ' large' : ''}" src="${esc(row.cover_path)}" alt="Bìa eBook ${esc(row.ten_sach)}" loading="lazy">`
  : `<span class="ebooks-cover ebooks-cover-empty${large ? ' large' : ''}" aria-label="Chưa có ảnh bìa">${esc((row.ten_sach || '?').charAt(0).toLocaleUpperCase('vi'))}</span>`;
const isActive = row => Number(row.active) === 1;
const mode = row => row.access_mode === 'public' ? '<span class="ebooks-pill green">Công khai</span>' : '<span class="ebooks-pill amber">Cần mượn</span>';

export async function mountAdmin({container,signal}) {
  container.replaceChildren();
  const root = document.createElement('div');
  root.className = 'ebooks-admin books-page';
  const content = container.closest('.content');
  content?.classList.add('books-content');
  signal.addEventListener('abort', () => content?.classList.remove('books-content'), {once:true});
  container.append(root);
  const pager = createPager();
  const state = {ebooks:[], books:[], detail:null, query:''};
  let previewUrl = null;
  root.innerHTML = '<p class="ebooks-muted">Đang tải sách điện tử…</p>';



  async function load() {
    const [ebooks, books] = await Promise.all([request('/ebooks',{signal}), request('/books',{signal})]);
    if (signal.aborted) return;
    state.ebooks = ebooks.data;
    state.books = books.data;
    if (state.detail) state.detail=(await request('/ebooks/'+state.detail.ebook_id,{signal})).data;
    if (!signal.aborted) render();
  }

  function rowHtml(row) {
    const latest = row.latest_version;
    return `<tr><td><div class="ebooks-book-cell">${cover(row)}<span><strong>${esc(row.ten_sach)}</strong><small>${esc(row.ma_sach)}</small></span></div></td><td>${latest ? `Phiên bản ${esc(latest)}` : '<span class="ebooks-muted">Chưa có PDF</span>'}</td><td>${mode(row)}</td><td><span class="ebooks-pill ${isActive(row) ? 'green' : 'gray'}">${isActive(row) ? 'Đang hiển thị' : 'Đang ẩn'}</span></td><td class="ebooks-right"><button type="button" class="ebooks-link" data-action="detail" data-id="${row.ebook_id}">Chi tiết →</button></td></tr>`;
  }
  function renderRows() {
    const body = root.querySelector('#ebooks-rows');
    if (!body) return;
    const keyword = state.query.trim().toLocaleLowerCase('vi');
    const rows = state.ebooks.filter(row => (row.ten_sach+' '+row.ma_sach).toLocaleLowerCase('vi').includes(keyword));
    body.innerHTML=rows.length ? pager.slice('ebooks',rows).map(rowHtml).join('') : '<tr><td colspan="5" class="ebooks-empty">Không tìm thấy eBook phù hợp.</td></tr>';
    pager.mount(body.closest('.books-table-wrap'),'ebooks',rows.length,renderRows);
    root.querySelector('#ebooks-count').textContent=`Hiển thị ${rows.length} / ${state.ebooks.length} eBook`;
  }

  function detailHtml() {
    const row=state.detail;
    const latestFile = row.versions[0];
    const versions = row.versions.length > 1 ? `<label>Phiên bản <select class="select" id="ebooks-version">${row.versions.map(file => `<option value="${Number(file.ebook_file_id)}">PDF v${esc(file.file_version)}</option>`).join('')}</select></label>` : '';
    return `<button type="button" class="ebooks-back" data-action="back">← Danh sách Ebook</button>
      <div class="ebooks-head"><div><h2>${esc(row.ten_sach)}</h2><p>${esc(row.ma_sach)}</p></div><button type="button" class="btn outline" data-action="edit">Sửa thông tin</button></div>
      <section class="ebooks-card"><div class="ebooks-card-head"><h3>Nội dung Ebook</h3>${versions}</div>
        ${latestFile ? `<iframe class="ebooks-inline-reader" title="Nội dung Ebook: ${esc(row.ten_sach)}" src="/api/ebook-files/${Number(latestFile.ebook_file_id)}/content#toolbar=0"></iframe>` : '<p class="ebooks-empty">Ebook này chưa có nội dung PDF.</p>'}
      </section>
      <section class="ebooks-card"><h3>Tải PDF lên</h3>
        <form id="ebooks-pdf-form"><label>Chọn tệp PDF (tối đa 20 MB)<input class="input" type="file" name="pdf" accept="application/pdf,.pdf" required></label>
          <p class="ebooks-error" role="alert"></p><button type="submit" class="btn">Tải PDF</button></form>
      </section>
      <section class="ebooks-card"><div class="ebooks-summary">${cover(row,true)}<dl><dt>Quyền truy cập</dt><dd>${mode(row)}</dd><dt>Hiển thị</dt><dd>${isActive(row)?'Có':'Không'}</dd></dl></div></section>`;
  }
  function listHtml() {
    return `<h1 class="heading books-list-title">Quản lý sách</h1>
      <section class="books-toolbar">
      <form id="ebooks-search" class="books-filter" role="search">
        <label class="books-field">Tìm Ebook<input class="input" type="search" name="q" value="${esc(state.query)}" placeholder="Tên sách hoặc mã sách"></label>
        <button class="btn" type="submit">Tìm kiếm</button>
      </form>
      <nav class="books-buttons books-search-actions" aria-label="Quản lý sách">
        <a class="btn outline" href="#/books">Sách</a>
        <a class="btn" href="#/ebooks" aria-current="page">Ebook</a>
        <button type="button" class="btn outline" data-action="add">+ Thêm Ebook</button>
      </nav>
    </section>
    <section class="books-card"><div class="books-section-head"><h3>Danh sách Ebook</h3><span id="ebooks-count"></span></div>
      <div class="books-table-wrap"><table class="books-table"><thead><tr><th>Sách điện tử</th><th>Phiên bản</th><th>Truy cập</th><th>Hiển thị</th><th></th></tr></thead><tbody id="ebooks-rows"></tbody></table></div>
    </section>`;
  }
  function render() {
    if(signal.aborted)return;
    root.innerHTML=(state.detail?detailHtml():listHtml())+'<dialog class="ebooks-dialog" id="ebooks-dialog" aria-labelledby="ebooks-dialog-title"><div class="ebooks-dialog-head"><h3 id="ebooks-dialog-title"></h3><button type="button" class="ebooks-close" data-action="close" aria-label="Đóng">×</button></div><div id="ebooks-dialog-content"></div></dialog>';
    if (!state.detail) renderRows();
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


  root.addEventListener('change',event=>{
    if(event.target.id==='ebooks-version'){
      root.querySelector('.ebooks-inline-reader').src = '/api/ebook-files/'+Number(event.target.value)+'/content#toolbar=0';
      return;
    }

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

    const action=button.dataset.action;
    if(action==='add'){bookForm();return;}
    if(action==='edit'){bookForm(state.detail);return;}
    if(action==='close'){closeModal();return;}
    if(action==='back'){state.detail=null;render();return;}
    if(action==='detail'){
      button.disabled=true;try{state.detail=(await request('/ebooks/'+button.dataset.id,{signal})).data;render();}catch(error){if(!signal.aborted)toast(message(error));}return;
    }

  });
  root.addEventListener('submit',async event=>{
    const form=event.target;
    if (form.id === 'ebooks-pdf-form') {
      event.preventDefault();
      const file=form.elements.pdf.files[0];const alert=form.querySelector('.ebooks-error');const button=form.querySelector('[type=submit]');
      alert.textContent='';
      if(!file||file.size<5||file.size>20*1024*1024){alert.textContent='Chọn PDF hợp lệ, tối đa 20 MB.';return;}
      button.disabled=true;
      try{await request('/ebooks/'+state.detail.ebook_id+'/files',{method:'POST',body:new FormData(form),signal});await load();toast('Đã tải PDF lên.');}
      catch(error){if(!signal.aborted){alert.textContent=message(error);button.disabled=false;}}
      return;
    }
    if (form.id === 'ebooks-search') {
      event.preventDefault();
      state.query = form.elements.q.value;
      pager.reset('ebooks');
      renderRows();
      return;
    }
    if(form.id!=='ebooks-book-form')return;
    event.preventDefault();const button=form.querySelector('[type=submit]');const alert=form.querySelector('.ebooks-error');button.disabled=true;alert.textContent='';
    try{
      const file=form.querySelector('#ebooks-cover-input').files[0];
      if(file&&(!imageTypes.includes(file.type)||file.size>5*1024*1024||file.size<1))throw new Error('Ảnh bìa phải là JPG, PNG hoặc WebP, tối đa 5 MB.');
      const values=new FormData(form);const id=state.detail?.ebook_id;
      const result=await request(id?'/ebooks/'+id:'/ebooks',{method:id?'PUT':'POST',body:{sach_id:id?Number(state.detail.sach_id):Number(values.get('sach_id')),access_mode:values.get('access_mode'),active:values.has('active')?1:0},signal});
      const ebookId=result.data.ebook_id;let coverError=null;
      try{if(file){const payload=new FormData();payload.append('cover',file);await request('/ebooks/'+ebookId+'/cover',{method:'POST',body:payload,signal});}else if(form.dataset.removeCover==='1'&&id)await request('/ebooks/'+ebookId+'/cover',{method:'DELETE',signal});}catch(error){coverError=error;}
      closeModal();state.detail=(await request('/ebooks/'+ebookId,{signal})).data;await load();
      toast(coverError?'Đã lưu eBook nhưng ảnh bìa chưa cập nhật: '+message(coverError):id?'Đã cập nhật eBook.':'Đã tạo eBook.');
    }catch(error){if(!signal.aborted){alert.textContent=message(error);button.disabled=false;}}
  });
  signal.addEventListener('abort',()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);},{once:true});
  try{await load();}catch(error){if(!signal.aborted)root.innerHTML=`<p class="ebooks-error" role="alert">${esc(message(error))}</p>`;}
}
