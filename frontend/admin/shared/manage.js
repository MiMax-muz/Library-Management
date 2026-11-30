export const money = value => `${(Number(value) || 0).toLocaleString('vi-VN')} đ`;
export const initial = value => String(value || '?').trim().charAt(0).toLocaleUpperCase('vi');
export function localToday() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = type => parts.find(part => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function dateText(value) {
  if (!value) return '—';
  const date = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split('-').reverse().join('/') : String(value);
}
export function manageRoot(container, signal) {
  const root = document.createElement('section');
  root.className = 'manage-page';
  container.closest('.content')?.classList.add('manage-content');
  container.replaceChildren(root);
  signal.addEventListener('abort', () => container.closest('.content')?.classList.remove('manage-content'), { once: true });
  return root;
}
export function dialogOpen(dialog) { dialog.showModal(); dialog.querySelector('[autofocus]')?.focus(); }
export function formValue(form, name) { return form.elements.namedItem(name)?.value ?? ''; }
