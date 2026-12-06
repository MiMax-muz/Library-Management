import { request } from '../../shared/api.js';
import { esc } from '../shared/forms.js';
import { toast } from '../../shared/ui.js';
import { dateText, dialogOpen, formValue, initial, localToday, manageRoot } from '../shared/manage.js';
import { createPager } from '../shared/pagination.js';

const cardLabels = { valid: 'Còn hiệu lực', expired: 'Hết hạn', locked: 'Bị khóa', none: 'Chưa có thẻ' };
const eligibilityLabels = { NO_PROFILE: 'Chưa có hồ sơ.', NO_CARD: 'Chưa được cấp thẻ.', ACCOUNT_LOCKED: 'Tài khoản bị khóa.', CARD_LOCKED: 'Thẻ bị khóa.', CARD_EXPIRED: 'Thẻ chưa có hiệu lực hoặc đã hết hạn.' };

export async function mount({ container, signal }) {
  const today = localToday();
  let [readers, accounts] = await Promise.all([
    request('/readers', { signal }).then(result => result.data),
    request('/readers/accounts', { signal }).then(result => result.data)
  ]);
  if (signal.aborted) return;
  const root = manageRoot(container, signal);
  const pager = createPager();
  root.innerHTML = `<h1 class="heading reader-page-title">Quản lý người đọc</h1>
  <section class="manage-stats" aria-label="Tổng quan độc giả"><div class="manage-stat"><span class="manage-stat-icon green">♙</span><span>Hồ sơ độc giả</span><strong id="reader-total">0</strong><small>Tổng hồ sơ đang quản lý</small></div><div class="manage-stat"><span class="manage-stat-icon blue">✓</span><span>Thẻ còn hiệu lực</span><strong id="reader-valid">0</strong><small>Hoạt động và chưa hết hạn</small></div><div class="manage-stat"><span class="manage-stat-icon amber">◷</span><span>Thẻ hết hạn</span><strong id="reader-expired">0</strong><small>Cần gia hạn để sử dụng</small></div><div class="manage-stat"><span class="manage-stat-icon violet">▣</span><span>Chưa có thẻ</span><strong id="reader-none">0</strong><small>Có thể cấp thẻ từ hồ sơ</small></div></section>
  <section class="manage-panel"><div class="manage-panel-head"><div><h2>Danh sách độc giả</h2><p>Tìm hồ sơ, kiểm tra thẻ và mở chi tiết để xử lý.</p></div><span class="manage-tag" id="reader-count"></span><button class="manage-button manage-primary" type="button" data-add-reader>＋ Thêm độc giả</button></div><div class="manage-filters"><label class="manage-search"><span aria-hidden="true">⌕</span><input id="reader-search" type="search" placeholder="Tìm tên, email hoặc mã thẻ…" aria-label="Tìm độc giả"></label><label class="manage-sr-only" for="reader-filter">Lọc trạng thái thẻ</label><select id="reader-filter"><option value="all">Tất cả trạng thái</option><option value="valid">Còn hiệu lực</option><option value="expired">Hết hạn</option><option value="locked">Bị khóa</option><option value="none">Chưa có thẻ</option></select></div><div class="manage-table-scroll"><table class="manage-table"><thead><tr><th>ĐỘC GIẢ</th><th>MÃ THẺ</th><th>HẾT HẠN</th><th>TRẠNG THÁI THẺ</th><th>THAO TÁC</th></tr></thead><tbody id="reader-rows"></tbody></table></div><div class="manage-table-foot"><span id="reader-summary"></span><span>Thẻ hoạt động vẫn cần kiểm tra ngày hết hạn.</span></div></section>
  <dialog class="manage-dialog" id="reader-form-dialog" aria-labelledby="reader-form-title"><form id="reader-form"><div class="manage-dialog-head"><div><p class="manage-eyebrow">HỒ SƠ ĐỘC GIẢ</p><h2 id="reader-form-title">Thêm độc giả</h2><p>Liên kết hồ sơ với một tài khoản User.</p></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body"><div class="manage-form-grid"><label class="manage-field full" id="reader-account-field">Tài khoản User <b>*</b><select name="tai_khoan_id" required></select><small>Chỉ hiển thị tài khoản chưa có hồ sơ độc giả.</small></label><div class="manage-field full" id="reader-account-fixed" hidden></div><label class="manage-field">Họ và tên <b>*</b><input name="ho_ten" maxlength="150" required></label><label class="manage-field">Ngày sinh<input name="ngay_sinh" type="date" max="${today}"></label><label class="manage-field">Điện thoại<input name="dien_thoai" type="tel" placeholder="Ví dụ: 0901234567"></label><label class="manage-field full">Địa chỉ<input name="dia_chi" maxlength="255" placeholder="Địa chỉ liên hệ (không bắt buộc)"></label></div><p class="manage-form-note">Sau khi tạo hồ sơ, mở “Hồ sơ / thẻ” để cấp thẻ thư viện.</p><p class="manage-error" id="reader-form-error" role="alert"></p></div><div class="manage-dialog-actions"><button class="manage-button manage-outline" type="button" data-close>Hủy</button><button class="manage-button manage-primary" type="submit">Lưu hồ sơ</button></div></form></dialog>
  <dialog class="manage-dialog" id="reader-detail-dialog" aria-labelledby="reader-detail-title"><div class="manage-dialog-head"><div><p class="manage-eyebrow">THÔNG TIN ĐỘC GIẢ</p><h2 id="reader-detail-title"></h2><p id="reader-detail-email"></p></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body" id="reader-detail-body"></div><div class="manage-dialog-actions"><button class="manage-button manage-outline" type="button" data-close>Đóng</button><button class="manage-button manage-primary" id="reader-eligibility" type="button">Kiểm tra hiệu lực</button></div></dialog>`;
  const find = selector => root.querySelector(selector);
  const lockDialog = document.createElement('dialog');
  lockDialog.id = 'reader-lock-dialog';
  lockDialog.className = 'manage-dialog compact';
  lockDialog.setAttribute('aria-labelledby', 'reader-lock-title');
  lockDialog.innerHTML = `<form id="reader-lock-form"><div class="manage-dialog-head"><div><p class="manage-eyebrow">XÁC NHẬN THAO TÁC</p><h2 id="reader-lock-title">Khóa thẻ thư viện</h2><p id="reader-lock-name"></p></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body"><label class="manage-field">Lý do khóa thẻ <b>*</b><textarea name="reason" rows="4" maxlength="500" required autofocus placeholder="Ví dụ: thẻ thất lạc, cần xác minh thông tin…"></textarea></label><p class="manage-error" id="reader-lock-error" role="alert"></p></div><div class="manage-dialog-actions"><button class="manage-button manage-outline" type="button" data-close>Để sau</button><button class="manage-button manage-primary" type="submit">Xác nhận khóa thẻ</button></div></form>`;
  root.append(lockDialog);
  let editingId = null;
  let selectedId = null;
  const accountOf = row => accounts.find(account => Number(account.tai_khoan_id) === Number(row.tai_khoan_id));
  function cardState(row) {
    if (!row.ma_the) return 'none';
    if (row.card_status === 'locked') return 'locked';
    if (!row.ngay_cap || row.ngay_cap > today || row.ngay_het_han < today) return 'expired';
    return 'valid';
  }
  function pill(state) { return `<span class="manage-pill ${state === 'expired' ? 'amber' : state === 'locked' ? 'red' : state === 'none' ? 'gray' : ''}">${cardLabels[state]}</span>`; }
  function draw() {
    const query = find('#reader-search').value.trim().toLocaleLowerCase('vi');
    const filter = find('#reader-filter').value;
    const shown = readers.filter(row => (filter === 'all' || cardState(row) === filter) && `${row.ho_ten} ${row.ma_the || ''} ${accountOf(row)?.email || ''} ${accountOf(row)?.mssv || ''}`.toLocaleLowerCase('vi').includes(query));
    find('#reader-total').textContent = readers.length;
    find('#reader-valid').textContent = readers.filter(row => cardState(row) === 'valid').length;
    find('#reader-expired').textContent = readers.filter(row => cardState(row) === 'expired').length;
    find('#reader-none').textContent = readers.filter(row => cardState(row) === 'none').length;
    find('#reader-count').textContent = `${readers.length} độc giả`;
    find('#reader-summary').textContent = `Hiển thị ${shown.length} / ${readers.length} hồ sơ`;
    find('#reader-rows').innerHTML = shown.length ? pager.slice('readers', shown).map(row => `<tr><td><div class="manage-person"><span class="manage-avatar">${esc(initial(row.ho_ten))}</span><span><strong>${esc(row.ho_ten)}</strong><small>${esc(accountOf(row)?.email || '—')}</small></span></div></td><td>${esc(row.ma_the || '—')}</td><td>${esc(dateText(row.ngay_het_han))}</td><td>${pill(cardState(row))}</td><td><button class="manage-table-action" type="button" data-detail="${Number(row.doc_gia_id)}">Hồ sơ / thẻ</button></td></tr>`).join('') : '<tr><td class="manage-empty" colspan="5">Không tìm thấy độc giả phù hợp.</td></tr>';
    pager.mount(find('#reader-rows').closest('.manage-table-scroll'), 'readers', shown.length, draw);
  }
  async function reload() {
    const [nextReaders, nextAccounts] = await Promise.all([
      request('/readers', { signal }).then(result => result.data),
      request('/readers/accounts', { signal }).then(result => result.data)
    ]);
    if (signal.aborted) return;
    readers = nextReaders; accounts = nextAccounts; draw();
  }
  function openForm(row = null) {
    editingId = row?.doc_gia_id ?? null;
    const form = find('#reader-form'); form.reset();
    find('#reader-form-error').textContent = '';
    find('#reader-form-title').textContent = row ? 'Sửa hồ sơ độc giả' : 'Thêm độc giả';
    const available = accounts.filter(account => !readers.some(reader => Number(reader.tai_khoan_id) === Number(account.tai_khoan_id)));
    form.elements.namedItem('tai_khoan_id').innerHTML = '<option value="">Chọn tài khoản</option>' + available.map(account => `<option value="${Number(account.tai_khoan_id)}">${esc(account.email)}${account.mssv ? ` · ${esc(account.mssv)}` : ''}</option>`).join('');
    find('#reader-account-field').hidden = Boolean(row);
    find('#reader-account-fixed').hidden = !row;
    if (row) find('#reader-account-fixed').innerHTML = `Tài khoản User<strong style="display:block;margin-top:7px">${esc(accountOf(row)?.email || '—')}</strong><small>Không thể chuyển hồ sơ sang tài khoản khác.</small>`;
    for (const key of ['ho_ten', 'ngay_sinh', 'dien_thoai', 'dia_chi']) form.elements.namedItem(key).value = row?.[key] || '';
    dialogOpen(find('#reader-form-dialog'));
  }
  function openDetail(id) {
    selectedId = id;
    const row = readers.find(item => Number(item.doc_gia_id) === Number(id));
    if (!row) return;
    find('#reader-detail-title').textContent = row.ho_ten;
    find('#reader-detail-email').textContent = accountOf(row)?.email || '';
    find('#reader-detail-body').innerHTML = `<h3 class="manage-detail-title">Thông tin hồ sơ</h3><div class="manage-detail-grid"><div><span>Ngày sinh</span><strong>${esc(dateText(row.ngay_sinh))}</strong></div><div><span>Điện thoại</span><strong>${esc(row.dien_thoai || '—')}</strong></div><div><span>Địa chỉ</span><strong>${esc(row.dia_chi || '—')}</strong></div><div><span>Mã hồ sơ</span><strong>#${Number(row.doc_gia_id)}</strong></div></div><h3 class="manage-detail-title">Thẻ thư viện</h3><div class="manage-card-summary"><div><strong>${esc(row.ma_the || 'Chưa được cấp thẻ')}</strong>${pill(cardState(row))}</div><p>${row.ma_the ? `Cấp ngày ${esc(dateText(row.ngay_cap))} · Hết hạn ${esc(dateText(row.ngay_het_han))}.` : 'Có thể cấp thẻ 12 tháng sau khi tạo hồ sơ.'}</p></div>${row.ma_the ? `<div class="manage-inline-actions"><button class="manage-table-action" type="button" data-card="renew">Gia hạn 12 tháng</button><button class="manage-table-action" type="button" data-card="${row.card_status === 'locked' ? 'unlock' : 'lock'}">${row.card_status === 'locked' ? 'Mở khóa thẻ' : 'Khóa thẻ'}</button><button class="manage-table-action" type="button" data-edit-reader>Sửa hồ sơ</button></div>` : `<form id="reader-issue-form" class="manage-inline-actions"><label class="manage-field">Mã thẻ <b>*</b><input name="ma_the" maxlength="32" required placeholder="Ví dụ: THE001"></label><button class="manage-button manage-primary" type="submit">Cấp thẻ 12 tháng</button><button class="manage-table-action" type="button" data-edit-reader>Sửa hồ sơ</button></form>`}<p class="manage-error" id="reader-detail-error" role="alert"></p><p class="manage-result" id="reader-eligibility-result" role="status" hidden></p>`;
    if (row.card_status === 'locked' && row.lock_reason) {
      const note = document.createElement('p'); note.className = 'manage-card-lock-reason';
      const label = document.createElement('strong'); label.textContent = 'Lý do khóa: ';
      note.append(label, document.createTextNode(row.lock_reason));
      find('.manage-card-summary').after(note);
    }
    dialogOpen(find('#reader-detail-dialog'));
    const loans = document.createElement('section');
    loans.textContent = 'Đang tải sách đang mượn…';
    find('#reader-detail-body').append(loans);
    request('/loans/items?status=borrowed&reader_id=' + id, {signal}).then(({data}) => {
      loans.innerHTML = '<h3 class="manage-detail-title">Sách đang mượn</h3>' +
        (data.map(item => `<p>${esc(item.ten_sach)} · ${esc(item.ma_ban_sach)} · Hạn trả ${esc(dateText(item.due_date))}</p>`).join('') || '<p>Chưa có sách đang mượn.</p>');
    }).catch(error => { if (!signal.aborted) loans.textContent = error.message; });
  }
  root.addEventListener('input', event => { if (event.target.id === 'reader-search') { pager.reset('readers'); draw(); } });
  root.addEventListener('change', event => { if (event.target.id === 'reader-filter') { pager.reset('readers'); draw(); } });
  root.addEventListener('click', async event => {
    if (event.target.closest('[data-close]')) { event.target.closest('dialog')?.close(); return; }
    if (event.target.closest('[data-add-reader]')) { openForm(); return; }
    const detail = event.target.closest('[data-detail]'); if (detail) { openDetail(Number(detail.dataset.detail)); return; }
    if (event.target.closest('[data-edit-reader]')) { const row = readers.find(item => Number(item.doc_gia_id) === Number(selectedId)); find('#reader-detail-dialog').close(); openForm(row); return; }
    const card = event.target.closest('[data-card]');
    if (card) {
      const action = card.dataset.card;
      if (action === 'lock') {
        find('#reader-lock-form').reset();
        find('#reader-lock-error').textContent = '';
        find('#reader-lock-name').textContent = readers.find(row => Number(row.doc_gia_id) === Number(selectedId))?.ho_ten || '';
        dialogOpen(lockDialog);
        return;
      }
      card.disabled = true; find('#reader-detail-error').textContent = '';
      try { await request(`/readers/${selectedId}/card`, { method: 'POST', body: { action }, signal }); if (signal.aborted) return; find('#reader-detail-dialog').close(); await reload(); toast(action === 'renew' ? 'Đã gia hạn thẻ.' : 'Đã mở khóa thẻ.'); }
      catch (error) { if (!signal.aborted) find('#reader-detail-error').textContent = error.message; }
      finally { if (!signal.aborted) card.disabled = false; }
    }
    if (event.target.closest('#reader-eligibility')) {
      const button = find('#reader-eligibility'); button.disabled = true;
      try { const result = (await request(`/readers/${selectedId}/eligibility`, { signal })).data; if (signal.aborted) return; const output = find('#reader-eligibility-result'); output.hidden = false; output.textContent = result.eligible ? 'Thẻ đủ điều kiện sử dụng.' : `Không đủ điều kiện: ${eligibilityLabels[result.reason] || result.reason}`; }
      catch (error) { if (!signal.aborted) find('#reader-detail-error').textContent = error.message; }
      finally { if (!signal.aborted) button.disabled = false; }
    }
  });
  root.addEventListener('submit', async event => {
    if (event.target.id === 'reader-lock-form') {
      event.preventDefault();
      const form = event.target, reason = formValue(form, 'reason').trim();
      if (!reason) { find('#reader-lock-error').textContent = 'Vui lòng nhập lý do khóa thẻ.'; return; }
      const button = form.querySelector('[type="submit"]'); button.disabled = true;
      find('#reader-lock-error').textContent = '';
      try { await request(`/readers/${selectedId}/card`, { method: 'POST', body: { action: 'lock', reason }, signal }); if (signal.aborted) return; lockDialog.close(); find('#reader-detail-dialog').close(); await reload(); toast('Đã khóa thẻ.'); }
      catch (error) { if (!signal.aborted) find('#reader-lock-error').textContent = error.message; }
      finally { if (!signal.aborted) button.disabled = false; }
      return;
    }
    if (event.target.id === 'reader-form') {
      event.preventDefault();
      const form = event.target;
      const button = form.querySelector('[type="submit"]'); button.disabled = true;
      find('#reader-form-error').textContent = '';
      const row = readers.find(item => Number(item.doc_gia_id) === Number(editingId));
      const body = { tai_khoan_id: row ? Number(row.tai_khoan_id) : Number(formValue(form, 'tai_khoan_id')), ho_ten: formValue(form, 'ho_ten').trim(), ngay_sinh: formValue(form, 'ngay_sinh') || null, dien_thoai: formValue(form, 'dien_thoai').trim(), dia_chi: formValue(form, 'dia_chi').trim() };
      try { await request('/readers' + (row ? `/${row.doc_gia_id}` : ''), { method: row ? 'PUT' : 'POST', body, signal }); if (signal.aborted) return; find('#reader-form-dialog').close(); await reload(); toast(row ? 'Đã cập nhật hồ sơ độc giả.' : 'Đã thêm độc giả.'); }
      catch (error) { if (!signal.aborted) find('#reader-form-error').textContent = error.message; }
      finally { if (!signal.aborted) button.disabled = false; }
    }
    if (event.target.id === 'reader-issue-form') {
      event.preventDefault();
      const form = event.target; const button = form.querySelector('[type="submit"]'); button.disabled = true;
      find('#reader-detail-error').textContent = '';
      try { await request(`/readers/${selectedId}/card`, { method: 'POST', body: { action: 'issue', ma_the: formValue(form, 'ma_the').trim() }, signal }); if (signal.aborted) return; find('#reader-detail-dialog').close(); await reload(); toast('Đã cấp thẻ độc giả.'); }
      catch (error) { if (!signal.aborted) find('#reader-detail-error').textContent = error.message; }
      finally { if (!signal.aborted) button.disabled = false; }
    }
  });
  draw();
  return () => container.closest('.content')?.classList.remove('manage-content');
}
