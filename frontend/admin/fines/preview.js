import { currentUser } from '../../shared/session.js';
import { request } from '../../shared/api.js';
import { esc } from '../shared/forms.js';
import { toast } from '../../shared/ui.js';
import { dialogOpen, formValue, localToday, manageRoot, money } from '../shared/manage.js';
import { createPager } from '../shared/pagination.js';

const types = { overdue: 'Quá hạn', lost: 'Mất sách', damaged: 'Hỏng không phục hồi', repair: 'Hỏng có thể sửa' };
function calculation(row) { try { return typeof row.calculation_json === 'string' ? JSON.parse(row.calculation_json) : row.calculation_json || {}; } catch { return {}; } }
function paymentTime(value) { return value ? `${esc(value)} UTC` : 'Chưa có'; }

export async function mount({ container, signal }) {
  const operator = ['admin', 'librarian'].includes(currentUser()?.vai_tro);
  let rows = (await request('/fines', { signal })).data;
  if (signal.aborted) return;
  const root = manageRoot(container, signal);
  const pager = createPager();
  root.innerHTML = `<div class="manage-head"><div><p class="manage-eyebrow">THEO DÕI TIỀN PHẠT</p><h1>${operator ? 'Quản lý vi phạm' : 'Vi phạm của tôi'}</h1><p>Tra cứu khoản phạt, xem căn cứ tính phí và trạng thái thanh toán.</p></div>${operator ? '<a class="manage-button manage-outline" href="#/loans">Mở phiếu mượn / trả</a>' : ''}</div>
  <section class="manage-stats three" aria-label="Tổng quan vi phạm"><div class="manage-stat"><span class="manage-stat-icon violet">▤</span><span>Khoản đã ghi nhận</span><strong id="fine-count-total">0</strong><small>Tất cả khoản phạt</small></div><div class="manage-stat"><span class="manage-stat-icon amber">◷</span><span>Còn phải thu</span><strong id="fine-due-total">0 đ</strong><small>Các khoản chưa thanh toán</small></div><div class="manage-stat"><span class="manage-stat-icon green">✓</span><span>Đã thu</span><strong id="fine-paid-total">0 đ</strong><small>Các khoản đã thanh toán</small></div></section>
  ${operator ? `<section class="manage-panel manage-calculator"><div class="manage-panel-head"><div><h2>Tính thử phí quá hạn</h2><p>Ước tính trước khi xác nhận trả sách trong phiếu mượn.</p></div><span class="manage-tag">Công cụ hỗ trợ</span></div><form id="fine-preview-form" class="manage-calculator-form"><label class="manage-field">Hạn trả<input type="date" name="due_date" required></label><label class="manage-field">Ngày trả thực tế<input type="date" name="return_date" value="${localToday()}" required></label><label class="manage-field">Số cuốn cùng hạn trả<input type="number" name="count" min="1" max="1000" value="1" required></label><button class="manage-button manage-primary" type="submit">Tính phí</button></form><p class="manage-result" id="fine-preview-result" role="status">Chọn ngày và số cuốn để xem khoản dự kiến.</p><p class="manage-error" id="fine-preview-error" role="alert"></p><p class="manage-help">Đơn giá lấy từ chính sách hiện tại. Khoản phạt thật được ghi khi xác nhận trả sách.</p></section>` : ''}
  <section class="manage-panel"><div class="manage-panel-head"><div><h2>Các khoản phạt đã xác nhận</h2><p>Lọc theo độc giả, sách, loại vi phạm và trạng thái thanh toán.</p></div><span class="manage-tag" id="fine-count"></span></div><div class="manage-filters"><label class="manage-search"><span aria-hidden="true">⌕</span><input id="fine-search" type="search" placeholder="Tìm độc giả, sách hoặc mã bản…" aria-label="Tìm khoản phạt"></label><label class="manage-sr-only" for="fine-type">Loại vi phạm</label><select id="fine-type"><option value="all">Tất cả vi phạm</option><option value="overdue">Quá hạn</option><option value="lost">Mất sách</option><option value="damaged">Hỏng không phục hồi</option><option value="repair">Hỏng có thể sửa</option></select><label class="manage-sr-only" for="fine-state">Trạng thái thanh toán</label><select id="fine-state"><option value="all">Tất cả thanh toán</option><option value="due">Chưa thu</option><option value="paid">Đã thu</option></select></div><div class="manage-table-scroll"><table class="manage-table"><thead><tr><th>MÃ</th><th>ĐỘC GIẢ / SÁCH</th><th>VI PHẠM</th><th>SỐ TIỀN</th><th>THANH TOÁN</th><th>THAO TÁC</th></tr></thead><tbody id="fine-rows"></tbody></table></div><div class="manage-table-foot"><span id="fine-summary"></span><span>Chọn “Chi tiết” để xem cách tính và lịch sử thu.</span></div></section>
  <dialog id="fine-detail-dialog" class="manage-dialog" aria-labelledby="fine-detail-title"><div class="manage-dialog-head"><div><p class="manage-eyebrow">CHI TIẾT KHOẢN PHẠT</p><h2 id="fine-detail-title"></h2><p id="fine-detail-subtitle"></p></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body" id="fine-detail-body"></div><div class="manage-dialog-actions"><button class="manage-button manage-outline" type="button" data-close>Đóng</button>${operator ? '<button class="manage-button manage-primary" id="fine-pay" type="button">Thu toàn bộ tiền phạt</button>' : ''}</div></dialog>
  ${operator ? '<dialog id="fine-confirm-dialog" class="manage-dialog compact" aria-labelledby="fine-confirm-title"><div class="manage-dialog-head"><div><p class="manage-eyebrow">XÁC NHẬN THANH TOÁN</p><h2 id="fine-confirm-title">Thu tiền tại quầy</h2></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body"><p id="fine-confirm-message"></p><p class="manage-error" id="fine-confirm-error" role="alert"></p></div><div class="manage-dialog-actions"><button class="manage-button manage-outline" type="button" data-close>Hủy</button><button class="manage-button manage-primary" id="fine-confirm-pay" type="button">Xác nhận đã thu</button></div></dialog>' : ''}`;
  const find = selector => root.querySelector(selector);
  let selectedId = null;
  function draw() {
    const query = find('#fine-search').value.trim().toLocaleLowerCase('vi');
    const type = find('#fine-type').value;
    const state = find('#fine-state').value;
    const shown = rows.filter(row => (type === 'all' || row.violation === type) && (state === 'all' || (state === 'paid') === Boolean(row.payment_id)) && `${row.ho_ten} ${row.ten_sach} ${row.ma_ban_sach}`.toLocaleLowerCase('vi').includes(query));
    find('#fine-count-total').textContent = rows.length;
    find('#fine-due-total').textContent = money(rows.filter(row => !row.payment_id).reduce((total, row) => total + Number(row.total || 0), 0));
    find('#fine-paid-total').textContent = money(rows.filter(row => row.payment_id).reduce((total, row) => total + Number(row.paid_amount || 0), 0));
    find('#fine-count').textContent = `${rows.length} khoản`;
    find('#fine-summary').textContent = `Hiển thị ${shown.length} / ${rows.length} khoản phạt`;
    find('#fine-rows').innerHTML = shown.length ? pager.slice('fines', shown).map(row => `<tr><td><strong>#${Number(row.fine_id)}</strong></td><td><div class="manage-book-cell"><strong>${esc(row.ho_ten)}</strong><small>${esc(row.ten_sach)} · ${esc(row.ma_ban_sach)}</small></div></td><td>${esc(types[row.violation] || row.violation)}</td><td><strong>${money(row.total)}</strong></td><td><span class="manage-pill ${row.payment_id ? '' : 'amber'}">${row.payment_id ? 'Đã thu' : 'Chưa thu'}</span></td><td><button class="manage-table-action" type="button" data-fine="${Number(row.fine_id)}">Chi tiết</button></td></tr>`).join('') : '<tr><td class="manage-empty" colspan="6">Không tìm thấy khoản phạt phù hợp.</td></tr>';
    pager.mount(find('#fine-rows').closest('.manage-table-scroll'), 'fines', shown.length, draw);
  }
  function showDetail(id) {
    const row = rows.find(item => Number(item.fine_id) === Number(id)); if (!row) return;
    selectedId = id;
    const calc = calculation(row);
    find('#fine-detail-title').textContent = `Khoản phạt #${id}`;
    find('#fine-detail-subtitle').textContent = `${row.ho_ten} · ${row.ma_ban_sach}`;
    find('#fine-detail-body').innerHTML = `<div class="manage-fine-grid"><div><span>Độc giả</span><strong>${esc(row.ho_ten)}</strong></div><div><span>Sách / bản sách</span><strong>${esc(row.ten_sach)} · ${esc(row.ma_ban_sach)}</strong></div><div><span>Loại vi phạm</span><strong>${esc(types[row.violation] || row.violation)}</strong></div><div><span>Trạng thái</span><strong>${row.payment_id ? 'Đã thu' : 'Chưa thu'}</strong></div><div><span>Số ngày quá hạn</span><strong>${Number(calc.days) || 0} ngày</strong></div><div><span>Phạt quá hạn</span><strong>${money(calc.overdue)}</strong></div><div><span>Bồi thường / sửa chữa</span><strong>${money(calc.compensation)}</strong></div><div><span>Lịch sử thu</span><strong>${row.payment_id ? `${money(row.paid_amount)} · ${paymentTime(row.paid_at)}` : 'Chưa có'}</strong></div></div><div class="manage-total-box"><span>Tổng tiền phạt</span><strong>${money(row.total)}</strong></div><p class="manage-evidence"><strong>Căn cứ:</strong> ${esc(row.evidence || 'Không có')}</p>`;
    if (operator) find('#fine-pay').hidden = Boolean(row.payment_id) || Number(row.total) <= 0;
    dialogOpen(find('#fine-detail-dialog'));
  }
  async function reload() { const result = await request('/fines', { signal }); if (signal.aborted) return; rows = result.data; draw(); }
  root.addEventListener('input', event => { if (event.target.id === 'fine-search') { pager.reset('fines'); draw(); } });
  root.addEventListener('change', event => { if (['fine-type', 'fine-state'].includes(event.target.id)) { pager.reset('fines'); draw(); } });
  root.addEventListener('click', async event => {
    if (event.target.closest('[data-close]')) { event.target.closest('dialog')?.close(); return; }
    const fineButton = event.target.closest('[data-fine]'); if (fineButton) { showDetail(Number(fineButton.dataset.fine)); return; }
    if (operator && event.target.closest('#fine-pay')) {
      const row = rows.find(item => Number(item.fine_id) === Number(selectedId)); if (!row || row.payment_id) return;
      find('#fine-confirm-message').textContent = `Xác nhận đã nhận đủ ${money(row.total)} cho khoản phạt #${row.fine_id} tại quầy?`;
      find('#fine-confirm-error').textContent = '';
      find('#fine-detail-dialog').close(); dialogOpen(find('#fine-confirm-dialog')); return;
    }
    if (operator && event.target.closest('#fine-confirm-pay')) {
      const button = find('#fine-confirm-pay'); button.disabled = true; find('#fine-confirm-error').textContent = '';
      try { const result = (await request(`/fines/${selectedId}/pay`, { method: 'POST', body: {}, signal })).data; if (signal.aborted) return; find('#fine-confirm-dialog').close(); await reload(); toast(result.already_paid ? 'Khoản này đã được thu trước đó.' : 'Đã ghi nhận thanh toán đầy đủ.'); }
      catch (error) { if (!signal.aborted) find('#fine-confirm-error').textContent = error.message; }
      finally { if (!signal.aborted) button.disabled = false; }
    }
  });
  root.addEventListener('submit', async event => {
    if (event.target.id !== 'fine-preview-form') return;
    event.preventDefault(); const form = event.target; const button = form.querySelector('[type="submit"]'); button.disabled = true;
    find('#fine-preview-error').textContent = '';
    const body = { due_date: formValue(form, 'due_date'), return_date: formValue(form, 'return_date'), count: Number(formValue(form, 'count')), violation: 'overdue' };
    try { const preview = (await request('/fines/preview', { method: 'POST', body, signal })).data; if (signal.aborted) return; find('#fine-preview-result').textContent = preview.days ? `${preview.days} ngày × ${preview.count} cuốn × ${money(preview.policy.overdue_daily_vnd)} = ${money(preview.overdue)}. Đây là khoản tính dự kiến.` : 'Không phát sinh phí quá hạn theo ngày đã nhập.'; }
    catch (error) { if (!signal.aborted) find('#fine-preview-error').textContent = error.message; }
    finally { if (!signal.aborted) button.disabled = false; }
  });
  draw();
  return () => container.closest('.content')?.classList.remove('manage-content');
}
