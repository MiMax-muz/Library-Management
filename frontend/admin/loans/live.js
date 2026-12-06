import {groupReceipts,receiptForm} from './receipt-form.js';
import { request } from '../../shared/api.js';
import { esc } from '../shared/forms.js';
import { currentUser } from '../../shared/session.js';
import { toast } from '../../shared/ui.js';
import { dateText, initial, localToday, manageRoot, money } from '../shared/manage.js';
import { createPager } from '../shared/pagination.js';

const requestLabel = { pending: ['Chờ duyệt', 'amber'], approved: ['Chờ bàn giao', 'blue'], handed_over: ['Đã bàn giao', ''], rejected: ['Từ chối', 'red'], cancelled: ['Đã hủy', 'gray'] };
const itemLabel = { borrowed: ['Đang mượn', 'blue'], overdue: ['Quá hạn', 'red'], returned: ['Đã trả', ''], lost: ['Mất', 'red'], damaged: ['Hỏng', 'amber'] };
const safeCover = /^(?:\/assets\/covers\/[a-zA-Z0-9_-]+\.svg|\/api\/books\/covers\/[a-f0-9]{32}\.(?:jpg|png|webp))$/;
const pill = ([label, color]) => `<span class="manage-pill ${color}">${esc(label)}</span>`;
const empty = (span, text) => `<tr><td class="manage-empty" colspan="${span}">${esc(text)}</td></tr>`;
const cell = (title, value) => `<div><span>${esc(title)}</span><strong>${esc(value)}</strong></div>`;
const actionButton = (text, action, kind = 'manage-primary') => `<button class="manage-button ${kind}" type="button" data-action="${action}">${text}</button>`;
const number = value => Number(value) || 0;
const status = (item, today) => item.status === 'borrowed' && item.due_date < today ? 'overdue' : item.status;
function plusDays(value, days) { const date = new Date(`${value}T12:00:00`); date.setDate(date.getDate() + days); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function localDate(value, key = false) {
  if (!value) return key ? '' : '—';
  const date = new Date(String(value).replace(' ', 'T').replace(/Z?$/, 'Z'));
  if (Number.isNaN(date.getTime())) return key ? String(value).slice(0, 10) : dateText(value);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const get = type => parts.find(part => part.type === type)?.value;
  const iso = `${get('year')}-${get('month')}-${get('day')}`;
  return key ? iso : dateText(iso);
}

export async function mount({ container, signal }) {
  const staff = ['admin', 'librarian'].includes(currentUser()?.vai_tro);
  let requests = [], items = [], books = [], borrowDays = 0, tab = staff ? 'requests' : 'new';
  let active = null, confirmWork = null, busy = false;
  const basket = new Map(), bookCache = new Map();
  async function load() {
    const results = await Promise.all([request('/loans/requests', { signal }), request('/loans/items', { signal }), staff ? null : request('/books', { signal }), request('/loans/policy', { signal })]);
    if (signal.aborted) return;
    requests = results[0].data || []; items = results[1].data || []; books = results[2]?.data || [];
    borrowDays = Number(results[3].data.borrow_days);
    if (!Number.isInteger(borrowDays) || borrowDays < 1) throw new Error('Chưa có chính sách thời hạn mượn hợp lệ.');
  }
  await load();
  if (signal.aborted) return;
  const root = manageRoot(container, signal); root.classList.add('loans-page');
  const pager = createPager();
  root.innerHTML = `<section class="manage-stats" id="loans-stats" aria-label="Tổng quan mượn trả"></section>
  <div class="loans-tabs" id="loans-tabs" role="tablist" aria-label="Các khu vực mượn trả"></div>
  <section class="manage-panel loans-panel" id="loans-requests" role="tabpanel"><div class="manage-panel-head"><div><h2>${staff ? 'Yêu cầu mượn' : 'Yêu cầu của tôi'}</h2><p>${staff ? 'Duyệt yêu cầu, sau đó xác nhận bàn giao tại quầy.' : 'Theo dõi từng bước xử lý yêu cầu mượn sách của bạn.'}</p></div><span class="manage-tag" id="loans-request-count"></span></div><div class="manage-filters"><label class="manage-search"><span aria-hidden="true">⌕</span><input id="loans-request-search" type="search" placeholder="Tìm mã yêu cầu, độc giả hoặc tên sách…" aria-label="Tìm yêu cầu mượn"></label><select id="loans-request-filter" aria-label="Lọc trạng thái yêu cầu"><option value="all">Tất cả trạng thái</option><option value="pending">Chờ duyệt</option><option value="approved">Chờ bàn giao</option><option value="handed_over">Đã bàn giao</option><option value="rejected">Từ chối</option><option value="cancelled">Đã hủy</option></select></div><div class="manage-table-scroll"><table class="manage-table"><thead><tr><th>MÃ YÊU CẦU</th><th>${staff ? 'ĐỘC GIẢ' : 'MÃ BẢN SÁCH'}</th><th>SÁCH ĐĂNG KÝ</th><th>NGÀY GỬI</th><th>TRẠNG THÁI</th><th>THAO TÁC</th></tr></thead><tbody id="loans-request-rows"></tbody></table></div><div class="manage-table-foot"><span id="loans-request-summary"></span><span>Chọn “Xem chi tiết” để xử lý yêu cầu.</span></div></section>
  <section class="manage-panel loans-panel" id="loans-items" role="tabpanel" hidden><div class="manage-panel-head"><div><h2>${staff ? 'Phiếu mượn / trả' : 'Lịch sử mượn / trả của tôi'}</h2><p>Theo dõi từng bản sách, hạn trả và tình trạng khi nhận lại.</p></div><span class="manage-tag" id="loans-item-count"></span></div><div class="manage-filters loans-item-filters"><label class="manage-search"><span aria-hidden="true">⌕</span><input id="loans-item-search" type="search" placeholder="Tìm mã phiếu, tên sách, mã bản sách…" aria-label="Tìm phiếu mượn"></label><select id="loans-item-filter" aria-label="Lọc tình trạng"><option value="all">Tất cả tình trạng</option><option value="borrowed">Đang mượn</option><option value="overdue">Quá hạn</option><option value="returned">Đã trả</option><option value="lost">Mất</option><option value="damaged">Hỏng</option></select><label class="loans-date-label">Bàn giao từ <input id="loans-from" type="date"></label><label class="loans-date-label">đến <input id="loans-to" type="date"></label></div><div class="manage-table-scroll"><table class="manage-table"><thead><tr><th>BẢN SÁCH</th><th>${staff ? 'ĐỘC GIẢ' : 'MÃ PHIẾU'}</th><th>BÀN GIAO</th><th>HẠN TRẢ</th><th>TÌNH TRẠNG</th><th>THAO TÁC</th></tr></thead><tbody id="loans-item-rows"></tbody></table></div><div class="manage-table-foot"><span id="loans-item-summary"></span><span>Sau khi nhận sách, mở Quản lý vi phạm để xác nhận thu phí tại quầy.</span></div></section>
  ${staff ? `<section class="manage-panel loans-panel" id="loans-renewals" role="tabpanel" hidden><div class="manage-panel-head"><div><h2>Yêu cầu gia hạn chờ duyệt</h2><p>Mở phiếu để xem hạn trả và quyết định gia hạn.</p></div><span class="manage-tag" id="loans-renewal-count"></span></div><div class="manage-table-scroll"><table class="manage-table"><thead><tr><th>BẢN SÁCH</th><th>ĐỘC GIẢ</th><th>HẠN TRẢ HIỆN TẠI</th><th>SỐ LẦN GIA HẠN</th><th>THAO TÁC</th></tr></thead><tbody id="loans-renewal-rows"></tbody></table></div><div class="manage-table-foot"><span id="loans-renewal-summary"></span><span>Hệ thống kiểm tra điều kiện gia hạn trước khi duyệt.</span></div></section>` : `<section class="loans-reader-layout" id="loans-new" role="tabpanel" hidden><div class="manage-panel loans-catalog"><div class="manage-panel-head"><div><h2>Chọn sách muốn mượn</h2><p>Chỉ các bản sách sẵn có và được phép lưu hành mới hiển thị.</p></div></div><label class="manage-search loans-catalog-search"><span aria-hidden="true">⌕</span><input id="loans-book-search" type="search" placeholder="Tìm tên sách, mã sách hoặc ISBN…" aria-label="Tìm sách"></label><div class="loans-book-list" id="loans-book-list"></div></div><div class="manage-panel loans-basket"><div class="manage-panel-head"><div><h2>Danh sách đã chọn</h2><p>Kiểm tra mã bản sách trước khi gửi.</p></div><span class="manage-tag" id="loans-basket-count"></span></div><div id="loans-basket-list" class="loans-basket-list"></div><div class="loans-basket-bottom"><p>Thư viện sẽ kiểm tra thẻ, hạn mức và tình trạng kho khi xử lý yêu cầu.</p><button class="manage-button manage-primary" id="loans-submit" type="button">Gửi yêu cầu mượn</button></div></div></section>`}
  <dialog class="manage-dialog loans-dialog" id="loans-detail" aria-labelledby="loans-detail-title"><div class="manage-dialog-head"><div><p class="manage-eyebrow" id="loans-detail-eyebrow"></p><h2 id="loans-detail-title"></h2><p id="loans-detail-subtitle"></p></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body" id="loans-detail-body"></div><div class="manage-dialog-actions" id="loans-detail-actions"></div></dialog>
  <dialog class="manage-dialog compact loans-dialog" id="loans-confirm" aria-labelledby="loans-confirm-title"><div class="manage-dialog-head"><div><p class="manage-eyebrow">XÁC NHẬN THAO TÁC</p><h2 id="loans-confirm-title"></h2></div><button class="manage-close" type="button" data-close aria-label="Đóng">×</button></div><div class="manage-dialog-body"><p id="loans-confirm-message" class="loans-confirm-message"></p><div id="handover-fields" hidden><label>Ngày giờ bàn giao (giờ Việt Nam)<input type="datetime-local" id="handover-at" required></label><label>Hạn trả sách<input type="date" id="handover-due" required></label><p class="loans-policy-hint" id="handover-policy"></p></div><div id="cancel-fields" hidden><label for="loans-cancel-reason">Lý do hủy yêu cầu <span aria-hidden="true">*</span></label><textarea id="loans-cancel-reason" rows="3" maxlength="500" required></textarea></div><p class="manage-error" id="loans-confirm-error" role="alert"></p></div><div class="manage-dialog-actions"><button class="manage-button manage-outline" type="button" data-close>Để sau</button><button class="manage-button manage-primary" id="loans-confirm-submit" type="button">Xác nhận</button></div></dialog>`;
  const find = selector => root.querySelector(selector);
  const detailDialog = find('#loans-detail'), confirmDialog = find('#loans-confirm');
  const closeDetail = () => { if (detailDialog.open) detailDialog.close(); active = null; };
  function detail(eyebrow, title, subtitle, body, actions = '') {
    find('#loans-detail-eyebrow').textContent = eyebrow;
    find('#loans-detail-title').textContent = title;
    find('#loans-detail-subtitle').textContent = subtitle;
    find('#loans-detail-body').innerHTML = body;
    find('#loans-detail-actions').innerHTML = actionButton('Đóng', 'close', 'manage-outline') + actions;
    if (!detailDialog.open) detailDialog.showModal();
  }
  function confirm(title, message, label, work) {
    find('#handover-fields').hidden = true;
    find('#cancel-fields').hidden = true;
    find('#loans-cancel-reason').value = '';
    confirmWork = work;
    find('#loans-confirm-title').textContent = title;
    find('#loans-confirm-message').textContent = message;
    find('#loans-confirm-error').textContent = '';
    find('#loans-confirm-submit').textContent = label;
    confirmDialog.showModal();
  }
  async function save(path, body, message, nextTab = tab) {
    await request(path, { method: 'POST', body, signal });
    await load(); if (signal.aborted) return;
    bookCache.clear(); basket.clear(); closeDetail(); tab = nextTab; render(); toast(message);
    window.dispatchEvent(new Event('notifications-updated'));
  }
  function renderStats() {
    const today = localToday();
    const cards = staff ? [
      ['◷', 'amber', 'Chờ duyệt', requests.filter(row => row.status === 'pending').length, 'Yêu cầu mới cần xử lý'],
      ['⇥', 'blue', 'Chờ bàn giao', requests.filter(row => row.status === 'approved').length, 'Đã duyệt, chưa giao sách'],
      ['▤', 'green', 'Đang mượn', items.filter(row => row.status === 'borrowed').length, 'Bản sách đang lưu thông'],
      ['!', 'violet', 'Quá hạn', items.filter(row => status(row, today) === 'overdue').length, 'Cần theo dõi khi nhận trả']
    ] : [
      ['◷', 'amber', 'Chờ duyệt', requests.filter(row => row.status === 'pending').length, 'Yêu cầu của bạn'],
      ['▤', 'blue', 'Đang mượn', items.filter(row => row.status === 'borrowed').length, 'Bản sách chưa trả'],
      ['⌁', 'green', 'Sắp đến hạn', items.filter(row => row.status === 'borrowed' && row.due_date >= today && row.due_date <= plusDays(today, 7)).length, 'Trong 7 ngày tới'],
      ['!', 'violet', 'Quá hạn', items.filter(row => status(row, today) === 'overdue').length, 'Cần liên hệ thư viện']
    ];
    find('#loans-stats').innerHTML = cards.map(([icon, tone, label, value, hint]) => `<div class="manage-stat"><span class="manage-stat-icon ${tone}">${icon}</span><span>${label}</span><strong>${value}</strong><small>${hint}</small></div>`).join('');
  }
  function renderTabs() {
    const tabs = staff ? [['requests', 'Yêu cầu mượn', requests.filter(row => ['pending', 'approved'].includes(row.status)).length], ['items', 'Phiếu mượn / trả', items.length], ['renewals', 'Chờ gia hạn', items.filter(row => row.status === 'borrowed' && row.pending_renewal).length]] : [['new', 'Tạo yêu cầu', null], ['requests', 'Yêu cầu của tôi', requests.length], ['items', 'Lịch sử mượn / trả', items.length]];
    find('#loans-tabs').innerHTML = tabs.map(([id, label, value]) => `<button class="loans-tab ${tab === id ? 'active' : ''}" type="button" role="tab" id="loans-tab-${id}" aria-controls="loans-${id}" aria-selected="${tab === id}" data-tab="${id}">${label}${value === null ? '' : `<span>${value}</span>`}</button>`).join('');
    for (const id of ['requests', 'items', 'renewals', 'new']) { const panel = find(`#loans-${id}`); if (panel) { panel.hidden = id !== tab; panel.setAttribute('aria-labelledby', `loans-tab-${id}`); } }
  }
  function renderRequests() {
    const query = find('#loans-request-search').value.trim().toLocaleLowerCase('vi'), filter = find('#loans-request-filter').value;
    const rows = requests.filter(row => (filter === 'all' || row.status === filter) && `${row.request_id} ${row.doc_gia_id} ${row.ho_ten} ${(row.copies || []).map(copy => `${copy.ten_sach} ${copy.ma_ban_sach}`).join(' ')}`.toLocaleLowerCase('vi').includes(query));
    find('#loans-request-count').textContent = `${rows.length} yêu cầu`;
    find('#loans-request-summary').textContent = `Hiển thị ${rows.length} / ${requests.length} yêu cầu`;
    find('#loans-request-rows').innerHTML = pager.slice('loan-requests', rows).map(row => { const copies = row.copies || []; return `<tr><td><span class="loans-id">#YC-${esc(row.request_id)}</span></td><td>${staff ? `<div class="manage-person"><span class="manage-avatar">${esc(initial(row.ho_ten?.split(' ').at(-1)))}</span><span><strong>${esc(row.ho_ten)}</strong><small>Độc giả</small></span></div>` : esc(copies.map(copy => copy.ma_ban_sach).join(', '))}</td><td><div class="manage-book-cell"><strong>${esc(copies[0]?.ten_sach || '—')}</strong><small>${copies.length > 1 ? `và ${copies.length - 1} bản sách khác` : esc(copies[0]?.ma_ban_sach || '')}</small></div></td><td>${localDate(row.requested_at)}</td><td>${pill(requestLabel[row.status] || [row.status, 'gray'])}</td><td><button class="manage-table-action" type="button" data-request="${esc(row.request_id)}">Xem chi tiết →</button></td></tr>`; }).join('') || empty(6, 'Không có yêu cầu phù hợp.');
    pager.mount(find('#loans-request-rows').closest('.manage-table-scroll'), 'loan-requests', rows.length, renderRequests);
  }
  function renderItems() {
    const query = find('#loans-item-search').value.trim().toLocaleLowerCase('vi'), filter = find('#loans-item-filter').value, from = find('#loans-from').value, to = find('#loans-to').value, today = localToday();
    const rows = items.filter(row => (filter === 'all' || status(row, today) === filter || (filter === 'borrowed' && row.status === 'borrowed')) && (!from || localDate(row.handed_over_at, true) >= from) && (!to || localDate(row.handed_over_at, true) <= to) && `${row.request_id} ${row.loan_item_id} ${row.doc_gia_id} ${row.ho_ten} ${row.ten_sach} ${row.ma_ban_sach}`.toLocaleLowerCase('vi').includes(query));
    if(staff){ renderGroups(rows,'items');return; }
    find('#loans-item-count').textContent = `${rows.length} phiếu`;
    find('#loans-item-summary').textContent = `Hiển thị ${rows.length} / ${items.length} phiếu`;
    find('#loans-item-rows').innerHTML = pager.slice('loan-items', rows).map(row => `<tr><td><div class="manage-book-cell"><strong>${esc(row.ten_sach)}</strong><small>${esc(row.ma_ban_sach)} · #PM-${esc(row.loan_item_id)}</small></div></td><td>${staff ? esc(row.ho_ten) : `<span class="loans-id">#PM-${esc(row.loan_item_id)}</span>`}</td><td>${localDate(row.handed_over_at)}</td><td class="${status(row, today) === 'overdue' ? 'loans-overdue' : ''}">${dateText(row.due_date)}</td><td><div class="loans-pills">${pill(itemLabel[status(row, today)] || [row.status, 'gray'])}${row.pending_renewal ? '<span class="loans-pending">Chờ gia hạn</span>' : ''}</div></td><td><button class="manage-table-action" type="button" data-item="${esc(row.loan_item_id)}">Xem chi tiết →</button></td></tr>`).join('') || empty(6, 'Không có phiếu mượn phù hợp.');
    pager.mount(find('#loans-item-rows').closest('.manage-table-scroll'), 'loan-items', rows.length, renderItems);
  }
  function renderGroups(rows,mode){
    const review=mode==='renewals',key=review?'renewal':'item';
    const target=find('#loans-'+key+'-rows');
    const groups=groupReceipts(rows);
    const heads=review?['Phiếu mượn','Độc giả','Sách chờ gia hạn','Số yêu cầu','Thao tác']:['Phiếu mượn','Độc giả','Sách','Ngày bàn giao','Tiến độ trả','Thao tác'];
    target.closest('table').querySelector('thead tr').innerHTML=heads.map(h=>'<th>'+h+'</th>').join('');
    find('#loans-'+key+'-count').textContent=groups.length+' phiếu';
    find('#loans-'+key+'-summary').textContent=rows.length+' bản sách';
    target.innerHTML=pager.slice('loan-'+mode,groups).map(group=>{
      const row=group[0];
      const copies=items.filter(i=>String(i.request_id)===String(row.request_id));
      const ended=copies.filter(i=>i.status!=='borrowed').length;
      return '<tr><td>#'+esc(row.request_id)+'</td><td>'+esc(row.ho_ten)+'</td><td>'+group.map(i=>esc(i.ten_sach)+' ('+esc(i.ma_ban_sach)+')').join(', ')+'</td>'+
       (review?'<td>'+group.length+'</td>':'<td>'+localDate(row.handed_over_at)+'</td><td>'+ended+'/'+copies.length+' bản đã xử lý trả</td>')+
       '<td><button type="button" class="manage-table-action" data-receipt="'+esc(row.request_id)+'">Xem và xử lý</button></td></tr>';
    }).join('')||empty(heads.length,review?'Không có yêu cầu gia hạn chờ duyệt.':'Không có phiếu mượn phù hợp.');
    pager.mount(target.closest('.manage-table-scroll'),'loan-'+mode,groups.length,()=>review?renderRenewals():renderItems());
  }
  function renderRenewals(){
    if(staff)renderGroups(items.filter(i=>i.status==='borrowed'&&i.pending_renewal),'renewals');
  }
  function openReceipt(id){
    const review=tab==='renewals';
    const rows=items.filter(i=>String(i.request_id)===id && (!review || (i.status==='borrowed' && i.pending_renewal)));
    if(!rows.length)return;
    detail(review?'YÊU CẦU GIA HẠN':'PHIẾU MƯỢN / TRẢ','Phiếu #'+id,rows[0].ho_ten,'');
    const {form,selected}=receiptForm(rows,review,dateText);
    find('#loans-detail-body').append(form);
    form.onsubmit=event=>{
      event.preventDefault();
      const entries=selected();
      if(!entries.length)return;
      const description=entries.map(e=>{
        const row=rows.find(i=>i.loan_item_id===e.item_id);
        const result=review?(e.approve?'Duyệt đến '+dateText(row.proposed_due):'Từ chối'):{overdue:'Bình thường',repair:'Hỏng có thể sửa',damaged:'Hỏng',lost:'Mất'}[e.violation];
        return row.ma_ban_sach+' · '+result;
      }).join('; ');
      confirm(review?'Xác nhận xử lý gia hạn?':'Xác nhận nhận sách tại quầy?',description,'Xác nhận',()=>save('/loans/receipts/'+id+'/'+(review?'review':'return'),{items:entries},review?'Đã xử lý yêu cầu gia hạn.':'Đã ghi nhận trả sách.'));
    };
  }
  function renderBooks() {
    if (staff) return;
    const query = find('#loans-book-search').value.trim().toLocaleLowerCase('vi');
    const rows = books.filter(book => number(book.dang_luu_hanh) && number(book.available) > 0 && `${book.ten_sach} ${book.ma_sach} ${book.isbn || ''}`.toLocaleLowerCase('vi').includes(query));
    find('#loans-book-list').innerHTML = pager.slice('loan-books', rows).map(book => `<div class="loans-book-choice">${safeCover.test(book.cover_path || '') ? `<img class="loans-cover" src="${esc(book.cover_path)}" alt="Bìa sách ${esc(book.ten_sach)}" loading="lazy">` : '<span class="loans-cover loans-cover-empty" aria-label="Chưa có ảnh bìa">▤</span>'}<div><strong>${esc(book.ten_sach)}</strong><small>${esc(book.ma_sach)}${book.isbn ? ` · ISBN ${esc(book.isbn)}` : ''}</small><span class="loans-book-meta">${number(book.available)} bản khả dụng</span></div><button class="manage-table-action" type="button" data-book="${esc(book.sach_id)}">Chọn bản sách →</button></div>`).join('') || '<p class="loans-empty-books">Không tìm thấy sách khả dụng.</p>';
    pager.mount(find('#loans-book-list'), 'loan-books', rows.length, renderBooks);
    find('#loans-basket-count').textContent = `${basket.size} bản`;
    find('#loans-basket-list').innerHTML = basket.size ? [...basket.values()].map(copy => `<div class="loans-basket-item"><span><strong>${esc(copy.ten_sach)}</strong><small>${esc(copy.ma_ban_sach)} · ${esc(copy.ma_vi_tri)}</small></span><button type="button" data-remove="${esc(copy.ban_sach_id)}">Bỏ chọn</button></div>`).join('') : '<div class="loans-basket-empty"><span>▤</span>Chưa chọn bản sách nào.<br>Hãy chọn sách ở danh sách bên trái.</div>';
    find('#loans-submit').disabled = basket.size === 0;
  }
  function render() { renderStats(); renderTabs(); renderRequests(); renderItems(); renderRenewals(); renderBooks(); }
  function openRequest(id) {
    const row = requests.find(value => number(value.request_id) === id); if (!row) return;
    active = { type: 'request', id };
    const copies = row.copies || [];
    const body = `<div class="manage-detail-grid">${cell('Độc giả', row.ho_ten)}${cell('Ngày gửi', localDate(row.requested_at))}${cell('Mã yêu cầu', `#YC-${id}`)}<div><span>Trạng thái</span><strong>${pill(requestLabel[row.status] || [row.status, 'gray'])}</strong></div></div>${row.status === 'cancelled' && row.cancel_reason ? `<p class="loans-cancel-reason"><strong>Lý do hủy:</strong> ${esc(row.cancel_reason)}</p>` : ''}<h3 class="manage-detail-title">Bản sách đã chọn</h3><div class="loans-copy-list">${copies.map(copy => `<div class="loans-copy-row"><span><strong>${esc(copy.ten_sach)}</strong><small>Mã bản sách ${esc(copy.ma_ban_sach)}</small></span><span>1 bản</span></div>`).join('')}</div><p class="loans-note">${row.status === 'approved' ? 'Thủ thư xác nhận bàn giao tại quầy sau khi giao đủ sách cho độc giả.' : 'Hệ thống kiểm tra thẻ và hạn mức khi duyệt hoặc bàn giao.'}</p>`;
    let actions = '';
    if (staff && row.status === 'pending') actions += actionButton('Từ chối', 'reject', 'loans-danger') + actionButton('Duyệt yêu cầu', 'approve');
    if (currentUser()?.vai_tro === 'librarian' && row.status === 'approved') actions += actionButton('Xác nhận bàn giao', 'handover');
    if (['pending', 'approved'].includes(row.status)) actions = actionButton('Hủy yêu cầu', 'cancel', 'loans-danger') + actions;
    detail('YÊU CẦU MƯỢN', `Yêu cầu #YC-${id}`, `${copies.length} bản sách · ${row.ho_ten}`, body, actions);
  }
  function openItem(id) {
    const row = items.find(value => number(value.loan_item_id) === id); if (!row) return;
    active = { type: 'item', id };
    let body = `<div class="manage-detail-grid">${cell('Độc giả', row.ho_ten)}${cell('Mã bản sách', row.ma_ban_sach)}${cell('Ngày bàn giao', localDate(row.handed_over_at))}${cell('Hạn trả', dateText(row.due_date))}${cell('Số lần gia hạn', `${number(row.renewal_count)} lần`)}<div><span>Tình trạng</span><strong>${pill(itemLabel[status(row, localToday())] || [row.status, 'gray'])}</strong></div></div>`;
    if (row.pending_renewal) body += '<div class="manage-form-note">Có yêu cầu gia hạn đang chờ nhân viên duyệt.</div>';
    if (row.status !== 'borrowed') body += `<div class="manage-form-note">Lượt mượn đã kết thúc.${row.fine_total != null ? ` Khoản phạt đã ghi: <strong>${esc(money(row.fine_total))}</strong>.` : ''}</div>`;
    if (tab === 'items' && staff && row.status === 'borrowed') body += `<form id="loans-return-form" class="loans-return-form"><h3>Ghi nhận trả sách</h3><div class="manage-form-grid"><label class="manage-field full">Tình trạng khi trả<select id="loans-condition" name="violation"><option value="overdue">Bình thường (tính quá hạn nếu có)</option><option value="lost">Mất sách</option><option value="damaged">Hỏng không phục hồi</option><option value="repair">Hỏng có thể sửa</option></select></label><label class="manage-field" id="loans-repair-cost-field" hidden>Chi phí sửa <b>*</b><input id="loans-repair-cost" name="repair_cost" type="number" min="0" step="1" placeholder="Ví dụ: 30000"></label><label class="manage-field" id="loans-repair-evidence-field" hidden>Căn cứ sửa chữa <b>*</b><input id="loans-repair-evidence" name="repair_evidence" type="text" maxlength="1000" placeholder="Mô tả hư hỏng, báo giá…"></label></div><p class="manage-form-note">Nhận sách tại quầy để chốt phí. Bản sách nguyên vẹn có thể mượn lại ngay khi đã thu đủ phí hoặc khi phí bằng 0.</p><button class="manage-button manage-primary" type="submit">Xác nhận trả sách</button></form>`;
    let actions = '';
    if (row.status === 'borrowed' && row.pending_renewal && staff) actions += actionButton('Từ chối gia hạn', 'renew-reject', 'loans-danger') + actionButton('Duyệt gia hạn', 'renew-approve');
    if (row.status === 'borrowed' && !row.pending_renewal) actions += actionButton('Yêu cầu gia hạn', 'renew-request', 'manage-outline');
    detail(tab === 'renewals' ? 'YÊU CẦU GIA HẠN' : 'PHIẾU MƯỢN / TRẢ', row.ten_sach, `${row.ma_ban_sach} · Phiếu #PM-${id}`, body, actions);
  }
  async function openBook(id) {
    const summary = books.find(book => number(book.sach_id) === id); if (!summary) return;
    active = { type: 'book', id };
    detail('BẢN SÁCH KHẢ DỤNG', summary.ten_sach, summary.ma_sach, '<p class="loans-note">Đang tải các bản sách…</p>');
    try {
      const book = bookCache.get(id) || (await request(`/books/${id}`, { signal })).data;
      if (signal.aborted || active?.type !== 'book' || active.id !== id || !detailDialog.open) return;
      bookCache.set(id, book);
      const copies = (book.copies || []).filter(copy => copy.tinh_trang === 'available' && number(copy.dang_luu_hanh) && number(book.dang_luu_hanh));
      find('#loans-detail-body').innerHTML = `<p class="loans-note">Chọn đúng bản sách còn khả dụng và được phép lưu hành.</p><div class="loans-copy-list">${copies.map(copy => `<div class="loans-copy-row"><span><strong>${esc(copy.ma_ban_sach)}</strong><small>Vị trí: ${esc(copy.ma_vi_tri)}</small></span><button class="manage-table-action" type="button" data-copy="${esc(copy.ban_sach_id)}" ${basket.has(number(copy.ban_sach_id)) ? 'disabled' : ''}>${basket.has(number(copy.ban_sach_id)) ? 'Đã chọn' : 'Chọn bản này'}</button></div>`).join('') || '<p class="loans-note">Hiện không còn bản sách khả dụng.</p>'}</div>`;
    } catch (error) { if (!signal.aborted && detailDialog.open) find('#loans-detail-body').innerHTML = `<p class="manage-error" role="alert">${esc(error.message)}</p>`; }
  }
  function requestAction(action) {
    const row = requests.find(value => number(value.request_id) === active?.id); if (!row) return;
    const labels = { approve: ['Duyệt yêu cầu?', 'Yêu cầu chuyển sang chờ bàn giao.', 'Duyệt', 'Đã duyệt yêu cầu.'], reject: ['Từ chối yêu cầu?', 'Độc giả sẽ thấy yêu cầu đã bị từ chối.', 'Từ chối', 'Đã từ chối yêu cầu.'], cancel: ['Hủy yêu cầu?', 'Yêu cầu này sẽ được đánh dấu đã hủy.', 'Hủy yêu cầu', 'Đã hủy yêu cầu.'], handover: ['Xác nhận bàn giao?', 'Chỉ xác nhận sau khi đã giao đủ bản sách cho độc giả.', 'Đã giao sách', 'Đã xác nhận bàn giao.'] };
    const [title, message, label, success] = labels[action];
    const path = `/loans/requests/${row.request_id}/${action}`;
    if (action === 'cancel' && staff) {
      confirm(title, message, label, () => {
        const reason = find('#loans-cancel-reason').value.trim();
        if (!reason) throw new Error('Vui lòng nhập lý do hủy yêu cầu.');
        return save(path, { reason }, success);
      });
      find('#cancel-fields').hidden = false;
      find('#loans-cancel-reason').focus();
      return;
    }
    if (action !== 'handover') {
      confirm(title, message, label, () => save(path, {}, success));
      return;
    }
    const borrowed = find('#handover-at'), due = find('#handover-due');
    borrowed.value = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 16);
    const suggestDue = () => {
      due.min = borrowed.value.slice(0, 10);
      due.max = due.min ? plusDays(due.min, borrowDays) : '';
      due.value = due.max;
      find('#handover-policy').textContent = due.max ? `Gợi ý hạn trả: ${dateText(due.max)} · Tối đa ${borrowDays} ngày từ ngày bàn giao.` : '';
    };
    borrowed.oninput = suggestDue;
    suggestDue();
    confirm(title, message, label, () => {
      if (!borrowed.value || !due.value) throw new Error('Vui lòng nhập ngày giờ bàn giao và hạn trả.');
      if (due.value < borrowed.value.slice(0, 10)) throw new Error('Hạn trả phải từ ngày bàn giao trở đi.');
      if (due.value > due.max) throw new Error(`Hạn trả không được quá ${borrowDays} ngày từ ngày bàn giao.`);
      return save(path, { borrowed_at: borrowed.value, due_date: due.value }, success);
    });
    find('#handover-fields').hidden = false;
  }
  function renewalAction(action) {
    const row = items.find(value => number(value.loan_item_id) === active?.id); if (!row) return;
    if (action === 'renew-request') confirm('Gửi yêu cầu gia hạn?', 'Nhân viên sẽ xem xét yêu cầu trước khi thay đổi hạn trả.', 'Gửi yêu cầu', () => save(`/loans/items/${row.loan_item_id}/renew`, {}, 'Đã gửi yêu cầu gia hạn.'));
    else { const approve = action === 'renew-approve'; confirm(approve ? 'Duyệt gia hạn?' : 'Từ chối gia hạn?', approve ? 'Hạn trả mới được tính theo chính sách hiện tại.' : 'Yêu cầu gia hạn sẽ được kết thúc.', approve ? 'Duyệt' : 'Từ chối', () => save(`/loans/renewals/${row.pending_renewal}`, { approve }, approve ? 'Đã duyệt gia hạn.' : 'Đã từ chối gia hạn.')); }
  }
  root.addEventListener('click', async event => {
    const close = event.target.closest('[data-close]'); if (close) { close.closest('dialog').close(); return; }
    const targetTab = event.target.closest('[data-tab]'); if (targetTab) { tab = targetTab.dataset.tab; renderTabs(); return; }
    const requestButton = event.target.closest('[data-request]'); if (requestButton) { openRequest(number(requestButton.dataset.request)); return; }
    const receiptButton=event.target.closest('[data-receipt]'); if(receiptButton){openReceipt(receiptButton.dataset.receipt);return;}
    const itemButton = event.target.closest('[data-item]'); if (itemButton) { openItem(number(itemButton.dataset.item)); return; }
    const bookButton = event.target.closest('[data-book]'); if (bookButton) { await openBook(number(bookButton.dataset.book)); return; }
    const copyButton = event.target.closest('[data-copy]'); if (copyButton) { const book = bookCache.get(active?.id), copy = book?.copies.find(value => number(value.ban_sach_id) === number(copyButton.dataset.copy)); if (copy && copy.tinh_trang === 'available' && number(copy.dang_luu_hanh)) { basket.set(number(copy.ban_sach_id), { ...copy, ten_sach: book.ten_sach }); closeDetail(); renderBooks(); } return; }
    const remove = event.target.closest('[data-remove]'); if (remove) { basket.delete(number(remove.dataset.remove)); renderBooks(); return; }
    const action = event.target.closest('[data-action]'); if (action) { const op = action.dataset.action; if (op === 'close') closeDetail(); else if (['approve', 'reject', 'cancel', 'handover'].includes(op)) requestAction(op); else renewalAction(op); return; }
    if (event.target.id === 'loans-submit' && basket.size) { const copyIds = [...basket.keys()]; confirm('Gửi yêu cầu mượn?', `Gửi ${copyIds.length} bản sách đã chọn đến thư viện để xét duyệt.`, 'Gửi yêu cầu', () => save('/loans/requests', { copy_ids: copyIds }, 'Đã gửi yêu cầu mượn.', 'requests')); }
  });
  find('#loans-tabs').addEventListener('keydown', event => { if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return; const tabs = [...find('#loans-tabs').querySelectorAll('[data-tab]')], index = tabs.indexOf(document.activeElement); if (index < 0) return; event.preventDefault(); tab = tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length].dataset.tab; renderTabs(); find(`#loans-tab-${tab}`).focus(); });
  for (const [selector, type, key, draw] of [['#loans-request-search', 'input', 'loan-requests', renderRequests], ['#loans-request-filter', 'change', 'loan-requests', renderRequests], ['#loans-item-search', 'input', 'loan-items', renderItems], ['#loans-item-filter', 'change', 'loan-items', renderItems], ['#loans-from', 'change', 'loan-items', renderItems], ['#loans-to', 'change', 'loan-items', renderItems]]) find(selector).addEventListener(type, () => { pager.reset(key); draw(); });
  if (!staff) find('#loans-book-search').addEventListener('input', () => { pager.reset('loan-books'); renderBooks(); });
  detailDialog.addEventListener('change', event => { if (event.target.id !== 'loans-condition') return; const repair = event.target.value === 'repair'; find('#loans-repair-cost-field').hidden = !repair; find('#loans-repair-evidence-field').hidden = !repair; find('#loans-repair-cost').required = repair; find('#loans-repair-evidence').required = repair; });
  detailDialog.addEventListener('submit', event => { if (event.target.id !== 'loans-return-form') return; event.preventDefault(); const row = items.find(value => number(value.loan_item_id) === active?.id); if (!row) return; const violation = find('#loans-condition').value, body = { violation }; if (violation === 'repair') { body.repair_cost = Number(find('#loans-repair-cost').value); body.repair_evidence = find('#loans-repair-evidence').value.trim(); } confirm('Xác nhận nhận trả?', `Ghi nhận ${row.ma_ban_sach} với tình trạng “${find('#loans-condition').selectedOptions[0].textContent}”. Kho và khoản phạt sẽ được cập nhật.`, 'Xác nhận trả', () => save(`/loans/items/${row.loan_item_id}/return`, body, 'Đã ghi nhận trả sách.')); });
  find('#loans-confirm-submit').addEventListener('click', async () => { if (busy || !confirmWork) return; busy = true; const work = confirmWork, submit = find('#loans-confirm-submit'); submit.disabled = true; find('#loans-confirm-error').textContent = ''; try { await work(); if (confirmDialog.open) confirmDialog.close(); confirmWork = null; } catch (error) { if (!signal.aborted) find('#loans-confirm-error').textContent = error.message; } finally { busy = false; submit.disabled = false; } });
  for (const dialog of [detailDialog, confirmDialog]) dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  render();
}
