import {request} from '../../shared/api.js';
import {pagedTable} from '../shared/pagination.js';
import {esc} from '../shared/forms.js';

export async function mountEbookLoans({container,signal}) {
  const {data}=await request('/ebooks?active=1',{signal});
  if(signal.aborted)return;
  const section=document.createElement('section');
  section.className='ebooks-card';
  const heading=document.createElement('h3');
  heading.className='ebooks-card-head';
  heading.textContent='Ebook đang hoạt động';
  section.append(heading);
  container.replaceChildren(section);
  pagedTable(section,data,[['ma_sach','Mã sách'],['ten_sach','Tên Ebook']],[['Chi tiết',openBook]]);
  let revision=0;
  async function openBook(book){
    const current=++revision;
    const {data:ebook}=await request('/ebooks/'+book.ebook_id,{signal});
    if(signal.aborted || current!==revision)return;
    const detail=document.createElement('section');
    detail.className='ebook-loan-detail';
    const versions=ebook.versions;
    detail.innerHTML=`<header><div><h2>${esc(ebook.ten_sach)}</h2><p>Mã sách: ${esc(book.ma_sach)}</p></div>
      <button class="btn outline" type="button" data-back>← Quay lại danh sách</button></header>
      <form class="ebooks-card"><fieldset><legend>Thiết lập quyền đọc</legend><div class="ebook-options">
        <label class="ebook-option"><span>Cho phép độc giả tải PDF</span><input type="checkbox" name="download"></label>
        <label class="ebook-option"><span>Gắn watermark UNILIB lên trang sách
        <small>Dấu nhận diện xuất hiện cả trong ảnh chụp màn hình.</small></span><input type="checkbox" name="watermark"></label>
      </div></fieldset><div class="ebook-save"><span role="status"></span><button class="btn" type="submit">Lưu thiết lập</button></div></form>
      <section class="ebooks-card"><div class="ebook-preview-head"><h3>Nội dung Ebook</h3>
      ${versions.length ? '<label>Phiên bản PDF <select class="select"></select></label></div><iframe title="Nội dung Ebook" class="ebooks-inline-reader"></iframe>' : '</div><p class="ebooks-empty">Ebook chưa có nội dung PDF.</p>'}</section>`;
    container.replaceChildren(detail);
    const form=detail.querySelector('form');
    const configured=ebook.allow_download!=null && ebook.watermark_enabled!=null;
    if(!configured){
      for(const control of form.elements)control.disabled=true;
      form.querySelector('[role=status]').textContent='Khởi động lại bằng MO_APP.ps1 để cập nhật cơ sở dữ liệu và chỉnh thiết lập.';
    }
    form.elements.download.checked=Boolean(Number(ebook.allow_download));
    form.elements.watermark.checked=Boolean(Number(ebook.watermark_enabled??1));
    detail.querySelector('[data-back]').onclick=()=>container.replaceChildren(section);
    function preview(){
      const select=detail.querySelector('select');
      if(select)detail.querySelector('iframe').src='/api/ebook-files/'+select.value+'/content';
    }
    if(versions.length){
      const select=detail.querySelector('select');
      for(const file of versions)select.add(new Option('Phiên bản '+file.file_version,file.ebook_file_id));
      select.onchange=preview;preview();
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      const save=form.querySelector('button'),status=form.querySelector('[role=status]');
      save.disabled=true;status.textContent='';
      try{
        await request('/ebooks/'+ebook.ebook_id+'/protection',{method:'PUT',body:{
          allow_download:form.elements.download.checked,watermark_enabled:form.elements.watermark.checked
        },signal});
        if(!signal.aborted){status.textContent='Đã lưu thiết lập.';preview();}
      }catch(error){if(!signal.aborted)status.textContent=error.message;}
      finally{save.disabled=false;}
    };
  }
}
