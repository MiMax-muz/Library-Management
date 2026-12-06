import {changePassword} from '../../profile/live.js';
import {mount as books} from '../books/live.js?v=author-picker-1';
import {mount as readers} from '../readers/live.js?v=card-lock-dialog-1';
import {mount as fines} from '../fines/preview.js?v=fine-details-1';
import {mount as accounts} from '../accounts/live.js';
import {mount as profile} from '../profile/live.js';
import {mountEbookLoans} from '../loans/ebooks.js';
import {mount as loans} from '../loans/live.js';
import {mount as ebooks} from '../ebooks/live.js';
import {mount as bookshelf} from '../bookshelf/live.js';
import {mount as inventory} from '../inventory/live.js';
import {mount as circulationReport} from '../reports/circulation.js';
import {mount as reports} from '../reports/live.js';
import {mount as notifications} from '../../notifications/live.js';
import {mount as ebookReader} from '../../ebooks/reader.js';
const accountTabs = [['/accounts','Tài khoản / nhân viên'], ['/readers','Độc giả / thẻ']];
const loanTabs = [['/loans','Sách'], ['/loans/ebooks','Ebook']];

function managementSection(mount, selectedPath, label, tabs) {
 return options => {
  const nav = document.createElement('nav');
  nav.className = 'account-sections';
  if (tabs === loanTabs) nav.classList.add('loan-sections');
  nav.setAttribute('aria-label', label);
  for (const [path, title] of tabs) {
   const link = document.createElement('a');
   link.href = '#' + path;
   link.textContent = title;
   link.className = path === selectedPath ? 'btn' : 'btn outline';
   if (path === selectedPath) link.setAttribute('aria-current','page');
   nav.append(link);
  }
  const section = document.createElement('section');
  options.container.replaceChildren(nav, section);
  return mount({...options, container: section});
 };
}
export function routesFor(role){
 const operator=['librarian','admin'];
 const librarian = role === 'librarian';
 return [
 {path:'/change-password',title:'Đổi mật khẩu',hiddenNavigation:true,mount:changePassword},
 {path:'/favorites',title:'Tủ sách yêu thích',hiddenNavigation:true,mount:options=>bookshelf({...options,favoritesOnly:true})},
 ...(librarian ? [{path:'/loans',title:'Quản lý sách mượn',mount:managementSection(loans,'/loans','Quản lý sách mượn',loanTabs)}] : []),
 {path:'/books',title:'Quản lý sách',mount:books},
 {path:'/books/new',title:'Thêm sách',roles:operator,hiddenNavigation:true,mount:options=>books({...options,view:'new'})},
 {path:'/books/:id/edit',title:'Sửa sách',roles:operator,hiddenNavigation:true,mount:options=>books({...options,view:'edit'})},
 {path:'/books/:id',title:'Chi tiết sách',hiddenNavigation:true,mount:options=>books({...options,view:'detail'})},
 {path:'/profile',title:'Hồ sơ của tôi',hiddenNavigation:true,mount:profile},

 ...(!librarian ? [{path:'/loans',title:'Quản lý sách mượn',mount:managementSection(loans,'/loans','Quản lý sách mượn',loanTabs)}] : []),
 ...['/loans/ebooks','/loans/ebook-requests','/loans/ebook-grants'].map(path => ({
   path,title:'Quản lý sách mượn',roles:operator,hiddenNavigation:true,
   mount:managementSection(mountEbookLoans,'/loans/ebooks','Quản lý sách mượn',loanTabs)
 })),
 {path:'/ebooks',title:'Quản lý sách',hiddenNavigation:true,mount:ebooks},
 {path:'/reader/:id',title:'Trình đọc eBook',hiddenNavigation:true,mount:ebookReader},
 {path:'/bookshelf',title:'Tủ sách / tiến độ',hiddenNavigation:true,mount:bookshelf},
 {path:'/notifications',title:'Thông báo',hiddenNavigation:true,mount:notifications},
 {path:'/inventory',title:'Kiểm kê',hiddenNavigation:true,roles:operator,mount:inventory},
 ...(librarian ? [{path:'/readers',title:'Quản lý người đọc',roles:operator,mount:readers}] : [
 {path:'/readers',title:'Quản lý tài khoản',roles:['admin'],hiddenNavigation:true,mount:managementSection(readers,'/readers','Quản lý tài khoản',accountTabs)}]),
 {path:'/fines',title:role==='user'?'Vi phạm của tôi':'Quản lý vi phạm',mount:fines},
 {path:'/accounts',title:'Quản lý tài khoản',roles:['admin'],mount:managementSection(accounts,'/accounts','Quản lý tài khoản',accountTabs)},
 {path:'/reports',title:role==='admin'?'Báo cáo / chính sách':'Báo cáo mượn – trả',roles:operator,mount:librarian ? circulationReport : reports}
 ];
}
