import {states} from '../shared/actions.js';

const localDate = new Intl.DateTimeFormat('en-CA', {
 timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
});

export function loanStatus(item, now = new Date()) {
 if (item.status === 'borrowed' && item.due_date) {
  const parts = Object.fromEntries(localDate.formatToParts(now).map(part => [part.type, part.value]));
  const today = Date.UTC(parts.year, Number(parts.month)-1, parts.day);
  const days = (today - Date.parse(item.due_date+'T00:00:00Z')) / 86400000;
  return days > 0 ? 'Quá hạn '+days+' ngày' : 'Còn hạn';
 }
 return states[item.status] || item.status || '—';
}

const returnDateFormat = new Intl.DateTimeFormat('vi-VN', {
 timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric'
});

export function receivedDate(status, returnedAt) {
 if (!returnedAt || !['returned', 'damaged'].includes(status)) return '—';
 const date = new Date(returnedAt.replace(' ', 'T')+'Z');
 return Number.isNaN(date.getTime()) ? '—' : returnDateFormat.format(date);
}
