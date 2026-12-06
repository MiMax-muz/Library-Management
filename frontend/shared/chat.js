import { mountStaffInbox } from './staff-inbox.js';
import { request } from './api.js';

export function mountChat(root, user) {
  const staff = user.vai_tro === 'librarian';
  if (!staff && user.vai_tro !== 'user') return;
  const title = staff ? 'Tin nhắn độc giả' : 'Trò chuyện với thủ thư';
  const widget = document.createElement('aside');
  widget.className = 'library-chat';
  widget.innerHTML = `<section id="library-chat-panel" aria-labelledby="library-chat-title" hidden>
    <header><strong id="library-chat-title"></strong><button type="button" data-close aria-label="Đóng trò chuyện">×</button></header>
    <div class="chat-history" role="log" aria-label="Lịch sử trò chuyện"></div>
    <small role="status"></small>
    <form><input aria-label="Nội dung tin nhắn" placeholder="Nhập tin nhắn…" maxlength="2000" required autocomplete="off"><button>Gửi</button></form>
  </section>
  <button class="chat-launch" type="button" aria-controls="library-chat-panel" aria-expanded="false">
    <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-8 8H7l-4 2 1.2-5A8 8 0 1 1 20 11.5Z"/><path d="M7.5 10h9M7.5 14h6"/></svg>
  </button>`;
  root.append(widget);
  const panel = widget.querySelector('section'), launch = widget.querySelector('.chat-launch');
  const history = widget.querySelector('.chat-history');
  const form = widget.querySelector('form'), input = form.querySelector('input'), send = form.querySelector('button');
  const status = widget.querySelector('[role=status]');
  widget.querySelector('strong').textContent = title;
  launch.title = title;
  launch.setAttribute('aria-label', title);
  const life = new AbortController();
  let thread = staff ? '' : 'me', timer, generation = 0, sending = false, lastMessage = null;
  const endpoint = () => '/chat/threads/' + encodeURIComponent(thread) + '/messages';

  function changeThread(id) {
    thread = id;
    input.value = '';
    history.replaceChildren();
    lastMessage = null;
  }
  async function refresh() {
    const version = ++generation;
    clearTimeout(timer);
    const active = () => version === generation && !life.signal.aborted && !panel.hidden;
    try {

      form.hidden = !thread;
      if (!thread) { status.textContent = 'Chưa có tin nhắn từ độc giả.'; return; }
      const { data } = await request(endpoint(), { signal: life.signal });
      if (!active()) return;
      const latest = data.at(-1)?.id;
      if (staff && !document.hidden) {
        const incoming = data.filter(message => String(message.sender_id) === thread).at(-1);
        if (incoming) inbox.markRead(thread, incoming.id);
      }
      if (latest !== lastMessage) {
        const atBottom = lastMessage == null || history.scrollHeight - history.clientHeight - history.scrollTop < 24;
        lastMessage = latest;
        history.replaceChildren(...data.map(message => {
          const item = document.createElement('p'), name = document.createElement('small');
          const mine = String(message.sender_id) === String(user.tai_khoan_id);
          item.className = mine ? 'chat-mine' : 'chat-other';
          name.textContent = mine ? 'Bạn' : staff ? message.sender_name : 'Thủ thư · ' + message.sender_name;
          item.append(name, document.createTextNode(message.body));
          return item;
        }));
        if (atBottom) history.scrollTop = history.scrollHeight;
      }
      if (!status.dataset.sendError) status.textContent = data.length ? '' : 'Gửi tin nhắn đầu tiên cho thủ thư.';
    } catch (error) {
      if (active()) status.textContent = error.message;
    } finally {
      if (active()) timer = setTimeout(refresh, 4000);
    }
  }
  function toggle(open) {
    clearTimeout(timer);
    generation++;
    panel.hidden = !open;
    if (!staff) launch.setAttribute('aria-expanded', String(open));
    if (open) {
      form.hidden = !thread;
      (staff ? widget.querySelector('[data-close]') : input).focus();
      refresh();
    } else launch.focus();
  }
  const inbox = staff ? mountStaffInbox({
    widget, launch, user, signal: life.signal,
    openThread(id, name) {
      if (sending) return false;
      changeThread(id);
      delete status.dataset.sendError;
      status.textContent = '';
      widget.querySelector('strong').textContent = name;
      toggle(true);
      return true;
    },
    closeThread() { toggle(false); }
  }) : null;
  if (!staff) launch.onclick = () => toggle(panel.hidden);
  const close = () => staff ? inbox.back() : toggle(false);
  widget.querySelector('[data-close]').onclick = close;
  widget.onkeydown = event => { if (event.key === 'Escape') close(); };
  form.onsubmit = async event => {
    event.preventDefault();
    const body = input.value.trim();
    if (!thread || !body || sending) return;
    sending = input.disabled = send.disabled = true;
    delete status.dataset.sendError;
    try {
      await request(endpoint(), { method: 'POST', body: { body }, signal: life.signal });
      input.value = '';
      if (!panel.hidden && !life.signal.aborted) await refresh();
    } catch (error) {
      if (!life.signal.aborted) { status.dataset.sendError = '1'; status.textContent = error.message; }
    } finally {
      sending = input.disabled = send.disabled = false;
      if (!panel.hidden && !life.signal.aborted) input.focus();
    }
  };
  return () => { clearTimeout(timer); life.abort(); widget.remove(); };
}
