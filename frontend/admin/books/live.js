import { request } from '../../shared/api.js';
import { data, esc } from '../shared/forms.js';
import { currentUser } from '../../shared/session.js';
import { toast } from '../../shared/ui.js';
import { createPager } from '../shared/pagination.js';

const configs = {
  categories: { title: 'Thể loại', singular: 'thể loại', key: 'the_loai_id', label: 'ten_the_loai' },
  locations: { title: 'Vị trí', singular: 'vị trí', key: 'vi_tri_id', label: 'ma_vi_tri' },
  authors: { title: 'Tác giả', singular: 'tác giả', key: 'tac_gia_id', label: 'ho_ten' },
  publishers: { title: 'Nhà xuất bản', singular: 'nhà xuất bản', key: 'nha_xuat_ban_id', label: 'ten_nha_xuat_ban' },
};
const copyLabels = { available: 'Có sẵn', borrowed: 'Đang mượn', damaged: 'Hư hỏng', lost: 'Thất lạc' };
const filters = { q: '', category: '' };
const safeCover = /^(?:\/assets\/covers\/[a-zA-Z0-9_-]+\.svg|\/api\/books\/covers\/[a-f0-9]{32}\.(?:jpg|png|webp))$/;
const errorMessage = error => error?.message || 'Không thể hoàn tất thao tác.';
const findName = (rows, id, key, label) => rows.find(row => Number(row[key]) === Number(id))?.[label] || '—';
const money = value => value == null || value === '' ? '—' : new Intl.NumberFormat('vi-VN').format(Number(value)) + ' đ';

function options(rows, key, label, chosen, empty) {
  return `<option value="">${esc(empty)}</option>` + rows.map(row =>
    `<option value="${esc(row[key])}" ${String(row[key]) === String(chosen ?? '') ? 'selected' : ''}>${esc(row[label])}</option>`
  ).join('');
}
function cover(row, large = false) {
  const path = row.cover_path;
  return safeCover.test(path || '')
    ? `<img class="books-cover${large ? ' large' : ''}" src="${esc(path)}" alt="Bìa sách ${esc(row.ten_sach)}" loading="lazy">`
    : `<span class="books-cover books-cover-empty${large ? ' large' : ''}" aria-label="Chưa có ảnh bìa">${esc((row.ten_sach || '?').charAt(0).toLocaleUpperCase('vi'))}</span>`;
}
function pill(status) {
  const tone = { borrowed: ' amber', damaged: ' red', lost: ' gray' }[status] || '';
  return `<span class="books-pill${tone}">${esc(copyLabels[status] || 'Không rõ')}</span>`;
}

