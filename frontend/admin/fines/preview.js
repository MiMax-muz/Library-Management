import {overduePanel} from '../../fines/overdue.js?v=counter-fines-1';
import { currentUser } from '../../shared/session.js';
import { request } from '../../shared/api.js';
import { esc } from '../shared/forms.js';
import { toast } from '../../shared/ui.js';
import { dialogOpen, manageRoot, money } from '../shared/manage.js';
import { createPager } from '../shared/pagination.js';

const types = { overdue: 'Quá hạn', lost: 'Mất sách', damaged: 'Hỏng không phục hồi', repair: 'Hỏng có thể sửa' };
function calculation(row) { try { return typeof row.calculation_json === 'string' ? JSON.parse(row.calculation_json) : row.calculation_json || {}; } catch { return {}; } }
function paymentTime(value) { return value ? `${esc(value)} UTC` : 'Chưa có'; }

export async function mount({ container, signal }) {
  const operator = ['admin', 'librarian'].includes(currentUser()?.vai_tro);
  const [recorded, overdue] = await Promise.all([request('/fines',{signal}),request('/loans/items?status=overdue',{signal})]);
  let rows = recorded.data;
  if (signal.aborted) return;
  const root = manageRoot(container, signal);
  root.classList.add('fines-page');
  const pager = createPager();
  root.innerHTML = `<section class="manage-stats three" aria-label="Tổng quan vi phạm"><div class="manage-stat"><span class="manage-stat-icon violet">▤</span><span>Khoản đã ghi nhận</span><strong id="fine-count-total">0</strong><small>Tất cả khoản phạt</small></div><div class="manage-stat"><span class="manage-stat-icon amber">◷</span><span>Còn phải thu</span><strong id="fine-due-total">0 đ</strong><small>Các khoản chưa thanh toán</small></div><div class="manage-stat"><span class="manage-stat-icon green">✓</span><span>Đã thu</span><strong id="fine-paid-total">0 đ</strong><small>Các khoản đã thanh toán</small></div></section>
  <section class="manage-panel"><div class="manage-panel-head"><div><h2>Các khoản phạt đã xác nhận</h2><p>Lọc theo độc giả, sách, loại vi phạm và trạng thái thanh toán.</p></div><span class="manage-tag" id="fine-count"></span></div><form class="manage-filters" id="fine-filter-form" role="search"><label class="manage-search"><span aria-hidden="true">⌕</span><input id="fine-search" type="search" placeholder="Tìm độc giả, sách hoặc mã bản…" aria-label="Tìm khoản phạt"></label><label class="manage-sr-only" for="fine-type">Loại vi phạm</label><select id="fine-type"><option value="all">Tất cả vi phạm</option><option value="overdue">Quá hạn</option><option value="lost">Mất sách</option><option value="damaged">Hỏng không phục hồi</option><option value="repair">Hỏng có thể sửa</option></select><label class="manage-sr-only" for="fine-state">Trạng thái thanh toán</label><select id="fine-state"><option value="all">Tất cả thanh toán</option><option value="due">Chưa thu</option><option value="paid">Đã thu</option></select><button type="submit" class="manage-button manage-primary">Tìm kiếm</button></form><div class="manage-table-scroll"><table class="manage-table"><thead><tr><th>MÃ</th><th>ĐỘC GIẢ / SÁCH</th><th>VI PHẠM</th><th>SỐ TIỀN</th><th>THANH TOÁN</th><th>THAO TÁC</th></tr></thead><tbody id="fine-rows"></tbody></table></div><div class="manage-table-foot"><span id="fine-summary"></span><span>Chọn “Chi tiết” để xem cách tính và lịch sử thu.</span></div></section>
  <dialog id="fine-detail-dialog" class="manage-dialog" aria-labelledby="fine-detail-title"><div class="manage-dialog-head"><div><p class="manage-eyebrow">CHI TIẾT KHOẢN PHẠT</p><h2 id="fine-detail-title"></h2><p id="fine-detail-subtitle"></p></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body" id="fine-detail-body"></div><div class="manage-dialog-actions"><button class="manage-button manage-outline" type="button" data-close>Đóng</button>${operator ? '<button class="manage-button manage-primary" id="fine-pay" type="button">Xác nhận thu tại quầy</button><button class="manage-button manage-primary" id="fine-return" type="button" hidden>Xác nhận đã nhận lại sách</button>' : ''}</div></dialog>
  ${operator ? '<dialog id="fine-confirm-dialog" class="manage-dialog compact" aria-labelledby="fine-confirm-title"><div class="manage-dialog-head"><div><p class="manage-eyebrow">XÁC NHẬN THANH TOÁN</p><h2 id="fine-confirm-title">Thu tiền tại quầy</h2></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body"><p id="fine-confirm-message"></p><label>Hình thức thanh toán<select id="fine-method"><option value="cash">Tiền mặt</option><option value="transfer">Chuyển khoản tại quầy</option></select></label><p class="manage-error" id="fine-confirm-error" role="alert"></p></div><div class="manage-dialog-actions"><button class="manage-button manage-outline" type="button" data-close>Hủy</button><button class="manage-button manage-primary" id="fine-confirm-pay" type="button">Xác nhận đã thu</button></div></dialog>' : ''}`;
  let overdueRows=overdue.data;
  let overdueSection;
  function drawOverdue(){
    overdueSection?.remove();
    if(!overdueRows.length)return;
    overdueSection=overduePanel(overdueRows,true,async item=>{
      if(!window.confirm('Xác nhận phí quá hạn '+money(item.accrued_fee)+' cho bản '+item.ma_ban_sach+' tính đến hôm nay? Sách vẫn đang được mượn; các ngày phát sinh tiếp theo sẽ được tính riêng.'))return;
      try{
        const result=(await request('/fines/loans/'+item.loan_item_id+'/confirm-overdue',{method:'POST',signal})).data;
        await reload();
        if(!signal.aborted)toast(result.already_confirmed?'Phí đến hôm nay đã được xác nhận.':'Đã ghi nhận khoản phạt '+money(result.amount)+'.');
      }catch(error){if(!signal.aborted)toast(error.message);}
    });
    find('.manage-stats').after(overdueSection);
  }
  const find = selector => root.querySelector(selector);
  let selectedId = null;
  let selectedReaderId = null;
  let expectedAmount = 0;
  let filters = {query:'', type:'all', state:'all'};
  function draw() {
    const {query, type, state} = filters;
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
    selectedReaderId = Number(row.doc_gia_id);
    expectedAmount = rows.filter(item=>Number(item.doc_gia_id)===selectedReaderId && !item.payment_id).reduce((total,item)=>total+Number(item.total||0),0);
    const calc = calculation(row);
    find('#fine-detail-title').textContent = `Khoản phạt #${id}`;
    find('#fine-detail-subtitle').textContent = `${row.ho_ten} · ${row.ma_ban_sach}`;
    find('#fine-detail-body').innerHTML = `<div class="manage-fine-grid"><div><span>Độc giả</span><strong>${esc(row.ho_ten)}</strong></div><div><span>Sách / bản sách</span><strong>${esc(row.ten_sach)} · ${esc(row.ma_ban_sach)}</strong></div><div><span>Loại vi phạm</span><strong>${esc(types[row.violation] || row.violation)}</strong></div><div><span>Trạng thái phiếu mượn</span><strong>${esc(({borrowed:'Đang mượn',returned:'Đã trả',damaged:'Đã nhận sách hỏng',lost:'Đã ghi nhận mất'})[row.loan_status] || 'Chưa xác định')}</strong></div><div><span>Bản sách trong kho</span><strong>${esc(({available:"Có sẵn",borrowed:"Đang mượn",awaiting_payment:"Chờ thu phí tại quầy",damaged:"Hỏng",lost:"Mất"})[row.copy_status] || "Chưa xác định")}</strong></div><div><span>Thanh toán</span><strong>${row.payment_id ? 'Đã thu' : 'Chưa thu'}</strong></div><div><span>Số ngày quá hạn</span><strong>${Number(calc.days) || 0} ngày</strong></div><div><span>Phạt quá hạn</span><strong>${money(calc.overdue)}</strong></div><div><span>Bồi thường / sửa chữa</span><strong>${money(calc.compensation)}</strong></div><div><span>Lịch sử thu</span><strong>${row.payment_id ? `${money(row.paid_amount)} · ${paymentTime(row.paid_at)}` : 'Chưa có'}</strong></div></div><div class="manage-total-box"><span>Tổng tiền phạt</span><strong>${money(row.total)}</strong></div><p class="manage-evidence"><strong>Căn cứ:</strong> ${esc(row.evidence || 'Không có')}</p>`;
    if(expectedAmount>0){
      const balance=document.createElement('div');balance.className='manage-total-box';
      const label=document.createElement('span');label.textContent='Tổng nợ đã xác nhận của độc giả';
      const value=document.createElement('strong');value.textContent=money(expectedAmount);
      balance.append(label,value);find('#fine-detail-body').append(balance);
    }
    if (operator) find('#fine-pay').hidden = Boolean(row.payment_id) || expectedAmount <= 0;
    if (operator) find('#fine-return').hidden = !(row.payment_id && row.loan_status === 'borrowed');
    if (!find('#fine-detail-dialog').open) dialogOpen(find('#fine-detail-dialog'));
  }
  async function reload() {
    const [recorded,overdue]=await Promise.all([request('/fines',{signal}),request('/loans/items?status=overdue',{signal})]);
    if(signal.aborted)return;
    rows=recorded.data;overdueRows=overdue.data;drawOverdue();draw();
  }
  find('#fine-filter-form').addEventListener('submit', event => {
    event.preventDefault();
    filters = {
      query: find('#fine-search').value.trim().toLocaleLowerCase('vi'),
      type: find('#fine-type').value,
      state: find('#fine-state').value
    };
    pager.reset('fines');
    draw();
  });
  root.addEventListener('click', async event => {
    if (event.target.closest('[data-close]')) { event.target.closest('dialog')?.close(); return; }
    const fineButton = event.target.closest('[data-fine]'); if (fineButton) { showDetail(Number(fineButton.dataset.fine)); return; }
    if (operator && event.target.closest('#fine-return')) {
      const row=rows.find(item=>Number(item.fine_id)===Number(selectedId));
      if(!row?.payment_id || row.loan_status!=='borrowed')return;
      if(!window.confirm('Đã nhận lại bản '+row.ma_ban_sach+' nguyên vẹn tại quầy?'))return;
      const button=find('#fine-return');
      button.disabled=true;
      try {
        await request('/loans/items/'+row.loan_item_id+'/return',{method:'POST',body:{violation:'overdue'},signal});
        await reload();
        if(!signal.aborted && selectedId===Number(row.fine_id) && find('#fine-detail-dialog').open)showDetail(selectedId);
      } catch(error){if(!signal.aborted)toast(error.message);}
      finally{button.disabled=false;}
      return;
    }
    if (operator && event.target.closest('#fine-pay')) {
      const row = rows.find(item => Number(item.fine_id) === Number(selectedId)); if (!row || row.payment_id) return;
      find('#fine-method').value='cash';
      find('#fine-confirm-message').textContent = `Xác nhận đã nhận đủ ${money(expectedAmount)} cho toàn bộ khoản phạt chưa thu của ${row.ho_ten} (${row.email})? Không hỗ trợ thu riêng từng khoản.`;
      find('#fine-confirm-error').textContent = '';
      find('#fine-detail-dialog').close(); dialogOpen(find('#fine-confirm-dialog')); return;
    }
    if (operator && event.target.closest('#fine-confirm-pay')) {
      const button = find('#fine-confirm-pay'); button.disabled = true; find('#fine-confirm-error').textContent = '';
      try {
        const path='/fines/readers/'+selectedReaderId+'/pay';
        const body={method:find('#fine-method').value,expected_amount:expectedAmount};
        const result=(await request(path,{method:'POST',body,signal})).data; if (signal.aborted) return; find('#fine-confirm-dialog').close(); await reload(); if(signal.aborted)return; showDetail(selectedId); toast('Đã ghi nhận '+money(result.amount)+' cho '+result.fine_count+' khoản phạt.'); }
      catch (error) { if (!signal.aborted) find('#fine-confirm-error').textContent = error.message; }
      finally { if (!signal.aborted) button.disabled = false; }
    }
  });
  drawOverdue();draw();
  return () => container.closest('.content')?.classList.remove('manage-content');
}
