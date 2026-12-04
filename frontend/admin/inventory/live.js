import {request} from '../../shared/api.js';
import {esc} from '../shared/forms.js';
import {toast} from '../../shared/ui.js';
import {createPager} from '../shared/pagination.js';

const labels = {available:'Khả dụng', awaiting_payment: 'Chờ thu phí tại quầy',borrowed:'Đang mượn',damaged:'Hỏng',lost:'Mất'};
const safeCover = /^(?:\/assets\/covers\/[a-zA-Z0-9_-]+\.svg|\/api\/books\/covers\/[a-f0-9]{32}\.(?:jpg|png|webp))$/;
const formatDate = (value, withTime = false) => {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T') + 'Z');
  if (Number.isNaN(date.getTime())) return esc(value);
  return new Intl.DateTimeFormat('vi-VN', {timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',...(withTime?{hour:'2-digit',minute:'2-digit',hour12:false}:{})}).format(date);
};
const pill = status => `<span class="inventory-pill ${esc(status)}">${esc(labels[status] || status)}</span>`;
const cover = row => safeCover.test(row.cover_path || '')
  ? `<img class="inventory-cover" src="${esc(row.cover_path)}" alt="" loading="lazy">`
  : `<span class="inventory-cover inventory-cover-empty" aria-hidden="true">${esc((row.ten_sach || '?').charAt(0).toLocaleUpperCase('vi'))}</span>`;

export async function mount({container,signal}) {
  const root = document.createElement('div');
  root.className = 'inventory-page';
  container.replaceChildren(root);
  const content = container.closest('.content');
  content?.classList.add('inventory-content');
  const pager = createPager();
  const state = {copies:[],today:0,history:[],historyTotal:0,page:1,perPage:25,tab:'copies',copyQuery:'',copyStatus:'all',copyLocation:'all',historyQuery:'',historyStatus:'all'};
  let selected = null;
  let historyRequest = 0;
  let searchTimer;

  root.innerHTML = `<div class="inventory-head"><div><p class="inventory-eyebrow">QUẢN LÝ KHO</p><h2>Kiểm kê bản sách</h2><p>Đối chiếu tình trạng thực tế của từng bản sách và lưu lại lịch sử kiểm kê.</p></div><span class="inventory-head-icon" aria-hidden="true">◎</span></div>
    <section class="inventory-stats" aria-label="Tổng quan kho sách"><div><span>Tổng bản sách</span><strong id="inventory-total">0</strong><small>Bản đang quản lý</small></div><div><span>Khả dụng</span><strong id="inventory-available">0</strong><small>Sẵn sàng cho mượn</small></div><div><span>Hỏng / mất</span><strong id="inventory-problem">0</strong><small>Cần theo dõi xử lý</small></div><div><span>Đã kiểm kê hôm nay</span><strong id="inventory-today">0</strong><small>Lượt ghi nhận hôm nay</small></div></section>
    <div class="inventory-tabs" role="tablist" aria-label="Nội dung kiểm kê"><button type="button" role="tab" data-tab="copies" aria-selected="true" aria-controls="inventory-copies-panel" class="active">Danh sách bản sách <b id="inventory-copies-badge">0</b></button><button type="button" role="tab" data-tab="history" aria-selected="false" aria-controls="inventory-history-panel">Lịch sử kiểm kê <b id="inventory-history-badge">0</b></button></div>
    <section id="inventory-copies-panel" class="inventory-panel" role="tabpanel"><div class="inventory-panel-head"><div><h3>Danh sách bản sách</h3><p>Chọn “Kiểm kê” tại bản sách cần đối chiếu để mở biểu mẫu.</p></div><span>Cập nhật theo từng bản sách</span></div><div class="inventory-filters"><input id="inventory-copy-query" class="input" type="search" placeholder="Tìm mã bản sách hoặc tên sách…" aria-label="Tìm bản sách"><select id="inventory-copy-status" class="select" aria-label="Lọc tình trạng bản sách"><option value="all">Tất cả tình trạng</option><option value="available">Khả dụng</option><option value="borrowed">Đang mượn</option><option value="damaged">Hỏng</option><option value="lost">Mất</option></select><select id="inventory-copy-location" class="select" aria-label="Lọc vị trí"><option value="all">Tất cả vị trí</option></select></div><div class="inventory-table-wrap"><table><thead><tr><th>BẢN SÁCH</th><th>VỊ TRÍ</th><th>TÌNH TRẠNG</th><th>KIỂM KÊ GẦN NHẤT</th><th>THAO TÁC</th></tr></thead><tbody id="inventory-copy-rows"></tbody></table></div><div class="inventory-foot"><span id="inventory-copy-summary"></span><span>Trạng thái “Đang mượn” phải khớp với phiếu mượn hiện hành.</span></div></section>
    <section id="inventory-history-panel" class="inventory-panel" role="tabpanel" hidden><div class="inventory-panel-head"><div><h3>Lịch sử kiểm kê</h3><p>Các lần ghi nhận tình trạng thực tế, mới nhất ở trên.</p></div></div><div class="inventory-filters"><input id="inventory-history-query" class="input" type="search" maxlength="100" placeholder="Tìm mã bản sách hoặc tên sách…" aria-label="Tìm trong lịch sử kiểm kê"><select id="inventory-history-status" class="select" aria-label="Lọc tình trạng đã kiểm kê"><option value="all">Tất cả tình trạng</option><option value="available">Khả dụng</option><option value="borrowed">Đang mượn</option><option value="damaged">Hỏng</option><option value="lost">Mất</option></select></div><div class="inventory-table-wrap"><table><thead><tr><th>THỜI GIAN</th><th>BẢN SÁCH</th><th>TÌNH TRẠNG GHI NHẬN</th><th>GHI CHÚ / CĂN CỨ</th><th>NGƯỜI KIỂM</th></tr></thead><tbody id="inventory-history-rows"></tbody></table></div><div class="inventory-foot"><span id="inventory-history-summary"></span><div class="inventory-pages"><button type="button" class="btn outline" data-page="prev">Trước</button><span id="inventory-page-label"></span><button type="button" class="btn outline" data-page="next">Sau</button></div></div></section>
    <dialog id="inventory-dialog" class="inventory-dialog" aria-labelledby="inventory-dialog-title"><form id="inventory-form"><div class="inventory-dialog-head"><div><p class="inventory-eyebrow">GHI NHẬN TÌNH TRẠNG</p><h3 id="inventory-dialog-title">Kiểm kê bản sách</h3></div><button type="button" data-close aria-label="Đóng hộp thoại">×</button></div><div class="inventory-dialog-body"><div class="inventory-copy-summary"><span id="inventory-dialog-cover"></span><div><strong id="inventory-dialog-book"></strong><small id="inventory-dialog-code"></small></div><span id="inventory-dialog-current"></span></div><div class="inventory-meta"><span>Vị trí lưu trữ</span><strong id="inventory-dialog-location"></strong></div><label class="inventory-field">Tình trạng thực tế *<select id="inventory-observed" class="select" name="observed_status" required></select></label><p id="inventory-loan-hint" class="inventory-loan-hint" hidden>Sách đang được mượn nên chỉ có thể ghi nhận “Đang mượn”. Muốn xử lý trả, mất hoặc hỏng, hãy dùng quy trình mượn / trả.</p><label class="inventory-field">Ghi chú / căn cứ *<textarea id="inventory-note" class="input" name="note" rows="4" maxlength="1000" required placeholder="Mô tả kết quả đối chiếu thực tế…"></textarea></label><div class="inventory-field-help"><span>Mô tả kết quả để tiện tra cứu sau này.</span><span id="inventory-note-count">0 / 1000</span></div><p id="inventory-error" class="inventory-error" role="alert"></p></div><div class="inventory-dialog-actions"><button type="button" class="btn outline" data-close>Hủy</button><button type="submit" class="btn" id="inventory-save">Lưu kiểm kê</button></div></form></dialog>`;

  const find = selector => root.querySelector(selector);
  const dialog = find('#inventory-dialog');

  function renderCopies() {
    const q = state.copyQuery.toLocaleLowerCase('vi').trim();
    const rows = state.copies.filter(row =>
      (String(row.ma_ban_sach).toLocaleLowerCase('vi').includes(q) || String(row.ten_sach).toLocaleLowerCase('vi').includes(q)) &&
      (state.copyStatus === 'all' || row.tinh_trang === state.copyStatus) &&
      (state.copyLocation === 'all' || row.ma_vi_tri === state.copyLocation)
    );
    find('#inventory-copy-rows').innerHTML = rows.length ? pager.slice('inventory-copies', rows).map(row => `<tr><td><div class="inventory-book-cell">${cover(row)}<span><strong>${esc(row.ten_sach)}</strong><small>${esc(row.ma_ban_sach)}</small></span></div></td><td>${esc(row.ma_vi_tri)}</td><td>${pill(row.tinh_trang)}</td><td>${formatDate(row.last_checked_at)}</td><td><button type="button" class="btn outline inventory-check-button" data-check="${esc(row.ban_sach_id)}">Kiểm kê</button></td></tr>`).join('') : '<tr><td class="inventory-empty" colspan="5">Không tìm thấy bản sách phù hợp.</td></tr>';
    pager.mount(find('#inventory-copy-rows').closest('.inventory-table-wrap'), 'inventory-copies', rows.length, renderCopies);
    find('#inventory-copy-summary').textContent = `Hiển thị ${rows.length} / ${state.copies.length} bản sách`;
    find('#inventory-copies-badge').textContent = state.copies.length;
    find('#inventory-total').textContent = state.copies.length;
    find('#inventory-available').textContent = state.copies.filter(row => row.tinh_trang === 'available' && Number(row.dang_luu_hanh) === 1 && Number(row.book_active) === 1).length;
    find('#inventory-problem').textContent = state.copies.filter(row => row.tinh_trang === 'damaged' || row.tinh_trang === 'lost').length;
    find('#inventory-today').textContent = state.today;
    const locations = [...new Set(state.copies.map(row => row.ma_vi_tri))].sort((a,b) => a.localeCompare(b, 'vi'));
    find('#inventory-copy-location').innerHTML = '<option value="all">Tất cả vị trí</option>' + locations.map(location => `<option value="${esc(location)}" ${state.copyLocation === location ? 'selected' : ''}>${esc(location)}</option>`).join('');
  }

  function renderHistory() {
    find('#inventory-history-rows').innerHTML = state.history.length ? state.history.map(row => `<tr><td>${formatDate(row.created_at, true)}</td><td><strong>${esc(row.ma_ban_sach)}</strong><small>${esc(row.ten_sach)}</small></td><td>${pill(row.observed_status)}</td><td class="inventory-note-cell">${esc(row.note)}</td><td>${esc(row.email)}</td></tr>`).join('') : '<tr><td class="inventory-empty" colspan="5">Không tìm thấy lần kiểm kê phù hợp.</td></tr>';
    find('#inventory-history-badge').textContent = state.historyTotal;
    const from = state.historyTotal ? (state.page - 1) * state.perPage + 1 : 0;
    const to = Math.min(state.page * state.perPage, state.historyTotal);
    find('#inventory-history-summary').textContent = `Hiển thị ${from}–${to} / ${state.historyTotal} lần kiểm kê`;
    find('#inventory-page-label').textContent = `Trang ${state.page} / ${Math.max(1, Math.ceil(state.historyTotal / state.perPage))}`;
    find('[data-page="prev"]').disabled = state.page <= 1;
    find('[data-page="next"]').disabled = state.page * state.perPage >= state.historyTotal;
  }

  async function loadHistory() {
    const sequence = ++historyRequest;
    const query = new URLSearchParams({q:state.historyQuery.trim(),status:state.historyStatus,page:String(state.page)});
    const result = await request('/inventory/checks?' + query, {signal});
    if (signal.aborted || sequence !== historyRequest) return;
    state.history = result.data.checks;
    state.historyTotal = Number(result.data.total) || 0;
    state.perPage = Number(result.data.per_page) || 25;
    renderHistory();
  }

  async function reload() {
    const [inventory] = await Promise.all([request('/inventory', {signal}), loadHistory()]);
    if (signal.aborted) return;
    state.copies = inventory.data.copies;
    state.today = Number(inventory.data.today_checks) || 0;
    renderCopies();
  }

  function openCheck(id) {
    selected = state.copies.find(row => Number(row.ban_sach_id) === Number(id));
    if (!selected) return;
    const form = find('#inventory-form');
    form.reset();
    find('#inventory-note').setCustomValidity('');
    find('#inventory-error').textContent = '';
    find('#inventory-note-count').textContent = '0 / 1000';
    find('#inventory-dialog-cover').innerHTML = cover(selected);
    find('#inventory-dialog-book').textContent = selected.ten_sach;
    find('#inventory-dialog-code').textContent = selected.ma_ban_sach;
    find('#inventory-dialog-location').textContent = selected.ma_vi_tri;
    find('#inventory-dialog-current').innerHTML = pill(selected.tinh_trang);
    const activeLoan = Number(selected.has_active_loan) === 1;
    const options = activeLoan ? ['borrowed'] : ['available','damaged','lost'];
    find('#inventory-observed').innerHTML = options.map(status => `<option value="${status}">${labels[status]}</option>`).join('');
    find('#inventory-observed').value = options.includes(selected.tinh_trang) ? selected.tinh_trang : options[0];
    find('#inventory-observed').disabled = activeLoan;
    find('#inventory-loan-hint').hidden = !activeLoan;
    dialog.showModal();
    find('#inventory-note').focus();
  }

  function switchTab(tab) {
    state.tab = tab;
    for (const button of root.querySelectorAll('[data-tab]')) {
      const active = button.dataset.tab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    }
    find('#inventory-copies-panel').hidden = tab !== 'copies';
    find('#inventory-history-panel').hidden = tab !== 'history';
  }

  root.addEventListener('click', event => {
    const check = event.target.closest('[data-check]');
    if (check) return openCheck(check.dataset.check);
    const tab = event.target.closest('[data-tab]');
    if (tab) return switchTab(tab.dataset.tab);
    const page = event.target.closest('.inventory-pages [data-page]');
    if (page && !page.disabled) {
      state.page += page.dataset.page === 'next' ? 1 : -1;
      loadHistory().catch(error => { if (!signal.aborted) toast(error.message); });
    }
    if (event.target.closest('[data-close]')) dialog.close();
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  find('#inventory-copy-query').addEventListener('input', event => { state.copyQuery = event.target.value; pager.reset('inventory-copies'); renderCopies(); });
  find('#inventory-copy-status').addEventListener('change', event => { state.copyStatus = event.target.value; pager.reset('inventory-copies'); renderCopies(); });
  find('#inventory-copy-location').addEventListener('change', event => { state.copyLocation = event.target.value; pager.reset('inventory-copies'); renderCopies(); });
  const changeHistory = () => {
    state.historyQuery = find('#inventory-history-query').value;
    state.historyStatus = find('#inventory-history-status').value;
    state.page = 1;
    historyRequest++;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadHistory().catch(error => { if (!signal.aborted) toast(error.message); }), 250);
  };
  find('#inventory-history-query').addEventListener('input', changeHistory);
  find('#inventory-history-status').addEventListener('change', changeHistory);
  find('#inventory-note').addEventListener('input', event => { event.target.setCustomValidity(''); find('#inventory-note-count').textContent = `${event.target.value.length} / 1000`; });
  find('#inventory-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!selected) return;
    const note = find('#inventory-note').value.trim();
    if (!note) { find('#inventory-note').setCustomValidity('Vui lòng nhập ghi chú / căn cứ.'); find('#inventory-note').reportValidity(); return; }
    const button = find('#inventory-save');
    button.disabled = true;
    find('#inventory-error').textContent = '';
    try {
      const status = Number(selected.has_active_loan) === 1 ? 'borrowed' : find('#inventory-observed').value;
      await request('/inventory', {method:'POST',body:{ban_sach_id:Number(selected.ban_sach_id),observed_status:status,note},signal});
    } catch (error) {
      if (!signal.aborted) find('#inventory-error').textContent = error.message;
      button.disabled = false;
      return;
    }
    button.disabled = false;
    const code = selected.ma_ban_sach;
    dialog.close();
    toast(`Đã ghi nhận kiểm kê ${code}.`);
    try { await reload(); }
    catch (error) { if (!signal.aborted) toast('Đã lưu kiểm kê nhưng chưa tải lại được dữ liệu: ' + error.message); }
  });

  const cleanup = () => { clearTimeout(searchTimer); if (dialog.open) dialog.close(); content?.classList.remove('inventory-content'); };
  signal.addEventListener('abort', cleanup, {once:true});
  await reload();
  return cleanup;
}
