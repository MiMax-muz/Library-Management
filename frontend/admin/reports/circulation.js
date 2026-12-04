import {loanStatus, receivedDate} from '../../loans/status.js';
import {request} from '../../shared/api.js';
import {table} from '../shared/forms.js';
import {localToday, dateText} from '../shared/manage.js';

export async function mount({container, signal}) {
  const content = container.closest('.content');
  content?.classList.add('circulation-content');
  signal.addEventListener('abort', () => content?.classList.remove('circulation-content'), {once:true});
  const today = localToday();
  const panel = document.createElement('section');
  panel.className = 'circulation-report';
  panel.innerHTML = `<form class="reports-range-card">
    <label>Từ ngày<input type="date" name="from" required></label>
    <label>Đến ngày<input type="date" name="to" required></label>
    <button class="btn">Xem báo cáo</button></form>
    <section class="panel"><p role="status"></p><div class="report-results"></div></section>`;
  container.replaceChildren(panel);
  const form = panel.querySelector('form');
  const status = panel.querySelector('[role=status]');
  const results = panel.querySelector('.report-results');
  form.elements.from.value = today.slice(0, 8) + '01';
  form.elements.to.value = today;
  let revision = 0;
  async function load() {
    const current = ++revision;
    const {from, to} = Object.fromEntries(new FormData(form));
    results.replaceChildren();
    if (from > to) { status.textContent = 'Từ ngày phải trước hoặc bằng đến ngày.'; return; }
    status.textContent = 'Đang tải báo cáo…';
    try {
      const [report, active] = await Promise.all([
        request('/reports?' + new URLSearchParams({from,to,detail:'circulation'}), {signal}),
        request('/loans/items?status=borrowed', {signal})
      ]);
      if (signal.aborted || revision !== current) return;
      const returned = report.data.returns.reduce((total, row) => total + Number(['returned','damaged'].includes(row.status) ? row.total : 0), 0);
      status.textContent = `Trong kỳ: ${report.data.handover.loans} phiếu mượn · ${report.data.handover.copies} bản đã giao · ${returned} bản đã trả. Hiện đang mượn: ${active.data.length} bản.`;
      const detailTitle = document.createElement('h2');
      detailTitle.textContent = 'Chi tiết mượn – trả trong kỳ';
      results.append(detailTitle);
      table(results, report.data.circulation.map(row => ({
        ...row, borrowed:dateText(row.borrowed_on), due:dateText(row.due_date),
        state:row.status === 'returned' ? 'Đã nhận lại sách' : loanStatus(row),
        received:receivedDate(row.status,row.returned_at)
      })), [
        ['ho_ten','Người đọc'], ['ten_sach','Sách'], ['ma_ban_sach','Mã bản sách'],
        ['borrowed','Ngày mượn'], ['due','Hạn trả'], ['state','Trạng thái sách mượn'], ['received','Ngày nhận trả sách']
      ]);
      const overdue = active.data.filter(row => row.due_date < today && row.due_date >= from && row.due_date <= to);
      const title = document.createElement('h2');
      title.textContent = 'Sách còn quá hạn có hạn trả trong kỳ';
      results.append(title);
      table(results, overdue.map(row => ({...row, due:dateText(row.due_date)})), [
        ['ho_ten','Người đọc'], ['ten_sach','Sách'], ['ma_ban_sach','Mã bản sách'], ['due','Hạn trả']
      ]);
    } catch (error) {
      if (!signal.aborted && current === revision) status.textContent = error.message;
    }
  }
  form.onsubmit = event => { event.preventDefault(); load(); };
  await load();
}