export async function mount({ container, params = {}, signal, view = 'list' }) {
  const manage = ['admin', 'librarian'].includes(currentUser()?.vai_tro);
  const root = document.createElement('div'); root.className = 'books-page'; container.replaceChildren(root);
  const pager = createPager();
  const catalog = {};
  let rows = [], book = null, modal = null, previewUrl = null;
  const loadCatalog = async () => {
    const result = await Promise.all(Object.keys(configs).map(type => data('/' + type, signal)));
    Object.assign(catalog, Object.fromEntries(Object.keys(configs).map((type, index) => [type, result[index]])));
  };
  const loadRows = async () => { rows = await data('/books?' + new URLSearchParams(filters), signal); };
  const loadBook = async () => { book = await data('/books/' + encodeURIComponent(params.id), signal); };
  await loadCatalog();
  if (view === 'list') await loadRows();
  if (view === 'detail' || view === 'edit') await loadBook();
  if (signal.aborted) return;
  container.closest('.content')?.classList.add('books-content');

  function modalContent(html) { modal.querySelector('.books-dialog-body').innerHTML = html; if (modal.dataset.kind === 'catalog') mountCatalogPager(modal.dataset.type); }
  function mountCatalogPager(type) { if (type) pager.mount(modal.querySelector('.books-table-wrap'), 'catalog-' + type, catalog[type].length, () => openCatalog(type)); }
  function closeModal() { if (modal?.open) modal.close(); }
  function openModal(title, html, kind) {
    closeModal();
    const previous = document.activeElement;
    const dialog = document.createElement('dialog'); dialog.className = 'books-dialog'; dialog.dataset.kind = kind;
    dialog.innerHTML = `<div class="books-dialog-head"><div><p class="books-eyebrow">${kind === 'delete' ? 'XÁC NHẬN THAO TÁC' : kind === 'copy' ? 'QUẢN LÝ BẢN SÁCH' : 'QUẢN LÝ DANH MỤC'}</p><h2>${esc(title)}</h2></div><button class="books-icon-btn" type="button" data-close aria-label="Đóng hộp thoại">×</button></div><div class="books-dialog-body">${html}</div>`;
    document.body.append(dialog);
    dialog.addEventListener('click', onModalClick); dialog.addEventListener('submit', onModalSubmit);
    dialog.addEventListener('close', () => { dialog.remove(); if (modal === dialog) modal = null; if (previous?.isConnected) previous.focus(); }, { once: true });
    dialog.showModal(); modal = dialog; dialog.querySelector('[data-close]')?.focus();
  }

  function catalogFields(type, item) {
    if (type === 'categories') return `<div class="books-form-grid"><label class="books-field">Mã thể loại *<input class="input" name="ma_the_loai" required maxlength="20" value="${esc(item.ma_the_loai || '')}" placeholder="Ví dụ: CNTT"></label><label class="books-field">Tên thể loại *<input class="input" name="ten_the_loai" required maxlength="100" value="${esc(item.ten_the_loai || '')}"></label></div>`;
    if (type === 'locations') return `<div class="books-form-grid"><label class="books-field">Thể loại *<select class="select" name="the_loai_id" required>${options(catalog.categories, 'the_loai_id', 'ten_the_loai', item.the_loai_id, 'Chọn thể loại')}</select></label><label class="books-field">Mã vị trí *<input class="input" name="ma_vi_tri" required maxlength="40" value="${esc(item.ma_vi_tri || '')}" placeholder="Ví dụ: CNTT-A1"></label><label class="books-field books-span">Mô tả vị trí *<input class="input" name="mo_ta" required maxlength="100" value="${esc(item.mo_ta || '')}" placeholder="Ví dụ: Kệ A1, tầng 2"></label></div><p class="books-help">Mã vị trí phải bắt đầu bằng mã thể loại, sau đó là dấu gạch ngang và mã kệ.</p>`;
    const key = type === 'authors' ? 'ho_ten' : 'ten_nha_xuat_ban';
    return `<label class="books-field">${type === 'authors' ? 'Họ tên' : 'Tên nhà xuất bản'} *<input class="input" name="${key}" required maxlength="100" value="${esc(item[key] || '')}"></label>`;
  }
  function catalogHtml(type, editId = '') {
    const cfg = configs[type], item = catalog[type].find(row => String(row[cfg.key]) === String(editId)) || {};
    const editing = Boolean(item[cfg.key]);
    return `<form class="books-catalog-form books-inset" data-type="${type}" data-id="${editing ? esc(editId) : ''}"><h3>${editing ? 'Sửa' : 'Thêm'} ${cfg.singular}</h3>${catalogFields(type, item)}<p class="books-error" role="alert"></p><div class="books-form-actions">${editing ? '<button class="btn outline" type="button" data-catalog-cancel>Hủy sửa</button>' : ''}<button class="btn" type="submit">${editing ? 'Lưu thay đổi' : 'Thêm ' + cfg.singular}</button></div></form>
      <div class="books-section-head"><h3>Danh sách ${cfg.title.toLocaleLowerCase('vi')}</h3><span>${catalog[type].length} mục</span></div>
      ${catalog[type].length ? `<div class="books-table-wrap"><table class="books-table"><thead><tr><th>${type === 'locations' ? 'Mã vị trí' : 'Tên'}</th>${type === 'categories' ? '<th>Mã</th>' : ''}${type === 'locations' ? '<th>Thể loại</th><th>Mô tả</th>' : ''}<th>Thao tác</th></tr></thead><tbody>${pager.slice('catalog-' + type, catalog[type]).map(row => `<tr><td><strong>${esc(row[cfg.label])}</strong></td>${type === 'categories' ? `<td>${esc(row.ma_the_loai)}</td>` : ''}${type === 'locations' ? `<td>${esc(findName(catalog.categories, row.the_loai_id, 'the_loai_id', 'ten_the_loai'))}</td><td>${esc(row.mo_ta || '—')}</td>` : ''}<td><div class="books-buttons"><button class="btn outline books-small" type="button" data-catalog-edit="${esc(row[cfg.key])}">Sửa</button><button class="btn danger books-small" type="button" data-catalog-delete="${esc(row[cfg.key])}">Xóa</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="books-empty">Chưa có mục nào.</p>'}`;
  }
  function openCatalog(type, editId = '') {
    if (!configs[type]) return;
    if (modal?.dataset.kind === 'catalog' && modal.dataset.type === type) modalContent(catalogHtml(type, editId));
    else { openModal(configs[type].title, catalogHtml(type, editId), 'catalog'); modal.dataset.type = type; }
    mountCatalogPager(type);
  }

  function listHtml() {
    return `<div class="books-head"><div><p class="books-eyebrow">DANH MỤC VÀ KHO SÁCH</p><h2>Sách / kho</h2><p>Tra cứu sách, quản lý danh mục và theo dõi từng bản sách trong kho.</p></div>${manage ? '<a class="btn" href="#/books/new">＋ Thêm sách</a>' : ''}</div>
      <section class="books-toolbar"><div class="books-section-head"><h3>Danh mục liên quan</h3>${manage ? `<div class="books-buttons">${Object.entries(configs).map(([type, cfg]) => `<button class="btn outline" type="button" data-catalog="${type}">${cfg.title}</button>`).join('')}</div>` : ''}</div><form id="books-filter" class="books-filter"><label class="books-field">Tìm sách<input class="input" name="q" value="${esc(filters.q)}" placeholder="Tên sách, mã sách hoặc ISBN"></label><label class="books-field">Thể loại<select class="select" name="category">${options(catalog.categories, 'the_loai_id', 'ten_the_loai', filters.category, 'Tất cả thể loại')}</select></label><button class="btn" type="submit">Tìm kiếm</button></form></section>
      <section class="books-card"><div class="books-section-head"><h3>Danh sách sách</h3><span>${rows.length} đầu sách</span></div>${rows.length ? `<div class="books-table-wrap"><table class="books-table"><thead><tr><th>Sách</th><th>Thể loại</th><th>ISBN</th><th>Bản sách</th><th>Trạng thái</th><th></th></tr></thead><tbody>${pager.slice('books', rows).map(row => { const available = Number(row.available) || 0, total = Number(row.total_copies) || 0; return `<tr><td><div class="books-book-cell">${cover(row)}<div><strong>${esc(row.ten_sach)}</strong><small>${esc(row.ma_sach)}</small></div></div></td><td>${esc(row.ten_the_loai)}</td><td>${esc(row.isbn || '—')}</td><td><b>${available}</b> / ${total} có sẵn</td><td>${available ? pill('available') : '<span class="books-pill amber">Hết bản có sẵn</span>'}</td><td><a class="btn outline books-small" href="#/books/${esc(row.sach_id)}">Chi tiết →</a></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="books-empty">Không có sách phù hợp. Hãy thử từ khóa hoặc thể loại khác.</p>'}</section>`;
  }

  function formHtml() {
    const row = book || {}, editing = view === 'edit';
    const authors = new Set((row.authors || []).map(author => Number(author.tac_gia_id)));
    return `<a class="books-back" href="${editing ? `#/books/${esc(row.sach_id)}` : '#/books'}">← ${editing ? 'Về chi tiết sách' : 'Về danh sách sách'}</a><div class="books-head"><div><p class="books-eyebrow">THÔNG TIN ĐẦU SÁCH</p><h2>${editing ? 'Sửa sách' : 'Thêm sách'}</h2><p>${editing ? 'Chỉnh sửa thông tin chung của đầu sách.' : 'Nhập thông tin đầu sách. Bản sách vật lý được thêm ở trang chi tiết.'}</p></div></div>
      <form id="books-form" class="books-card books-form-card"><h3>Thông tin cơ bản</h3><div class="books-form-grid">
        <label class="books-field">Mã sách *<input class="input" name="ma_sach" required maxlength="32" value="${esc(row.ma_sach || '')}" placeholder="Ví dụ: BK-006"></label><label class="books-field">Tên sách *<input class="input" name="ten_sach" required maxlength="255" value="${esc(row.ten_sach || '')}"></label>
        <label class="books-field">Thể loại *<select class="select" name="the_loai_id" required>${options(catalog.categories, 'the_loai_id', 'ten_the_loai', row.the_loai_id, 'Chọn thể loại')}</select></label><label class="books-field">ISBN<input class="input" name="isbn" maxlength="20" value="${esc(row.isbn || '')}"></label>
        <label class="books-field">Nhà xuất bản<select class="select" name="nha_xuat_ban_id">${options(catalog.publishers, 'nha_xuat_ban_id', 'ten_nha_xuat_ban', row.nha_xuat_ban_id, 'Chưa chọn')}</select></label><label class="books-field">Năm xuất bản<input class="input" name="nam_xuat_ban" type="number" min="1" max="9999" value="${esc(row.nam_xuat_ban ?? '')}"></label>
        <label class="books-field">Giá bìa (đ)<input class="input" name="gia_bia" type="number" min="0" max="999999999999" step="1" value="${esc(row.gia_bia ?? '')}"></label><label class="books-field">Lưu hành<select class="select" name="dang_luu_hanh"><option value="1" ${Number(row.dang_luu_hanh ?? 1) === 1 ? 'selected' : ''}>Có</option><option value="0" ${Number(row.dang_luu_hanh ?? 1) === 0 ? 'selected' : ''}>Ngừng</option></select></label>
        <div class="books-field books-span"><span>Tác giả</span><div class="books-checks">${catalog.authors.map(author => `<label><input type="checkbox" name="author_ids" value="${esc(author.tac_gia_id)}" ${authors.has(Number(author.tac_gia_id)) ? 'checked' : ''}> ${esc(author.ho_ten)}</label>`).join('') || '<span>Chưa có tác giả. Hãy tạo từ trang danh sách.</span>'}</div></div>
        <label class="books-field books-span">Mô tả<textarea class="input books-textarea" name="mo_ta" maxlength="3000">${esc(row.mo_ta || '')}</textarea></label>
        <div class="books-field books-span"><span>Ảnh bìa (không bắt buộc)</span><div class="books-cover-upload"><div class="books-cover-preview">${cover(row, true)}</div><div><input class="input" id="books-cover-input" name="cover" type="file" accept="image/jpeg,image/png,image/webp"><p class="books-help">JPG, PNG hoặc WebP, tối đa 5 MB. Ảnh vuông sẽ hiển thị trọn vẹn trong khung bìa dọc. Để trống nếu không muốn thay ảnh hiện tại.</p></div></div></div>
      </div><p class="books-error" role="alert"></p><div class="books-form-actions"><a class="btn outline" href="${editing ? `#/books/${esc(row.sach_id)}` : '#/books'}">Hủy</a><button class="btn" type="submit">${editing ? 'Lưu thay đổi' : 'Tạo sách'}</button></div></form>`;
  }

  function detailHtml() {
    const copies = book.copies || [];
    const available = copies.filter(copy => copy.tinh_trang === 'available' && Number(copy.dang_luu_hanh) && Number(book.dang_luu_hanh)).length;
    const authors = (book.authors || []).map(author => author.ho_ten).join(', ') || '—';
    return `<a class="books-back" href="#/books">← Về danh sách sách</a><div class="books-head"><div><p class="books-eyebrow">CHI TIẾT ĐẦU SÁCH</p><h2>${esc(book.ten_sach)}</h2><p>Mã sách ${esc(book.ma_sach)} · ${esc(findName(catalog.categories, book.the_loai_id, 'the_loai_id', 'ten_the_loai'))}</p></div>${manage ? `<div class="books-buttons"><a class="btn outline" href="#/books/${esc(book.sach_id)}/edit">Sửa sách</a><button class="btn danger" type="button" data-delete-book>Xóa sách</button></div>` : ''}</div>
      <div class="books-detail-grid"><div><section class="books-card"><div class="books-section-head"><h3>Thông tin sách</h3>${Number(book.dang_luu_hanh) ? available ? pill('available') : '<span class="books-pill amber">Hết bản có sẵn</span>' : '<span class="books-pill gray">Ngừng lưu hành</span>'}</div><div class="books-meta">
        <div><span>Tác giả</span><strong>${esc(authors)}</strong></div><div><span>Nhà xuất bản</span><strong>${esc(findName(catalog.publishers, book.nha_xuat_ban_id, 'nha_xuat_ban_id', 'ten_nha_xuat_ban'))}</strong></div><div><span>ISBN</span><strong>${esc(book.isbn || '—')}</strong></div><div><span>Năm xuất bản</span><strong>${esc(book.nam_xuat_ban || '—')}</strong></div><div><span>Thể loại</span><strong>${esc(findName(catalog.categories, book.the_loai_id, 'the_loai_id', 'ten_the_loai'))}</strong></div><div><span>Giá bìa</span><strong>${esc(money(book.gia_bia))}</strong></div></div><hr><h4>Mô tả</h4><p class="books-description">${esc(book.mo_ta || 'Chưa có mô tả.')}</p></section>
        <section class="books-card"><div class="books-section-head"><div><h3>Bản sách trong kho</h3><span>Quản lý từng cuốn sách vật lý.</span></div>${manage ? '<button class="btn" type="button" data-copy-new>＋ Thêm bản sách</button>' : ''}</div><div class="books-stats"><div><strong>${copies.length}</strong><span>Tổng số bản</span></div><div><strong>${available}</strong><span>Có thể cho mượn</span></div></div>
          ${copies.length ? `<div class="books-table-wrap"><table class="books-table"><thead><tr><th>Mã bản</th><th>Vị trí</th><th>Trạng thái</th><th>Lưu hành</th>${manage ? '<th>Thao tác</th>' : ''}</tr></thead><tbody>${pager.slice('book-copies', copies).map(copy => `<tr><td><strong>${esc(copy.ma_ban_sach)}</strong></td><td>${esc(copy.ma_vi_tri)}</td><td>${pill(copy.tinh_trang)}</td><td>${Number(copy.dang_luu_hanh) ? 'Có' : 'Không'}</td>${manage ? `<td><div class="books-buttons"><button class="btn outline books-small" type="button" data-copy-edit="${esc(copy.ban_sach_id)}" ${copy.tinh_trang === 'borrowed' ? 'disabled title="Bản đang mượn"' : ''}>Sửa</button><button class="btn danger books-small" type="button" data-copy-delete="${esc(copy.ban_sach_id)}" ${copy.tinh_trang === 'borrowed' ? 'disabled title="Bản đang mượn"' : ''}>Xóa</button></div></td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="books-empty">Chưa có bản sách nào.</p>'}</section></div>
        <aside class="books-card books-aside">${cover(book, true)}<p>Ảnh bìa của sách.</p><span class="books-pill gray">${esc(book.ma_sach)}</span></aside></div>`;
  }

  function copyHtml(copy = {}) {
    const locations = catalog.locations.filter(row => Number(row.the_loai_id) === Number(book.the_loai_id));
    return `<form id="books-copy-form" data-id="${esc(copy.ban_sach_id || '')}"><p class="books-muted">${esc(book.ten_sach)} · ${esc(book.ma_sach)}</p><div class="books-form-grid"><label class="books-field">Mã bản sách *<input class="input" name="ma_ban_sach" required maxlength="40" value="${esc(copy.ma_ban_sach || '')}"></label><label class="books-field">Vị trí *<select class="select" name="vi_tri_id" required>${options(locations, 'vi_tri_id', 'ma_vi_tri', copy.vi_tri_id, locations.length ? 'Chọn vị trí' : 'Chưa có vị trí phù hợp')}</select></label><label class="books-field">Tình trạng<select class="select" name="tinh_trang"><option value="available" ${copy.tinh_trang === 'available' ? 'selected' : ''}>Có sẵn</option><option value="damaged" ${copy.tinh_trang === 'damaged' ? 'selected' : ''}>Hư hỏng</option><option value="lost" ${copy.tinh_trang === 'lost' ? 'selected' : ''}>Thất lạc</option></select></label><label class="books-field">Lưu hành<select class="select" name="dang_luu_hanh"><option value="1" ${Number(copy.dang_luu_hanh ?? 1) === 1 ? 'selected' : ''}>Có</option><option value="0" ${Number(copy.dang_luu_hanh ?? 1) === 0 ? 'selected' : ''}>Không</option></select></label></div><p class="books-help">Vị trí được lọc theo thể loại của sách. Có thể tạo vị trí mới ở trang danh sách.</p><p class="books-error" role="alert"></p><div class="books-form-actions"><button class="btn outline" type="button" data-close>Hủy</button><button class="btn" type="submit">${copy.ban_sach_id ? 'Lưu bản sách' : 'Thêm bản sách'}</button></div></form>`;
  }
  function deleteHtml() {
    const count = book.copies.length;
    return `<div class="books-warning" role="alert"><strong>${count ? 'Chưa thể xóa đầu sách này' : 'Bạn có chắc muốn xóa sách này?'}</strong><p><b>${esc(book.ten_sach)}</b> · ${esc(book.ma_sach)}</p><p>${count ? `Sách còn ${count} bản trong kho. Hãy xử lý các bản sách trước khi xóa đầu sách.` : 'Sau khi xác nhận, đầu sách sẽ bị xóa khỏi hệ thống. Thao tác này không thể hoàn tác.'}</p></div><p class="books-error" role="alert"></p><div class="books-form-actions"><button class="btn outline" type="button" data-close>${count ? 'Đóng' : 'Hủy'}</button>${count ? '' : '<button class="btn danger" type="button" data-confirm-delete>Xóa sách</button>'}</div>`;
  }
  function render() { if (signal.aborted) return; root.innerHTML = view === 'list' ? listHtml() : view === 'detail' ? detailHtml() : formHtml(); if (view === 'list') pager.mount(root.querySelector('.books-card .books-table-wrap'), 'books', rows.length, render); if (view === 'detail') pager.mount(root.querySelector('.books-detail-grid .books-table-wrap'), 'book-copies', book.copies.length, render); }
  async function pending(form, task) {
    const button = form.querySelector('[type="submit"]'), alert = form.querySelector('.books-error');
    if (alert) alert.textContent = ''; if (button) button.disabled = true;
    try { await task(); } catch (error) { if (!signal.aborted && error?.name !== 'AbortError') { if (alert) alert.textContent = errorMessage(error); else toast(errorMessage(error)); } }
    finally { if (button?.isConnected) button.disabled = false; }
  }

  async function saveBook(form) {
    const values = new FormData(form), file = form.querySelector('#books-cover-input').files[0];
    if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)) throw new Error('Ảnh bìa phải là JPG, PNG hoặc WebP, tối đa 5 MB.');
    const payload = { ma_sach: String(values.get('ma_sach')).trim(), ten_sach: String(values.get('ten_sach')).trim(), the_loai_id: Number(values.get('the_loai_id')), isbn: values.get('isbn') || null, nha_xuat_ban_id: values.get('nha_xuat_ban_id') ? Number(values.get('nha_xuat_ban_id')) : null, nam_xuat_ban: values.get('nam_xuat_ban') ? Number(values.get('nam_xuat_ban')) : null, gia_bia: values.get('gia_bia') ? Number(values.get('gia_bia')) : null, mo_ta: String(values.get('mo_ta')).trim() || null, dang_luu_hanh: Number(values.get('dang_luu_hanh')), author_ids: values.getAll('author_ids').map(Number) };
    const result = await request(view === 'edit' ? '/books/' + book.sach_id : '/books', { method: view === 'edit' ? 'PUT' : 'POST', body: payload, signal });
    const id = result.data.sach_id;
    if (file) {
      const image = new FormData(); image.append('cover', file);
      try { await request('/books/' + id + '/cover', { method: 'POST', body: image, signal }); }
      catch (error) { location.hash = '#/books/' + id; toast('Đã lưu sách, nhưng chưa tải được ảnh bìa: ' + errorMessage(error)); return; }
    }
    location.hash = '#/books/' + id; toast(view === 'edit' ? 'Đã cập nhật sách.' : 'Đã thêm sách.');
  }

  root.addEventListener('submit', async event => {
    event.preventDefault(); const form = event.target;
    if (form.id === 'books-filter') await pending(form, async () => { const values = new FormData(form); filters.q = String(values.get('q')); filters.category = String(values.get('category')); pager.reset('books'); await loadRows(); render(); });
    if (form.id === 'books-form') await pending(form, () => saveBook(form));
  });
  root.addEventListener('click', async event => {
    const button = event.target.closest('button'); if (!button || !root.contains(button)) return;
    if (button.dataset.catalog) openCatalog(button.dataset.catalog);
    if (button.hasAttribute('data-copy-new')) openModal('Thêm bản sách', copyHtml(), 'copy');
    if (button.dataset.copyEdit) { const copy = book.copies.find(row => String(row.ban_sach_id) === button.dataset.copyEdit); if (copy) openModal('Sửa bản sách', copyHtml(copy), 'copy'); }
    if (button.dataset.copyDelete) {
      const copy = book.copies.find(row => String(row.ban_sach_id) === button.dataset.copyDelete);
      if (!copy || !confirm(`Xóa bản sách ${copy.ma_ban_sach}?`)) return;
      button.disabled = true;
      try { await request('/copies/' + copy.ban_sach_id, { method: 'DELETE', signal }); await loadBook(); render(); toast('Đã xóa bản sách.'); }
      catch (error) { if (!signal.aborted) toast(errorMessage(error)); }
      finally { if (button.isConnected) button.disabled = false; }
    }
    if (button.hasAttribute('data-delete-book')) openModal('Xác nhận xóa sách', deleteHtml(), 'delete');
  });
  root.addEventListener('change', event => {
    if (event.target.id !== 'books-cover-input') return;
    const file = event.target.files[0], preview = root.querySelector('.books-cover-preview'); if (!file || !preview) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { event.target.value = ''; root.querySelector('#books-form .books-error').textContent = 'Ảnh bìa phải là JPG, PNG hoặc WebP, tối đa 5 MB.'; return; }
    if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = URL.createObjectURL(file);
    preview.innerHTML = `<img class="books-cover large" src="${esc(previewUrl)}" alt="Xem trước ảnh bìa">`;
    root.querySelector('#books-form .books-error').textContent = '';
  });

  async function onModalClick(event) {
    const button = event.target.closest('button'); if (!button || !modal?.contains(button)) return;
    if (button.hasAttribute('data-close')) { closeModal(); return; }
    if (button.hasAttribute('data-catalog-cancel')) { modalContent(catalogHtml(modal.dataset.type)); return; }
    if (button.dataset.catalogEdit) { modalContent(catalogHtml(modal.dataset.type, button.dataset.catalogEdit)); return; }
    if (button.dataset.catalogDelete) {
      const type = modal.dataset.type, cfg = configs[type], item = catalog[type].find(row => String(row[cfg.key]) === button.dataset.catalogDelete);
      if (!item || !confirm(`Xóa ${cfg.singular} này?`)) return;
      button.disabled = true;
      try { await request('/' + type + '/' + item[cfg.key], { method: 'DELETE', signal }); await loadCatalog(); modalContent(catalogHtml(type)); if (view === 'list') { await loadRows(); render(); } toast('Đã xóa mục.'); }
      catch (error) { if (!signal.aborted) toast(errorMessage(error)); }
      finally { if (button.isConnected) button.disabled = false; }
    }
    if (button.hasAttribute('data-confirm-delete')) {
      button.disabled = true;
      try { await request('/books/' + book.sach_id, { method: 'DELETE', signal }); closeModal(); location.hash = '#/books'; toast('Đã xóa sách.'); }
      catch (error) { const alert = modal?.querySelector('.books-error'); if (alert && !signal.aborted) alert.textContent = errorMessage(error); }
      finally { if (button.isConnected) button.disabled = false; }
    }
  }
  async function onModalSubmit(event) {
    event.preventDefault(); const form = event.target;
    if (form.classList.contains('books-catalog-form')) await pending(form, async () => {
      const type = form.dataset.type, id = form.dataset.id, payload = Object.fromEntries(new FormData(form));
      if (type === 'locations') payload.the_loai_id = Number(payload.the_loai_id);
      await request('/' + type + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: payload, signal });
      await loadCatalog(); modalContent(catalogHtml(type)); if (view === 'list') { await loadRows(); render(); }
      toast(id ? 'Đã cập nhật mục.' : 'Đã thêm mục.');
    });
    if (form.id === 'books-copy-form') await pending(form, async () => {
      const id = form.dataset.id, values = new FormData(form);
      const payload = { ma_ban_sach: String(values.get('ma_ban_sach')).trim(), vi_tri_id: Number(values.get('vi_tri_id')), tinh_trang: values.get('tinh_trang'), dang_luu_hanh: Number(values.get('dang_luu_hanh')) };
      await request('/books/' + book.sach_id + '/copies' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: payload, signal });
      closeModal(); await loadBook(); render(); toast(id ? 'Đã cập nhật bản sách.' : 'Đã thêm bản sách.');
    });
  }
  render();
  return () => { closeModal(); if (previewUrl) URL.revokeObjectURL(previewUrl); container.closest('.content')?.classList.remove('books-content'); };
}
