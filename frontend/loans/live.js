import {loanStatus} from '../loans/status.js';
import {renderCart} from './catalog.js';
import {request} from '../shared/api.js';
import {currentUser} from '../shared/session.js';
import {data,form,field,select,heading,table} from '../shared/forms.js';
import {action,paragraph,states} from '../shared/actions.js';
const requestStates={...states,approved:'Đã duyệt · Chờ bàn giao'};
const awaitingHandover=row=>row.status==='pending'||row.status==='approved';
const copyTitles=copies=>copies.map(copy=>copy.ten_sach+' ('+copy.ma_ban_sach+')').join(', ');
function historyByLoan(requests,items){
 const groups=new Map();
 for(const item of items){
  const key=String(item.loan_id);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(item);
 }
 const history=[...groups.values()].map(copies=>{
  const states=new Map();
  for(const copy of copies){
   const status=loanStatus(copy);
   states.set(status,(states.get(status)||0)+1);
  }
  return {
   request_id:copies[0].request_id,
   ho_ten:copies[0].ho_ten,
   titles:copyTitles(copies),
   due:[...new Set(copies.map(copy=>copy.due_date))].sort().map(date=>date.split('-').reverse().join('/')).join(', '),
   progress:copies.filter(copy=>copy.status!=='borrowed').length+'/'+copies.length,
   state:[...states].map(([label,count])=>states.size===1?label:count+' '+label.toLocaleLowerCase('vi')).join(', ')
  };
 });
 const recorded=new Set(history.map(row=>String(row.request_id)));
 for(const row of requests){
  if(awaitingHandover(row)||recorded.has(String(row.request_id)))continue;
  history.push({request_id:row.request_id,ho_ten:row.ho_ten,titles:copyTitles(row.copies),
   due:'—',progress:'—',state:requestStates[row.status]||row.status});
 }
 return history.sort((a,b)=>Number(b.request_id)-Number(a.request_id));
}
export async function mount({container,signal,params={}}){
 const staff=currentUser().vai_tro!=='user';const [requests,items]=await Promise.all([data('/loans/requests',signal),data('/loans/items',signal)]);if(signal.aborted)return;
 container.replaceChildren();const refresh=()=>mount({container,signal,params});const send=async(path,body={})=>{await request(path,{method:'POST',body,signal});await refresh();};
 if(params.id){
  const r=requests.find(row=>String(row.request_id)===params.id);
  if(!r){paragraph(container,'Không tìm thấy phiếu mượn.');return;}
  const detail=container;
  const localTime=value=>new Date(value.replace(' ','T')+'Z').toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
  heading(detail,'Thông tin phiếu mượn');
  paragraph(detail,'Mã phiếu: '+r.request_id+' · '+r.ho_ten+' · '+requestStates[r.status]);
  paragraph(detail,'Ngày giờ gửi phiếu: '+localTime(r.requested_at));
  if(r.status==='cancelled' && r.cancel_reason)paragraph(detail,'Lý do hủy: '+r.cancel_reason);
  if(!staff && r.status==='approved')paragraph(detail,'Bạn đến quầy thư viện nhận sách. Ngày mượn và hạn trả sẽ hiển thị sau khi thủ thư xác nhận bàn giao.');
  const borrowed=new Map(items.filter(i=>String(i.request_id)===params.id).map(i=>[String(i.ban_sach_id),i]));
  const rows=r.copies.map(copy=>{
   const item=borrowed.get(String(copy.ban_sach_id));
   return {...copy,state:item?loanStatus(item):requestStates[r.status],borrowed:item?localTime(item.handed_over_at):'Chưa bàn giao',due:item?item.due_date.split('-').reverse().join('/'):'Chưa có hạn trả'};
  });
  const columns=[['ten_sach','Tên sách'],['ma_ban_sach','Mã bản'],['borrowed','Ngày giờ mượn'],['due','Hạn trả'],['state','Trạng thái bản sách',row=>row.state.startsWith('Quá hạn')?'loan-overdue':'']];
  if(!staff && borrowed.size){
   const controls=document.createElement('div');
   controls.className='renewal-selection';
   controls.innerHTML='<label><input type="checkbox"> Chọn tất cả sách đủ điều kiện</label> <button type="button" class="btn outline" disabled>Yêu cầu gia hạn (0 cuốn)</button> <span role="status"></span>';
   detail.append(controls);
   const all=controls.querySelector('input'), submit=controls.querySelector('button'), message=controls.querySelector('[role=status]');
   const eligible=new Map();
   let busy=false;
   function update(){
    const entries=[...eligible.values()];
    const count=entries.filter(e=>e.box.checked).length;
    all.checked=entries.length>0 && entries.length===count;
    all.indeterminate=count>0 && count<entries.length;
    all.disabled=busy||!entries.length;
    submit.textContent='Yêu cầu gia hạn ('+count+' cuốn)';
    submit.disabled=busy||!count;
    for(const entry of entries)entry.box.disabled=entry.button.disabled=busy;
   }
   async function submitCopies(entries){
    if(busy||!entries.length)return;
    busy=true;update();message.textContent='Đang gửi…';
    try{
     await request('/loans/receipts/'+r.request_id+'/renew',{method:'POST',body:{items:entries.map(e=>({item_id:e.id}))},signal});
     for(const entry of entries){
      eligible.delete(entry.id);entry.box.checked=false;entry.box.disabled=true;
      entry.button.disabled=true;entry.button.textContent='Đang chờ duyệt';
     }
     message.textContent='Đã gửi yêu cầu cho '+entries.length+' cuốn.';
    }catch(error){if(!signal.aborted)message.textContent=error.message;}
    finally{busy=false;update();}
   }
   all.onchange=()=>{for(const e of eligible.values())e.box.checked=all.checked;update();};
   submit.onclick=()=>submitCopies([...eligible.values()].filter(e=>e.box.checked));
   columns.unshift(['choice','Chọn',null,row=>{
    const item=borrowed.get(String(row.ban_sach_id));
    if(item?.status!=='borrowed'||item.pending_renewal||item.renewal_reason)return '—';
    const box=document.createElement('input');box.type='checkbox';box.onchange=update;
    box.setAttribute('aria-label','Chọn '+row.ten_sach+' '+row.ma_ban_sach);
    const button=document.createElement('button');button.type='button';button.className='btn outline';
    button.textContent='Yêu cầu gia hạn';
    const entry={id:item.loan_item_id,box,button};eligible.set(entry.id,entry);
    button.onclick=()=>submitCopies([entry]);return box;
   }]);
   columns.push(['renewal','Gia hạn',null,row=>{
    const item=borrowed.get(String(row.ban_sach_id));
    return eligible.get(item?.loan_item_id)?.button || (item?.status==='borrowed'?(item.pending_renewal?'Đang chờ duyệt':item.renewal_reason):row.state);
   }]);
   queueMicrotask(update);
  }
  const booksPanel=document.createElement('div');
  booksPanel.className='loan-requests-panel loan-detail-books';
  detail.append(booksPanel);
  table(booksPanel,rows,columns);
  if(staff&&r.status==='pending'){action(detail,'Duyệt yêu cầu',()=>send('/loans/requests/'+r.request_id+'/approve'));action(detail,'Từ chối yêu cầu',()=>send('/loans/requests/'+r.request_id+'/reject'));}if(currentUser().vai_tro==='librarian' && r.status==='approved'){
   form(detail,[
    field('borrowed_at','Ngày giờ mượn (giờ Việt Nam)','datetime-local'),
    field('due_date','Hạn trả cho các sách trong phiếu','date')
   ],{},d=>send('/loans/requests/'+r.request_id+'/handover',d),'Xác nhận bàn giao');
  }if(['pending','approved'].includes(r.status)){
   const path='/loans/requests/'+r.request_id+'/cancel';
   if(staff){
    const trigger=action(detail,'Hủy yêu cầu',()=>{
     trigger.hidden=true;
     const cancelForm=form(detail,[field('reason','Lý do hủy yêu cầu','textarea')],{},d=>send(path,d),'Xác nhận hủy');
     const reason=cancelForm.querySelector('textarea');reason.required=true;reason.maxLength=500;reason.focus();
     const back=document.createElement('button');back.type='button';back.className='btn outline';back.textContent='Quay lại';
     back.onclick=()=>{cancelForm.remove();trigger.hidden=false;trigger.focus();};cancelForm.append(back);
    });
   }else action(detail,'Hủy yêu cầu',()=>send(path));
  }
  return;
 }
 if(!staff){const policy=await data('/loans/policy',signal);if(signal.aborted)return;renderCart(container,Number(policy.borrow_per_request),signal,refresh,requests);}
 const requestsPanel=document.createElement('section');requestsPanel.className='loan-requests-panel';container.append(requestsPanel);heading(requestsPanel,'Yêu cầu mượn');
 const visibleRequests=staff?requests:requests.filter(awaitingHandover);
 table(requestsPanel,visibleRequests.map(r=>({...r,state:requestStates[r.status],titles:copyTitles(r.copies)})),[['request_id','Mã phiếu'],['ho_ten','Độc giả'],['titles','Sách'],['state','Trạng thái']],[['Xử lý / chi tiết',r=>window.open('#/loans/requests/'+r.request_id,'_blank','noopener')]]);
 if(!staff){
  const historyPanel=document.createElement('section');
  historyPanel.className='loan-requests-panel';
  container.append(historyPanel);
  heading(historyPanel,'Lịch sử mượn');
  table(historyPanel,historyByLoan(requests,items),[
   ['request_id','Mã phiếu'],['ho_ten','Độc giả'],['titles','Sách'],
   ['due','Hạn trả'],['progress','Đã xử lý trả'],['state','Trạng thái']
  ],[['Chi tiết phiếu',row=>{location.hash='#/loans/requests/'+row.request_id;}]]);
  return;
 }
 heading(container,'Phiếu mượn / trả / gia hạn');const results=document.createElement('section'),editor=document.createElement('section');
 const draw=rows=>{results.replaceChildren();table(results,rows.map(i=>({...i,state:loanStatus(i)})),[['loan_item_id','Mã lượt'],['ho_ten','Độc giả'],['ten_sach','Sách'],['ma_ban_sach','Bản'],['due_date','Hạn trả'],['renewal_count','Lần gia hạn'],['state','Trạng thái'],['fine_total','Phạt đã ghi']],[['Chi tiết / thao tác',i=>{editor.replaceChildren();heading(editor,i.ten_sach+' · '+i.ma_ban_sach);paragraph(editor,'Hạn trả: '+i.due_date);if(i.status!=='borrowed'){paragraph(editor,'Lượt mượn đã kết thúc.');return;}
 if(i.pending_renewal){paragraph(editor,'Có yêu cầu gia hạn đang chờ duyệt.');if(staff){action(editor,'Duyệt gia hạn',()=>send('/loans/renewals/'+i.pending_renewal,{approve:true}));action(editor,'Từ chối gia hạn',()=>send('/loans/renewals/'+i.pending_renewal,{approve:false}));}}else action(editor,'Yêu cầu gia hạn',()=>send('/loans/items/'+i.loan_item_id+'/renew'));
 if(staff){paragraph(editor,'Nhận sách tại quầy để chốt phí. Bản sách nguyên vẹn có thể mượn lại ngay khi đã thu đủ phí hoặc khi phí bằng 0.');form(editor,[select('violation','Tình trạng trả',[['overdue','Bình thường (tính quá hạn nếu có)'],['lost','Mất'],['damaged','Hỏng không phục hồi'],['repair','Hỏng có thể sửa']]),field('repair_cost','Chi phí sửa','number',false),field('repair_evidence','Căn cứ sửa chữa','text',false)],{},async d=>{if(confirm('Xác nhận trả và ghi nhận phạt cho bản sách này?'))await send('/loans/items/'+i.loan_item_id+'/return',d);},'Xác nhận trả / phạt');}
 }]]);};
 if(staff) form(container,[select('status','Trạng thái',[['all','Tất cả'],['borrowed','Đang mượn'],['overdue','Quá hạn'],['returned','Đã trả'],['lost','Mất'],['damaged','Hỏng']]),field('from','Ngày bàn giao từ','date',false),field('to','Đến ngày','date',false)],{},async d=>draw(await data('/loans/items?'+new URLSearchParams(d),signal)),'Lọc phiếu');container.append(results,editor);draw(items);
}
