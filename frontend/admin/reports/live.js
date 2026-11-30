import { request } from '../../shared/api.js';
import { currentUser } from '../../shared/session.js';
import { esc } from '../shared/forms.js';
import { toast } from '../../shared/ui.js';

const number = value => Number(value) || 0;
const fmt = value => number(value).toLocaleString('vi-VN');
const money = value => `${fmt(value)} đ`;
const sum = rows => (rows || []).reduce((total, row) => total + number(row.total), 0);
const count = (rows, key, value) => number((rows || []).find(row => row[key] === value)?.total);
const label = (code, labels) => labels[code] || code;
const bookLabels = { available: 'Khả dụng', borrowed: 'Đang mượn', damaged: 'Hỏng', lost: 'Mất' };
const requestLabels = { pending: 'Chờ duyệt', approved: 'Đã duyệt', handed_over: 'Đã bàn giao', rejected: 'Từ chối', cancelled: 'Đã hủy' };
const returnLabels = { returned: 'Bình thường', damaged: 'Hỏng', lost: 'Mất' };
const violationLabels = { overdue: 'Quá hạn', damaged: 'Hỏng sách', lost: 'Mất sách', repair: 'Sửa chữa' };
const roleLabels = { user: 'User', librarian: 'Nhân viên thư viện', admin: 'Admin' };
const policyGroups = [
  ['Mượn sách giấy', [
    ['borrow_per_request', 'Tối đa mỗi yêu cầu', 1, 50, 'Cuốn / yêu cầu'],
    ['borrow_total', 'Tổng sách đang mượn', 1, 100, 'Cuốn / độc giả'],
    ['borrow_days', 'Thời hạn mượn', 1, 365, 'Ngày']
  ]],
  ['Gia hạn', [
    ['renewal_limit', 'Số lần gia hạn', 0, 10, 'Lần / bản sách'],
    ['renewal_days', 'Thêm mỗi lần', 1, 90, 'Ngày'],
    ['renewal_overdue_days', 'Quá hạn còn được xét', 0, 30, 'Ngày']
  ]],
  ['Tiền phạt', [['overdue_daily_vnd', 'Phạt quá hạn mỗi ngày', 0, 1000000, 'Đồng / cuốn / ngày']]],
  ['Sách điện tử', [
    ['ebook_per_request', 'eBook mỗi yêu cầu', 1, 50, 'eBook / yêu cầu'],
    ['ebook_days', 'Thời hạn quyền đọc', 1, 365, 'Ngày']
  ]]
];

