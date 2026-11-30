import {table} from './forms.js';

// Phân trang các danh sách đã tải; mỗi bảng giữ trang và kích thước riêng.
export function pagedTable(host, rows, columns, actions = []) {
  const pager = createPager();
  const holder = document.createElement('div');
  host.append(holder);
  const draw = () => {
    holder.replaceChildren();
    table(holder, pager.slice('table', rows), columns, actions);
    pager.mount(holder.querySelector('.table-wrap'), 'table', rows.length, draw);
  };
  draw();
  return holder;
}

export function createPager(defaultSize = 20) {
  const state = new Map();
  const entry = key => {
    if (!state.has(key)) state.set(key, { page: 1, size: defaultSize });
    return state.get(key);
  };
  const pageCount = (total, size) => Math.max(1, Math.ceil(total / size));
  const clamp = (key, total) => {
    const item = entry(key);
    item.page = Math.min(Math.max(1, item.page), pageCount(total, item.size));
    return item;
  };
  return {
    reset(key) { entry(key).page = 1; },
    slice(key, rows) {
      const { page, size } = clamp(key, rows.length);
      return rows.slice((page - 1) * size, page * size);
    },
    mount(target, key, total, redraw) {
      if (!target) return;
      const item = clamp(key, total), pages = pageCount(total, item.size);
      let nav = target.nextElementSibling;
      if (!nav?.matches(`[data-pager="${key}"]`)) {
        nav = document.createElement('nav');
        nav.className = 'list-pager';
        nav.dataset.pager = key;
        nav.setAttribute('aria-label', 'Phân trang danh sách');
        target.after(nav);
      }
      nav.hidden = total <= item.size;
      const start = total ? (item.page - 1) * item.size + 1 : 0;
      const end = Math.min(item.page * item.size, total);
      const first = Math.max(1, Math.min(item.page - 2, pages - 4));
      const last = Math.min(pages, first + 4);
      const numbers = Array.from({ length: last - first + 1 }, (_, index) => first + index);
      nav.innerHTML = `<span class="list-pager-summary">${start}–${end} / ${total} mục</span><div class="list-pager-controls"><button type="button" data-page="prev" ${item.page === 1 ? 'disabled' : ''} aria-label="Trang trước">‹</button>${first > 1 ? '<button type="button" data-page="1">1</button>' : ''}${first > 2 ? '<span aria-hidden="true">…</span>' : ''}${numbers.map(page => `<button type="button" data-page="${page}" ${page === item.page ? 'aria-current="page"' : ''} aria-label="Trang ${page}">${page}</button>`).join('')}${last < pages - 1 ? '<span aria-hidden="true">…</span>' : ''}${last < pages ? `<button type="button" data-page="${pages}">${pages}</button>` : ''}<button type="button" data-page="next" ${item.page === pages ? 'disabled' : ''} aria-label="Trang sau">›</button></div><label class="list-pager-size">Mỗi trang <select aria-label="Số mục mỗi trang">${[10, 20, 50].map(size => `<option value="${size}" ${size === item.size ? 'selected' : ''}>${size}</option>`).join('')}</select></label>`;
      nav.onclick = event => {
        const button = event.target.closest('button[data-page]');
        if (!button || button.disabled) return;
        const value = button.dataset.page;
        item.page = value === 'prev' ? item.page - 1 : value === 'next' ? item.page + 1 : Number(value);
        clamp(key, total);
        redraw();
      };
      nav.onchange = event => {
        if (!event.target.matches('select')) return;
        item.size = Number(event.target.value);
        item.page = 1;
        redraw();
      };
    }
  };
}
