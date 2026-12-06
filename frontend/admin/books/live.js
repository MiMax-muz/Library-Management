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
const copyLabels = { available: 'Có sẵn', awaiting_payment: 'Chờ thu phí tại quầy', borrowed: 'Đang mượn', damaged: 'Hư hỏng', lost: 'Thất lạc' };
const filters = { q: '' };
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
  const catalog = { authors: [] };
  const selectedAuthors = new Map();
  let rows = [], book = null, modal = null, previewUrl = null;
  let authorsLoaded = false, catalogAuthorPage = 1, catalogAuthorQuery = '', catalogAuthorTotal = 0;
  let authorRows = [], authorTotal = 0, authorQuery = '', authorLoading = false, authorError = '', authorRequestId = 0, authorTimer = null;
  const loadCatalog = async () => {
    const types = Object.keys(configs).filter(type => type !== 'authors');
    const result = await Promise.all(types.map(type => data('/' + type, signal)));
    Object.assign(catalog, Object.fromEntries(types.map((type, index) => [type, result[index]])));
  };
  const loadAuthorCatalog = async () => {
    const query = new URLSearchParams({ q: catalogAuthorQuery, limit: '20', offset: String((catalogAuthorPage - 1) * 20) });
    const result = await data('/authors/search?' + query, signal);
    catalog.authors = result.items; catalogAuthorTotal = Number(result.total); authorsLoaded = true;
    if (!catalog.authors.length && catalogAuthorTotal && catalogAuthorPage > 1) { catalogAuthorPage--; await loadAuthorCatalog(); }
  };
  const loadRows = async () => { rows = await data('/books?' + new URLSearchParams(filters), signal); };
  const loadBook = async () => { book = await data('/books/' + encodeURIComponent(params.id), signal); };
  const syncCategorySelect = preferredId => {
    const select = root.querySelector('#books-form select[name="the_loai_id"]');
    if (!select) return;
    const selected = preferredId ?? select.value;
    select.innerHTML = options(catalog.categories, 'the_loai_id', 'ten_the_loai', selected, 'Chọn thể loại');
    select.value = String(selected ?? '');
  };
  const syncPublisherSelect = preferredId => {
    const select = root.querySelector('#books-form select[name="nha_xuat_ban_id"]');
    if (!select) return;
    const selected = preferredId ?? select.value;
    select.innerHTML = options(catalog.publishers, 'nha_xuat_ban_id', 'ten_nha_xuat_ban', selected, 'Chưa chọn');
    select.value = String(selected ?? '');
  };
  await loadCatalog();
  if (view === 'list') await loadRows();
  if (view === 'detail' || view === 'edit') await loadBook();
  if (view === 'edit') for (const author of book.authors || []) selectedAuthors.set(String(author.tac_gia_id), author);
  if (signal.aborted) return;
  container.closest('.content')?.classList.add('books-content');

  function renderAuthorPicker() {
    const picker = root.querySelector('#books-author-picker');
    if (!picker) return;
    const results = picker.querySelector('.books-author-results');
    const available = authorRows.filter(author => !selectedAuthors.has(String(author.tac_gia_id)));
    picker.querySelector('.books-author-panel').hidden = !authorQuery;
    results.innerHTML = authorError
      ? `<p class="books-author-empty books-error" role="alert">${esc(authorError)}</p>`
      : available.length
        ? available.map(author => `<button class="books-author-result" type="button" data-author-add="${esc(author.tac_gia_id)}"><span><strong>${esc(author.ho_ten)}</strong><small>Mã TG-${esc(author.tac_gia_id)}</small></span><span class="books-author-plus" aria-hidden="true">+</span></button>`).join('')
        : `<p class="books-author-empty">${authorLoading ? 'Đang tải tác giả…' : authorQuery ? 'Không tìm thấy tác giả phù hợp. Bạn có thể thêm tên mới.' : 'Không còn tác giả nào trong kết quả này.'}</p>`;
    const more = picker.querySelector('[data-author-more]');
    more.hidden = authorLoading || Boolean(authorError) || authorRows.length >= authorTotal;
    more.textContent = `Xem thêm kết quả (${Math.max(0, authorTotal - authorRows.length)} còn lại)`;
    picker.querySelector('.books-author-chips').innerHTML = [...selectedAuthors.values()].map(author => `<span class="books-author-chip"><span>${esc(author.ho_ten)}</span><button type="button" data-author-remove="${esc(author.tac_gia_id)}" aria-label="Bỏ chọn ${esc(author.ho_ten)}">×</button></span>`).join('');
  }
  async function loadAuthorResults(reset = false) {
    if (!root.querySelector('#books-author-picker')) return;
    if (reset) { authorRequestId++; authorRows = []; authorTotal = 0; authorError = ''; }
    else if (authorLoading) return;
    const requestId = authorRequestId, offset = authorRows.length;
    authorLoading = true; renderAuthorPicker();
    try {
      const query = new URLSearchParams({ q: authorQuery, limit: '6', offset: String(offset) });
      const result = await data('/authors/search?' + query, signal);
      if (requestId !== authorRequestId || signal.aborted) return;
      authorRows = reset ? result.items : [...authorRows, ...result.items];
      authorTotal = Number(result.total);
    } catch (error) {
      if (requestId === authorRequestId && !signal.aborted) authorError = errorMessage(error);
    } finally {
      if (requestId === authorRequestId) { authorLoading = false; renderAuthorPicker(); }
    }
  }
  function scheduleAuthorSearch(value) {
    clearTimeout(authorTimer);
    authorQuery = value.trim(); authorRequestId++; authorRows = []; authorTotal = 0; authorError = ''; authorLoading = Boolean(authorQuery);
    renderAuthorPicker();
    if (!authorQuery) return;
    authorTimer = setTimeout(() => { authorLoading = false; loadAuthorResults(true); }, 250);
  }
  function selectAuthors(authors) {
    for (const author of authors) selectedAuthors.set(String(author.tac_gia_id), author);
    const search = root.querySelector('#books-author-search');
    if (search) { search.value = ''; scheduleAuthorSearch(''); }
  }

  function modalContent(html) { modal.querySelector('.books-dialog-body').innerHTML = html; if (modal.dataset.kind === 'catalog') mountCatalogPager(modal.dataset.type); }
  function mountCatalogPager(type) { if (type && type !== 'authors') pager.mount(modal.querySelector('.books-table-wrap'), 'catalog-' + type, catalog[type].length, () => openCatalog(type)); }
  function closeModal() { if (modal?.open) modal.close(); }
  function openModal(title, html, kind) {
    closeModal();
    const previous = document.activeElement;
    const dialog = document.createElement('dialog'); dialog.className = 'books-dialog'; dialog.dataset.kind = kind;
    dialog.innerHTML = `<div class="books-dialog-head"><div><p class="books-eyebrow">${kind === 'delete' ? 'XÁC NHẬN THAO TÁC' : kind === 'copy' ? 'QUẢN LÝ BẢN SÁCH' : 'QUẢN LÝ DANH MỤC'}</p><h2>${esc(title)}</h2></div><button class="books-icon-btn" type="button" data-close aria-label="Đóng hộp thoại">×</button></div><div class="books-dialog-body">${html}</div>`;
    document.body.append(dialog);
    dialog.addEventListener('click', onModalClick); dialog.addEventListener('change', onModalChange); dialog.addEventListener('submit', onModalSubmit);
    dialog.addEventListener('close', () => { dialog.remove(); if (modal === dialog) modal = null; if (previous?.isConnected) previous.focus(); }, { once: true });
    dialog.showModal(); modal = dialog; dialog.querySelector('[data-close]')?.focus();
  }

  function catalogFields(type, item) {
    if (type === 'categories') return `<div class="books-form-grid"><label class="books-field">Mã thể loại *<input class="input" name="ma_the_loai" required maxlength="20" value="${esc(item.ma_the_loai || '')}" placeholder="Ví dụ: CNTT"></label><label class="books-field">Tên thể loại *<input class="input" name="ten_the_loai" required maxlength="100" value="${esc(item.ten_the_loai || '')}"></label></div>`;
    if (type === 'locations') return `<div class="books-form-grid"><label class="books-field">Thể loại *<select class="select" name="the_loai_id" required>${options(catalog.categories, 'the_loai_id', 'ten_the_loai', item.the_loai_id, 'Chọn thể loại')}</select></label><label class="books-field">Mã vị trí *<input class="input" name="ma_vi_tri" required maxlength="40" value="${esc(item.ma_vi_tri || '')}" placeholder="Ví dụ: CNTT-A1"></label><label class="books-field books-span">Mô tả vị trí *<input class="input" name="mo_ta" required maxlength="100" value="${esc(item.mo_ta || '')}" placeholder="Ví dụ: Kệ A1, tầng 2"></label></div><p class="books-help">Mã vị trí phải bắt đầu bằng mã thể loại, sau đó là dấu gạch ngang và mã kệ.</p>`;
    if (type === 'authors' && !item.tac_gia_id) return `<fieldset class="books-author-modes"><legend>Kiểu tác giả *</legend><label><input type="radio" name="author_mode" value="single" checked> Tác giả văn học</label><label><input type="radio" name="author_mode" value="group"> Nhóm tác giả</label></fieldset><div data-author-single><label class="books-field">Tên tác giả *<input class="input" name="ho_ten" required maxlength="100" placeholder="Nhập tên một tác giả"></label></div><div data-author-group hidden><label class="books-field">Tên các tác giả *<textarea class="input books-author-list" name="author_names" disabled placeholder="Mỗi dòng nhập tên một tác giả"></textarea></label><p class="books-help">Mỗi dòng một tên, từ 2 đến 20 tác giả. Từng tên được lưu riêng và gắn với sách.</p></div>`;
    const key = type === 'authors' ? 'ho_ten' : 'ten_nha_xuat_ban';
    return `<label class="books-field">${type === 'authors' ? 'Họ tên' : 'Tên nhà xuất bản'} *<input class="input" name="${key}" required maxlength="100" value="${esc(item[key] || '')}"></label>`;
  }
  function onModalChange(event) {
    if (event.target.name !== 'author_mode') return;
    const form = event.target.closest('.books-catalog-form');
    if (form?.dataset.type !== 'authors') return;
    const group = event.target.value === 'group';
    form.querySelector('[data-author-single]').hidden = group;
    form.querySelector('[data-author-group]').hidden = !group;
    const singleInput = form.querySelector('[name="ho_ten"]');
    const groupInput = form.querySelector('[name="author_names"]');
    singleInput.disabled = group; singleInput.required = !group;
    groupInput.disabled = !group; groupInput.required = group;
    form.querySelector('.books-error').textContent = '';
  }
  function catalogHtml(type, editId = '') {
    const cfg = configs[type], item = catalog[type].find(row => String(row[cfg.key]) === String(editId)) || {};
    const editing = Boolean(item[cfg.key]);
    if (type === 'authors') return `<form class="books-catalog-form books-inset" data-type="authors" data-id="${editing ? esc(editId) : ''}"><h3>${editing ? 'Sửa' : 'Thêm'} tác giả</h3>${catalogFields(type, item)}<p class="books-error" role="alert"></p><div class="books-form-actions">${editing ? '<button class="btn outline" type="button" data-catalog-cancel>Hủy sửa</button>' : ''}<button class="btn" type="submit">${editing ? 'Lưu thay đổi' : 'Thêm tác giả'}</button></div></form>
      <div class="books-section-head"><h3>Danh sách tác giả</h3><span>${catalogAuthorTotal} mục</span></div>
      <form id="books-author-filter" class="books-catalog-row"><input class="input" name="q" type="search" maxlength="100" value="${esc(catalogAuthorQuery)}" placeholder="Tìm tác giả để sửa hoặc xóa"><button class="btn outline" type="submit">Tìm</button></form>
      ${catalog.authors.length ? `<div class="books-table-wrap"><table class="books-table"><thead><tr><th>Tên</th><th>Thao tác</th></tr></thead><tbody>${catalog.authors.map(author => `<tr><td><strong>${esc(author.ho_ten)}</strong></td><td><div class="books-buttons"><button class="btn outline books-small" type="button" data-catalog-edit="${esc(author.tac_gia_id)}">Sửa</button><button class="btn danger books-small" type="button" data-catalog-delete="${esc(author.tac_gia_id)}">Xóa</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="books-empty">Không có tác giả phù hợp.</p>'}
      <div class="books-author-catalog-pages"><button class="btn outline books-small" type="button" data-author-page="prev" ${catalogAuthorPage === 1 ? 'disabled' : ''}>Trang trước</button><span>Trang ${catalogAuthorPage} / ${Math.max(1, Math.ceil(catalogAuthorTotal / 20))}</span><button class="btn outline books-small" type="button" data-author-page="next" ${catalogAuthorPage * 20 >= catalogAuthorTotal ? 'disabled' : ''}>Trang sau</button></div>`;
    return `<form class="books-catalog-form books-inset" data-type="${type}" data-id="${editing ? esc(editId) : ''}"><h3>${editing ? 'Sửa' : 'Thêm'} ${cfg.singular}</h3>${catalogFields(type, item)}<p class="books-error" role="alert"></p><div class="books-form-actions">${editing ? '<button class="btn outline" type="button" data-catalog-cancel>Hủy sửa</button>' : ''}<button class="btn" type="submit">${editing ? 'Lưu thay đổi' : 'Thêm ' + cfg.singular}</button></div></form>
      <div class="books-section-head"><h3>Danh sách ${cfg.title.toLocaleLowerCase('vi')}</h3><span>${catalog[type].length} mục</span></div>
      ${catalog[type].length ? `<div class="books-table-wrap"><table class="books-table"><thead><tr><th>${type === 'locations' ? 'Mã vị trí' : 'Tên'}</th>${type === 'categories' ? '<th>Mã</th>' : ''}${type === 'locations' ? '<th>Thể loại</th><th>Mô tả</th>' : ''}<th>Thao tác</th></tr></thead><tbody>${pager.slice('catalog-' + type, catalog[type]).map(row => `<tr><td><strong>${esc(row[cfg.label])}</strong></td>${type === 'categories' ? `<td>${esc(row.ma_the_loai)}</td>` : ''}${type === 'locations' ? `<td>${esc(findName(catalog.categories, row.the_loai_id, 'the_loai_id', 'ten_the_loai'))}</td><td>${esc(row.mo_ta || '—')}</td>` : ''}<td><div class="books-buttons"><button class="btn outline books-small" type="button" data-catalog-edit="${esc(row[cfg.key])}">Sửa</button><button class="btn danger books-small" type="button" data-catalog-delete="${esc(row[cfg.key])}">Xóa</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="books-empty">Chưa có mục nào.</p>'}`;
  }
  async function openCatalog(type, editId = '') {
    if (!configs[type]) return;
    if (type === 'authors' && !authorsLoaded) await loadAuthorCatalog();
    if (modal?.dataset.kind === 'catalog' && modal.dataset.type === type) modalContent(catalogHtml(type, editId));
    else { openModal(configs[type].title, catalogHtml(type, editId), 'catalog'); modal.dataset.type = type; }
    mountCatalogPager(type);
  }

  function listHtml() {
    return `<h1 class="heading books-list-title">Quản lý sách</h1>
      <section class="books-toolbar">
      <form id="books-filter" class="books-filter" role="search">
        <label class="books-field">Tìm sách<input class="input" type="search" name="q" value="${esc(filters.q)}" placeholder="Tên sách, mã sách hoặc ISBN"></label>
        <button class="btn" type="submit">Tìm kiếm</button>
      </form>
      <nav class="books-buttons books-search-actions" aria-label="Quản lý sách">
        <a class="btn" href="#/books" aria-current="page">Sách</a>
        <a class="btn outline" href="#/ebooks">Ebook</a>
        ${manage ? '<button class="btn outline" type="button" data-catalog="categories">Quản lý thể loại</button>' : ''}
        ${manage ? '<a class="btn outline" href="#/books/new">+ Thêm sách</a>' : ''}
      </nav>
    </section>
      <section class="books-card"><div class="books-section-head"><h3>Danh sách sách</h3><span>${rows.length} đầu sách</span></div>${rows.length ? `<div class="books-table-wrap"><table class="books-table"><thead><tr><th>Sách</th><th>Thể loại</th><th>ISBN</th><th>Bản sách</th><th>Trạng thái</th><th></th></tr></thead><tbody>${pager.slice('books', rows).map(row => { const available = Number(row.available) || 0, total = Number(row.total_copies) || 0; return `<tr><td><div class="books-book-cell">${cover(row)}<div><strong>${esc(row.ten_sach)}</strong><small>${esc(row.ma_sach)}</small></div></div></td><td>${esc(row.ten_the_loai)}</td><td>${esc(row.isbn || '—')}</td><td><b>${available}</b> có sẵn / ${total} bản</td><td>${available ? pill('available') : '<span class="books-pill amber">Hết bản có sẵn</span>'}</td><td><a class="btn outline books-small" href="#/books/${esc(row.sach_id)}">Chi tiết →</a></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="books-empty">Không có sách phù hợp. Hãy thử từ khóa khác.</p>'}</section>`;
  }

  function formHtml() {
    const row = book || {}, editing = view === 'edit';
    return `<a class="books-back" href="${editing ? `#/books/${esc(row.sach_id)}` : '#/books'}">← ${editing ? 'Về chi tiết sách' : 'Về danh sách sách'}</a><div class="books-head"><div><p class="books-eyebrow">THÔNG TIN ĐẦU SÁCH</p><h2>${editing ? 'Sửa sách' : 'Thêm sách'}</h2><p>${editing ? 'Chỉnh sửa thông tin chung của đầu sách.' : 'Nhập thông tin đầu sách. Bản sách vật lý được thêm ở trang chi tiết.'}</p></div></div>
      <form id="books-form" class="books-card books-form-card"><h3>Thông tin cơ bản</h3><div class="books-form-grid">
        <label class="books-field">Mã sách *<input class="input" name="ma_sach" required maxlength="32" value="${esc(row.ma_sach || '')}" placeholder="Ví dụ: BK-006"></label><label class="books-field">Tên sách *<input class="input" name="ten_sach" required maxlength="255" value="${esc(row.ten_sach || '')}"></label>
        <div class="books-field"><label for="books-category">Thể loại *</label><div class="books-catalog-row"><select class="select" id="books-category" name="the_loai_id" required>${options(catalog.categories, 'the_loai_id', 'ten_the_loai', row.the_loai_id, 'Chọn thể loại')}</select>${manage ? '<button class="btn outline" type="button" data-catalog="categories">+ Thêm thể loại</button>' : ''}</div></div><label class="books-field">ISBN<input class="input" name="isbn" maxlength="20" value="${esc(row.isbn || '')}"></label>
        <div class="books-field"><label for="books-publisher">Nhà xuất bản</label><div class="books-catalog-row"><select class="select" id="books-publisher" name="nha_xuat_ban_id">${options(catalog.publishers, 'nha_xuat_ban_id', 'ten_nha_xuat_ban', row.nha_xuat_ban_id, 'Chưa chọn')}</select>${manage ? '<button class="btn outline" type="button" data-catalog="publishers">+ Thêm nhà xuất bản</button>' : ''}</div></div><label class="books-field">Năm xuất bản<input class="input" name="nam_xuat_ban" type="number" min="1" max="9999" value="${esc(row.nam_xuat_ban ?? '')}"></label>
        <label class="books-field">Giá bìa (đ)<input class="input" name="gia_bia" type="number" min="0" max="999999999999" step="1" value="${esc(row.gia_bia ?? '')}"></label><label class="books-field">Lưu hành<select class="select" name="dang_luu_hanh"><option value="1" ${Number(row.dang_luu_hanh ?? 1) === 1 ? 'selected' : ''}>Có</option><option value="0" ${Number(row.dang_luu_hanh ?? 1) === 0 ? 'selected' : ''}>Ngừng</option></select></label>
        <div class="books-field books-span" id="books-author-picker"><label for="books-author-search">Tác giả · tìm trong danh sách</label><div class="books-catalog-row"><div class="books-author-entry"><span class="books-author-chips"></span><input class="input" id="books-author-search" type="search" autocomplete="off" maxlength="100" placeholder="Nhập tên tác giả…"></div>${manage ? '<button class="btn outline" type="button" data-catalog="authors">+ Thêm tác giả</button>' : ''}</div><div class="books-author-panel" hidden><div class="books-author-results"></div><button class="books-author-more" type="button" data-author-more hidden>Xem thêm kết quả</button></div></div>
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
    const payload = { ma_sach: String(values.get('ma_sach')).trim(), ten_sach: String(values.get('ten_sach')).trim(), the_loai_id: Number(values.get('the_loai_id')), isbn: values.get('isbn') || null, nha_xuat_ban_id: values.get('nha_xuat_ban_id') ? Number(values.get('nha_xuat_ban_id')) : null, nam_xuat_ban: values.get('nam_xuat_ban') ? Number(values.get('nam_xuat_ban')) : null, gia_bia: values.get('gia_bia') ? Number(values.get('gia_bia')) : null, mo_ta: String(values.get('mo_ta')).trim() || null, dang_luu_hanh: Number(values.get('dang_luu_hanh')), author_ids: [...selectedAuthors.keys()].map(Number) };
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
    if (form.id === 'books-filter') await pending(form, async () => { const values = new FormData(form); filters.q = String(values.get('q')); pager.reset('books'); await loadRows(); render(); });
    if (form.id === 'books-form') await pending(form, () => saveBook(form));
  });
  root.addEventListener('click', async event => {
    const button = event.target.closest('button'); if (!button || !root.contains(button)) return;
    if (button.dataset.catalog) { try { await openCatalog(button.dataset.catalog); } catch (error) { if (!signal.aborted) toast(errorMessage(error)); } return; }
    if (button.dataset.authorAdd) { const author = authorRows.find(row => String(row.tac_gia_id) === button.dataset.authorAdd); if (author) selectAuthors([author]); return; }
    if (button.dataset.authorRemove) { selectedAuthors.delete(button.dataset.authorRemove); renderAuthorPicker(); return; }
    if (button.hasAttribute('data-author-more')) { await loadAuthorResults(); return; }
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
  root.addEventListener('input', event => {
    if (event.target.id === 'books-author-search') scheduleAuthorSearch(event.target.value);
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
    if (button.dataset.authorPage) {
      const previousPage = catalogAuthorPage;
      catalogAuthorPage += button.dataset.authorPage === 'next' ? 1 : -1;
      button.disabled = true;
      try { await loadAuthorCatalog(); if (modal?.open) modalContent(catalogHtml('authors')); }
      catch (error) { catalogAuthorPage = previousPage; button.disabled = false; if (!signal.aborted) toast(errorMessage(error)); }
      return;
    }
    if (button.hasAttribute('data-catalog-cancel')) { modalContent(catalogHtml(modal.dataset.type)); return; }
    if (button.dataset.catalogEdit) { modalContent(catalogHtml(modal.dataset.type, button.dataset.catalogEdit)); return; }
    if (button.dataset.catalogDelete) {
      const type = modal.dataset.type, cfg = configs[type], item = catalog[type].find(row => String(row[cfg.key]) === button.dataset.catalogDelete);
      if (!item || !confirm(`Xóa ${cfg.singular} này?`)) return;
      button.disabled = true;
      try { await request('/' + type + '/' + item[cfg.key], { method: 'DELETE', signal }); if (type === 'authors') await loadAuthorCatalog(); else await loadCatalog(); modalContent(catalogHtml(type)); if (type === 'categories') syncCategorySelect(); if (type === 'publishers') syncPublisherSelect(); if (type === 'authors') { selectedAuthors.delete(String(item.tac_gia_id)); renderAuthorPicker(); } if (view === 'list') { await loadRows(); render(); } toast('Đã xóa mục.'); }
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
    if (form.id === 'books-author-filter') { await pending(form, async () => { catalogAuthorQuery = String(new FormData(form).get('q')).trim(); catalogAuthorPage = 1; await loadAuthorCatalog(); modalContent(catalogHtml('authors')); }); return; }
    if (form.classList.contains('books-catalog-form')) await pending(form, async () => {
      const type = form.dataset.type, id = form.dataset.id, payload = Object.fromEntries(new FormData(form));
      if (type === 'authors' && !id) {
        const group = payload.author_mode === 'group';
        const names = group ? String(payload.author_names).split(/\r?\n/).map(name => name.trim()).filter(Boolean) : [payload.ho_ten.trim()];
        if (group && (names.length < 2 || names.length > 20)) throw new Error('Nhóm tác giả cần từ 2 đến 20 tên, mỗi dòng một tên.');
        if (!group && !names[0]) throw new Error('Vui lòng nhập họ tên tác giả.');
        const saved = await request('/authors/batch', { method: 'POST', body: { names }, signal });
        selectAuthors(saved.data.tac_gia_ids.map((authorId, index) => ({ tac_gia_id: authorId, ho_ten: names[index] })));
        authorsLoaded = false;
        if (form.closest('dialog') === modal) closeModal();
        toast('Đã chọn tác giả cho sách.');
        return;
      }
      delete payload.author_mode;
      if (type === 'locations') payload.the_loai_id = Number(payload.the_loai_id);
      const saved = await request('/' + type + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: payload, signal });
      if (type === 'authors') await loadAuthorCatalog(); else await loadCatalog();
      modalContent(catalogHtml(type));
      if (type === 'categories') syncCategorySelect(id ? undefined : saved.data?.the_loai_id);
      if (type === 'publishers') syncPublisherSelect(id ? undefined : saved.data?.nha_xuat_ban_id);
      if (type === 'authors') {
        if (!id || selectedAuthors.has(String(id))) selectAuthors([{ tac_gia_id: saved.data?.tac_gia_id, ho_ten: payload.ho_ten }]);
      }
      if (view === 'list') { await loadRows(); render(); }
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
  if (view === 'new' || view === 'edit') renderAuthorPicker();
  return () => { clearTimeout(authorTimer); closeModal(); if (previewUrl) URL.revokeObjectURL(previewUrl); container.closest('.content')?.classList.remove('books-content'); };
}
