import { request } from './api.js';

export function mountStaffInbox({ widget, launch, user, signal, openThread, closeThread }) {
  const tray = document.createElement('div');
  tray.className = 'chat-bubbles';
  tray.id = 'chat-senders';
  tray.setAttribute('aria-label', 'Độc giả đã nhắn tin');
  tray.setAttribute('role', 'group');
  tray.inert = true;
  launch.before(tray);
  launch.setAttribute('aria-controls', 'chat-senders library-chat-panel');
  const storageKey = 'unilib.chat.read.' + user.tai_khoan_id;
  let seen = {}, rows = [], state = 'closed', timer, error = '', loaded = false;
  function saved() {
    try { return JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { return {}; }
  }
  seen = saved();
  const unread = row => Number(row.last_incoming) > Number(seen[row.reader_id] || 0);
  function render() {
    const any = rows.some(unread);
    launch.classList.toggle('chat-unread', any);
    launch.setAttribute('aria-label', any ? 'Tin nhắn độc giả, có tin chưa đọc' : 'Tin nhắn độc giả');
    launch.setAttribute('aria-expanded', String(state !== 'closed'));
    tray.classList.toggle('chat-expanded', state === 'tray');
    tray.inert = state !== 'tray';
    const focused = document.activeElement?.dataset.reader;
    const signature = JSON.stringify([rows.map(row => [row.reader_id,row.name,unread(row)]),error,loaded]);
    if (signature === tray.dataset.signature) return;
    tray.dataset.signature = signature;
    const buttons = rows.map(row => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chat-avatar';
      button.classList.toggle('chat-unread', unread(row));
      button.dataset.reader = String(row.reader_id);
      button.textContent = row.name.trim().slice(0,1).toLocaleUpperCase('vi');
      button.style.setProperty('--avatar-hue', String(Number(row.reader_id)*47 % 360));
      button.title = row.name + (unread(row) ? ' · Chưa đọc' : '');
      button.setAttribute('aria-label', button.title);
      button.onclick = () => {
        if (openThread(String(row.reader_id), row.name)) { state = 'thread'; render(); }
      };
      return button;
    });
    if (!buttons.length) {
      const empty = document.createElement('small');
      empty.textContent = error || (loaded ? 'Chưa có tin nhắn từ độc giả.' : 'Đang tải tin nhắn…');
      buttons.push(empty);
    }
    tray.replaceChildren(...buttons);
    if (focused && state === 'tray') buttons.find(button => button.dataset.reader === focused)?.focus();
  }
  function show(next) {
    if (state === 'thread') closeThread();
    state = next;
    render();
    if (state === 'tray') tray.querySelector('button')?.focus();
    else launch.focus();
  }
  launch.onclick = () => show(state === 'closed' ? 'tray' : 'closed');
  async function poll() {
    try {
      const result = await request('/chat/threads', { signal });
      if (signal.aborted) return;
      rows = result.data;
      loaded = true;
      error = '';
    } catch (e) { if (signal.aborted) return; error = e.message; }
    render();
    timer = setTimeout(poll, 4000);
  }
  window.addEventListener('storage', event => {
    if (event.key === storageKey) { seen = saved(); render(); }
  }, { signal });
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  render();
  poll();
  return {
    back() { show(state === 'thread' ? 'tray' : 'closed'); },
    markRead(reader, id) {
      if (Number(seen[reader] || 0) >= Number(id)) return;
      seen = { ...seen, ...saved(), [reader]: Number(id) };
      try { localStorage.setItem(storageKey, JSON.stringify(seen)); } catch { /* Keep session state. */ }
      render();
    }
  };
}
