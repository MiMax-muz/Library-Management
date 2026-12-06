import { request } from '../shared/api.js';

export function mountNoticePreview(root, signal) {
  const bell = root.querySelector('#notification-bell');
  const panel = document.createElement('section');
  panel.id = 'notice-preview';
  panel.popover = 'auto';
  panel.setAttribute('aria-label', 'Thông báo gần đây');
  panel.innerHTML = '<strong>Thông báo</strong><div class="notice-preview-list" aria-live="polite"></div><a href="#/notifications">Xem tất cả thông báo</a>';
  bell.after(panel);
  const list = panel.querySelector('.notice-preview-list');
  let pending, markingRead;
  function position() {
    const rect = bell.getBoundingClientRect();
    const left = Math.min(Math.max(8, rect.right - panel.offsetWidth), window.innerWidth - panel.offsetWidth - 8);
    panel.style.left = left + 'px';
    panel.style.top = Math.max(8, rect.bottom + 8) + 'px';
  }
  async function load() {
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    list.textContent = 'Đang tải thông báo…';
    try {
      const { data } = await request('/notifications', { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!data.length) { list.textContent = 'Bạn chưa có thông báo.'; return; }
      list.replaceChildren(...data.slice(0,5).map(item => {
        const row = document.createElement('article');
        const title = document.createElement('strong'), body = document.createElement('p');
        title.textContent = item.title;
        body.textContent = item.message;
        row.append(title, body);
        if (!item.readAt) {
          const badge = document.createElement('small');
          badge.textContent = 'Chưa đọc';
          row.prepend(badge);
        }
        return row;
      }));
    } catch (error) {
      if (!controller.signal.aborted) list.textContent = error.message;
    }
  }
  async function openPreview() {
    position();
    const badge = bell.querySelector('#notification-count');
    if (badge) badge.hidden = true;
    if (!markingRead) {
      markingRead = request('/notifications/read-all', { method: 'PATCH', signal })
        .finally(() => { markingRead = null; });
    }
    try {
      await markingRead;
      if (signal.aborted) return;
      window.dispatchEvent(new Event('notification-bell-read'));
    } catch (error) {
      if (signal.aborted) return;
      list.textContent = error.message;
    }
    window.dispatchEvent(new Event('notifications-updated'));
  }
  panel.addEventListener('toggle', () => {
    if (panel.matches(':popover-open')) openPreview();
    else pending?.abort();
  }, { signal });
  panel.querySelector('a').onclick = () => panel.hidePopover();
  const align = () => { if (panel.matches(':popover-open')) position(); };
  window.addEventListener('resize', align, { signal });
  window.addEventListener('scroll', align, { capture:true, signal });
  window.addEventListener('notifications-updated', () => { if (panel.matches(':popover-open')) load(); }, { signal });
  signal.addEventListener('abort', () => { pending?.abort(); panel.remove(); }, { once:true });
}