function localToday() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = type => parts.find(part => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
function dateLabel(date) { const [year, month, day] = date.split('-'); return `${day}/${month}/${year}`; }
function period(range) { return `${dateLabel(range.from)} – ${dateLabel(range.to)}`; }
function card(title, subtitle, content, extra = '') {
  return `<article class="reports-card ${extra}"><div class="reports-card-head"><div><h2>${title}</h2><p>${subtitle}</p></div></div>${content}</article>`;
}
function statusRows(rows, labels, css = {}) {
  if (!rows?.length) return '<p class="reports-empty">Chưa có dữ liệu trong kỳ báo cáo.</p>';
  return `<div class="reports-status-list">${rows.map(row => `<div><i class="reports-dot ${css[row.status] || ''}"></i><span>${esc(label(row.status, labels))}</span><strong>${fmt(row.total)}</strong></div>`).join('')}</div>`;
}
function overview(r, range) {
  const bookTotal = sum(r.books);
  const bars = ['available', 'borrowed', 'damaged', 'lost'].map((status, i) => {
    const value = count(r.books, 'status', status);
    const width = bookTotal ? Math.min(100, value / bookTotal * 100) : 0;
    return `<div class="reports-bar-row"><div><span>${bookLabels[status]}</span><strong>${fmt(value)}</strong></div><div class="reports-bar-track"><i class="reports-bar reports-bar-${i}" style="width:${width}%"></i></div></div>`;
  }).join('');
  const accountTotal = sum(r.accounts);
  const accountActive = (r.accounts || []).filter(row => row.status === 'active').reduce((total, row) => total + number(row.total), 0);
  const roles = ['user', 'librarian', 'admin'].map(role => `<div><span>${roleLabels[role]}</span><strong>${fmt((r.accounts || []).filter(row => row.role === role).reduce((total, row) => total + number(row.total), 0))}</strong></div>`).join('');
  return `<div class="reports-grid reports-overview-grid">
    ${card('Tình trạng kho sách', 'Số bản sách tại thời điểm hiện tại', `<div class="reports-bars">${bars}</div>`)}
    ${card('Độc giả & tài khoản', 'Thông tin quản lý hiện tại', `<div class="reports-split"><div><span>Thẻ không bị khóa</span><strong>${fmt(count(r.cards, 'status', 'active'))}</strong><small>${fmt(count(r.cards, 'status', 'locked'))} thẻ bị khóa</small></div><div><span>Tài khoản</span><strong>${fmt(accountTotal)}</strong><small>${fmt(accountActive)} đang hoạt động</small></div></div><div class="reports-divider"></div><div class="reports-compact">${roles}</div>`)}
    ${card('Cần chú ý', 'Các chỉ số cần theo dõi', `<div class="reports-attention"><div><span class="reports-attention-icon">!</span><span><strong>${fmt(r.overdue?.total)} bản đang quá hạn</strong><small>Số đang mượn quá hạn tại thời điểm hiện tại</small></span></div><div><span class="reports-attention-icon reports-red">₫</span><span><strong>${money(r.fines?.outstanding_total)} còn phải thu</strong><small>Từ các khoản phạt ghi nhận trong kỳ</small></span></div></div>`, 'reports-attention-card')}
    ${card('Hoạt động trong kỳ', esc(period(range)), `<div class="reports-activity"><div><span>Yêu cầu mượn</span><strong>${fmt(sum(r.requests))}</strong></div><div><span>Bản sách đã trả</span><strong>${fmt(sum(r.returns))}</strong></div><div><span>Lượt lưu tiến độ eBook</span><strong>${fmt(r.ebook_reads?.total)}</strong></div><div><span>Độc giả đọc eBook</span><strong>${fmt(r.ebook_reads?.readers)}</strong></div></div>`)}
  </div>`;
}
function circulation(r) {
  const returned = sum(r.returns);
  return `<div class="reports-grid reports-circulation-grid">
    ${card('Yêu cầu mượn sách', 'Theo trạng thái trong kỳ báo cáo', `<div class="reports-card-total">${fmt(sum(r.requests))} yêu cầu</div>${statusRows(r.requests, requestLabels, { pending: 'reports-amber', approved: 'reports-green', handed_over: 'reports-blue', rejected: 'reports-red', cancelled: 'reports-red' })}`)}
    ${card('Bàn giao & trả sách', 'Hoạt động trong kỳ báo cáo', `<div class="reports-large-pair"><div><span>Phiếu bàn giao</span><strong>${fmt(r.handover?.loans)}</strong><small>${fmt(r.handover?.copies)} bản sách</small></div><div><span>Bản đã trả</span><strong>${fmt(returned)}</strong><small>${fmt(count(r.returns, 'status', 'returned'))} bình thường · ${fmt(count(r.returns, 'status', 'damaged'))} hỏng · ${fmt(count(r.returns, 'status', 'lost'))} mất</small></div></div><div class="reports-callout">Quá hạn đang mở: <strong>${fmt(r.overdue?.total)} bản</strong><span> — chỉ số hiện tại, không phụ thuộc kỳ báo cáo.</span></div>`)}
  </div>`;
}
function finance(r, range) {
  const types = r.fine_types || [];
  const table = `<div class="reports-table-scroll"><table><thead><tr><th>LOẠI VI PHẠM</th><th>SỐ KHOẢN</th><th>PHẢI THU</th><th>ĐÃ THU</th></tr></thead><tbody>${types.length ? types.map(row => `<tr><td>${esc(label(row.violation, violationLabels))}</td><td>${fmt(row.count)}</td><td>${money(row.due_total)}</td><td>${money(row.collected_total)}</td></tr>`).join('') : '<tr><td colspan="4" class="reports-empty">Chưa có khoản phạt trong kỳ báo cáo.</td></tr>'}</tbody></table></div>`;
  return `<div class="reports-grid reports-finance-grid">
    ${card('Tiền phạt trong kỳ', `Các khoản ghi nhận ${esc(period(range))}`, `<div class="reports-card-total">${fmt(r.fines?.fine_count)} khoản</div><div class="reports-finance-numbers"><div><span>Phải thu</span><strong>${money(r.fines?.due_total)}</strong></div><div><span>Còn phải thu</span><strong class="reports-text-amber">${money(r.fines?.outstanding_total)}</strong></div><div><span>Đã thu trong kỳ</span><strong class="reports-text-green">${money(r.fines?.collected_total)}</strong></div></div>${table}<p class="reports-subtle">Số đã thu gồm các khoản thanh toán trong kỳ cho tiền phạt được ghi nhận trong kỳ.</p>`, 'reports-finance-main')}
    ${card('Đọc sách điện tử', 'Hoạt động trong kỳ', `<div class="reports-ebook-number"><strong>${fmt(r.ebook_reads?.total)}</strong><span>lượt lưu tiến độ đọc</span></div><div class="reports-divider"></div><div class="reports-compact"><div><span>Độc giả đã đọc</span><strong>${fmt(r.ebook_reads?.readers)}</strong></div></div><p class="reports-subtle">Số lượt dựa trên các lần lưu tiến độ, không phải số lần mở tệp PDF.</p>`)}
  </div>`;
}
function policyForm(values) {
  const groups = policyGroups.map(([title, fields]) => `<fieldset class="reports-card"><legend>${title}</legend><div class="reports-field-grid">${fields.map(([key, text, min, max, unit]) => `<label>${text}<input type="number" name="${key}" min="${min}" max="${max}" step="1" value="${esc(values[key] ?? '')}" required><small>${unit}</small></label>`).join('')}</div></fieldset>`).join('');
  return `<div class="reports-policy-intro"><span>⚙</span><div><h2>Chính sách thư viện</h2><p>Giá trị mới áp dụng cho các thao tác tiếp theo; không tự sửa hạn trả hoặc khoản phạt đã ghi.</p></div></div><form id="reports-policy-form"><div class="reports-policy-grid">${groups}</div><p class="reports-form-error" id="reports-policy-error" role="alert"></p><div class="reports-policy-actions"><button class="reports-button reports-outline" type="button" id="reports-policy-reset">Đặt lại</button><button class="reports-button reports-primary" type="submit">Lưu chính sách</button></div></form>`;
}
function csvCell(value) {
  let raw = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(raw)) raw = `'${raw}`;
  return `"${raw.replaceAll('"', '""')}"`;
}
function exportCsv(r, range) {
  const rows = [
    ['Nhóm', 'Chỉ số', 'Giá trị'],
    ...r.books.map(row => ['Kho sách hiện tại', label(row.status, bookLabels), row.total]),
    ['Độc giả hiện tại', 'Tổng hồ sơ', r.readers.total],
    ...r.cards.map(row => ['Thẻ độc giả hiện tại', row.status === 'active' ? 'Không bị khóa' : row.status === 'locked' ? 'Bị khóa' : row.status, row.total]),
    ...r.accounts.map(row => ['Tài khoản hiện tại', `${label(row.role, roleLabels)} / ${row.status}`, row.total]),
    ...r.requests.map(row => ['Yêu cầu mượn trong kỳ', label(row.status, requestLabels), row.total]),
    ['Bàn giao trong kỳ', 'Số phiếu', r.handover.loans], ['Bàn giao trong kỳ', 'Số bản sách', r.handover.copies],
    ...r.returns.map(row => ['Bản sách trả trong kỳ', label(row.status, returnLabels), row.total]),
    ['Quá hạn hiện tại', 'Số bản', r.overdue.total],
    ['Tiền phạt ghi nhận trong kỳ', 'Số khoản', r.fines.fine_count],
    ['Tiền phạt ghi nhận trong kỳ', 'Phải thu (đ)', r.fines.due_total],
    ['Tiền phạt ghi nhận trong kỳ', 'Còn phải thu (đ)', r.fines.outstanding_total],
    ['Tiền phạt ghi nhận trong kỳ', 'Đã thu trong kỳ (đ)', r.fines.collected_total],
    ...r.fine_types.flatMap(row => [[`Phạt / ${label(row.violation, violationLabels)}`, 'Số khoản', row.count], [`Phạt / ${label(row.violation, violationLabels)}`, 'Phải thu (đ)', row.due_total], [`Phạt / ${label(row.violation, violationLabels)}`, 'Đã thu trong kỳ (đ)', row.collected_total]]),
    ['eBook trong kỳ', 'Lượt lưu tiến độ đọc', r.ebook_reads.total],
    ['eBook trong kỳ', 'Độc giả đã đọc', r.ebook_reads.readers]
  ];
  const blob = new Blob(['\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = `bao-cao-thu-vien-${range.from}-${range.to}.csv`;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function mount({ container, signal }) {
  const today = localToday();
  const range = { from: `${today.slice(0, 7)}-01`, to: today };
  const isAdmin = currentUser()?.vai_tro === 'admin';
  const root = document.createElement('section');
  root.className = 'reports-page';
  container.closest('.content')?.classList.add('reports-content');
  container.replaceChildren(root);
  root.innerHTML = `<div class="reports-heading"><div><p class="reports-eyebrow">THEO DÕI HOẠT ĐỘNG</p><h1>Báo cáo thư viện</h1><p>Tổng hợp kho sách, lưu thông, tiền phạt và hoạt động đọc tại một nơi.</p></div><button id="reports-export" class="reports-button reports-outline" type="button" disabled>⇩ Xuất CSV</button></div>
    <form id="reports-range-form" class="reports-range-card"><div class="reports-range-title"><span>◷</span><div><strong>Kỳ báo cáo</strong><small>Chọn khoảng thời gian cần xem</small></div></div><label>Từ ngày<input name="from" type="date" value="${range.from}" required></label><span class="reports-range-dash" aria-hidden="true">—</span><label>Đến ngày<input name="to" type="date" value="${range.to}" required></label><button class="reports-button reports-primary" type="submit">Xem báo cáo</button><p class="reports-range-help">Ngày lọc áp dụng cho yêu cầu, bàn giao, trả sách, tiền phạt và lượt đọc. Kho, độc giả, tài khoản và quá hạn là số liệu hiện tại.</p><p class="reports-form-error" id="reports-range-error" role="alert"></p></form>
    <div class="reports-section-label"><span>CHỈ SỐ NỔI BẬT</span><span id="reports-period"></span></div><section class="reports-stats" id="reports-stats" aria-label="Chỉ số nổi bật"></section>
    <div class="reports-tabs" role="tablist" aria-label="Nhóm báo cáo"><button type="button" role="tab" id="reports-tab-overview" data-tab="overview" aria-controls="reports-panel-overview">Tổng quan</button><button type="button" role="tab" id="reports-tab-circulation" data-tab="circulation" aria-controls="reports-panel-circulation">Lưu thông sách</button><button type="button" role="tab" id="reports-tab-finance" data-tab="finance" aria-controls="reports-panel-finance">Tiền phạt & eBook</button>${isAdmin ? '<button type="button" role="tab" id="reports-tab-policy" data-tab="policy" aria-controls="reports-panel-policy">Chính sách <span class="reports-admin-tag">Admin</span></button>' : ''}</div>
    <section id="reports-panel-overview" role="tabpanel" aria-labelledby="reports-tab-overview"></section><section id="reports-panel-circulation" role="tabpanel" aria-labelledby="reports-tab-circulation" hidden></section><section id="reports-panel-finance" role="tabpanel" aria-labelledby="reports-tab-finance" hidden></section>${isAdmin ? '<section id="reports-panel-policy" role="tabpanel" aria-labelledby="reports-tab-policy" hidden></section>' : ''}`;
  const find = selector => root.querySelector(selector);
  let report = null;
  let applied = { ...range };
  let settings = null;
  let requestId = 0;
  let tab = 'overview';

  function switchTab(next) {
    if (!['overview', 'circulation', 'finance', ...(isAdmin ? ['policy'] : [])].includes(next)) return;
    tab = next;
    root.querySelectorAll('[data-tab]').forEach(button => {
      const selected = button.dataset.tab === tab;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-selected', String(selected));
      find(`#reports-panel-${button.dataset.tab}`).hidden = !selected;
    });
  }
  function render(r, dates) {
    const books = sum(r.books);
    const activeCards = count(r.cards, 'status', 'active');
    find('#reports-period').textContent = period(dates);
    find('#reports-stats').innerHTML = `<div class="reports-stat"><span class="reports-stat-icon reports-green">▤</span><span>Tổng bản sách <em>Hiện tại</em></span><strong>${fmt(books)}</strong><small>${fmt(count(r.books, 'status', 'available'))} bản khả dụng</small></div><div class="reports-stat"><span class="reports-stat-icon reports-blue">♙</span><span>Hồ sơ độc giả <em>Hiện tại</em></span><strong>${fmt(r.readers?.total)}</strong><small>${fmt(activeCards)} thẻ không bị khóa</small></div><div class="reports-stat"><span class="reports-stat-icon reports-violet">↗</span><span>Phiếu bàn giao <em>Trong kỳ</em></span><strong>${fmt(r.handover?.loans)}</strong><small>${fmt(r.handover?.copies)} bản sách đã giao</small></div><div class="reports-stat"><span class="reports-stat-icon reports-amber">₫</span><span>Tiền phạt đã thu <em>Trong kỳ</em></span><strong>${money(r.fines?.collected_total)}</strong><small>${fmt(r.fines?.fine_count)} khoản phạt được ghi nhận</small></div>`;
    find('#reports-panel-overview').innerHTML = overview(r, dates);
    find('#reports-panel-circulation').innerHTML = circulation(r);
    find('#reports-panel-finance').innerHTML = finance(r, dates);
    find('#reports-export').disabled = false;
    switchTab(tab);
  }
  async function loadReport(next) {
    const current = ++requestId;
    const submit = find('#reports-range-form button[type="submit"]');
    const error = find('#reports-range-error');
    submit.disabled = true; error.textContent = '';
    try {
      const response = await request('/reports?' + new URLSearchParams(next), { signal });
      if (signal.aborted || current !== requestId) return;
      report = response.data; applied = { ...next }; render(report, applied);
    } catch (cause) {
      if (!signal.aborted && current === requestId) error.textContent = cause.message;
    } finally {
      if (!signal.aborted && current === requestId) submit.disabled = false;
    }
  }
  function resetPolicy() {
    const form = find('#reports-policy-form');
    for (const [key, value] of Object.entries(settings || {})) {
      if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value;
    }
    find('#reports-policy-error').textContent = '';
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('[data-tab]');
    if (button) switchTab(button.dataset.tab);
    if (event.target.closest('#reports-export') && report) exportCsv(report, applied);
    if (event.target.closest('#reports-policy-reset')) resetPolicy();
  });
  root.addEventListener('submit', async event => {
    if (event.target.id === 'reports-range-form') {
      event.preventDefault();
      const next = Object.fromEntries(new FormData(event.target));
      if (next.from > next.to) { find('#reports-range-error').textContent = 'Ngày bắt đầu phải trước ngày kết thúc.'; return; }
      await loadReport(next);
    }
    if (event.target.id === 'reports-policy-form') {
      event.preventDefault();
      const form = event.target;
      const error = find('#reports-policy-error');
      const save = form.querySelector('[type="submit"]');
      const values = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, Number(value)]));
      if (values.borrow_per_request > values.borrow_total) { error.textContent = 'Hạn mức mỗi yêu cầu không được vượt tổng sách đang mượn.'; return; }
      save.disabled = true; error.textContent = '';
      try {
        await request('/settings', { method: 'PUT', body: values, signal });
        const response = await request('/settings', { signal });
        if (signal.aborted) return;
        settings = response.data; resetPolicy(); toast('Đã lưu chính sách thư viện.');
      } catch (cause) {
        if (!signal.aborted) error.textContent = cause.message;
      } finally {
        if (!signal.aborted) save.disabled = false;
      }
    }
  });
  switchTab('overview');
  const initial = [loadReport(range)];
  if (isAdmin) initial.push(request('/settings', { signal }).then(response => {
    if (signal.aborted) return;
    settings = response.data;
    find('#reports-panel-policy').innerHTML = policyForm(settings);
  }).catch(cause => {
    if (!signal.aborted) find('#reports-panel-policy').innerHTML = `<p class="reports-form-error" role="alert">${esc(cause.message)}</p>`;
  }));
  await Promise.all(initial);
  return () => container.closest('.content')?.classList.remove('reports-content');
}
