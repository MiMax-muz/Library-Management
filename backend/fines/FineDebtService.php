<?php
declare(strict_types=1);

require_once __DIR__.'/../readers/ReaderService.php';
require_once __DIR__.'/../settings/SettingsService.php';
require_once __DIR__.'/FineService.php';

final class FineDebtService {
 public function __construct(private PDO $db) {}

 private function unpaid(int $readerId,bool $lock=false):array {
  return Input::query($this->db,
   'SELECT f.fine_id,f.total,i.loan_item_id,i.ban_sach_id,i.status FROM fine_record f JOIN loan_item i USING(loan_item_id) JOIN loan l USING(loan_id) JOIN borrow_request r USING(request_id) WHERE r.doc_gia_id=? AND f.total>0 AND NOT EXISTS (SELECT 1 FROM fine_payment p WHERE p.fine_id=f.fine_id) ORDER BY f.fine_id'.($lock?' FOR UPDATE':''),
   [$readerId])->fetchAll();
 }

 public function collectAll(int $readerId,array $cashier,string $method,int $expectedAmount):array {
  if(!in_array($method,['cash','transfer'],true))throw new ApiException(422,'INVALID_METHOD','Hình thức thanh toán không hợp lệ.');
  if($expectedAmount<1)throw new ApiException(422,'INVALID_AMOUNT','Số tiền xác nhận phải lớn hơn 0.');
  return Input::transaction($this->db,function()use($readerId,$cashier,$method,$expectedAmount):array{
   $reader=Input::query($this->db,'SELECT doc_gia_id,tai_khoan_id FROM doc_gia WHERE doc_gia_id=?',[$readerId])->fetch();
   if(!$reader)throw new ApiException(404,'NOT_FOUND','Không tìm thấy độc giả.');
   Input::query($this->db,'SELECT tai_khoan_id FROM tai_khoan WHERE tai_khoan_id=? FOR UPDATE',[$reader['tai_khoan_id']]);
   $rows=$this->unpaid($readerId,true);
   $amount=array_sum(array_map(static fn($row)=>(int)$row['total'],$rows));
   if($amount!==$expectedAmount || !$rows)throw new ApiException(409,'AMOUNT_CHANGED','Tổng nợ đã thay đổi. Vui lòng tải lại trước khi xác nhận đã thu.');
   Input::query($this->db,'INSERT INTO fine_payment_batch(doc_gia_id,amount,method,transfer_note,received_by,received_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP())',[$readerId,$amount,$method,'',$cashier['tai_khoan_id']]);
   $batchId=(int)$this->db->lastInsertId();
   foreach($rows as $fine){
    Input::query($this->db,'INSERT INTO fine_payment(fine_id,amount,received_by,received_at,method,batch_id) VALUES (?,?,?,UTC_TIMESTAMP(),?,?)',[$fine['fine_id'],$fine['total'],$cashier['tai_khoan_id'],$method,$batchId]);
    if($fine['status']==='returned')Input::query($this->db,"UPDATE ban_sach SET tinh_trang='available' WHERE ban_sach_id=? AND tinh_trang='awaiting_payment' AND NOT EXISTS (SELECT 1 FROM loan_item WHERE ban_sach_id=? AND loan_item_id>?)",[$fine['ban_sach_id'],$fine['ban_sach_id'],$fine['loan_item_id']]);
   }
   // A card locked for a stated business reason still requires manual unlocking.
   if(!(new ReaderService($this->db))->unpaidOverdue($readerId))Input::query($this->db,"UPDATE the_doc_gia SET trang_thai='active' WHERE doc_gia_id=? AND trang_thai='locked' AND lock_reason IS NULL",[$readerId]);
   Input::audit($this->db,'fine.payment_batch',(string)$batchId);
   return ['batch_id'=>$batchId,'amount'=>$amount,'fine_count'=>count($rows)];
  });
 }

 public function confirmOverdue(int $loanItemId,array $actor):array {
  return Input::transaction($this->db,function()use($loanItemId,$actor):array{
   $owner=Input::query($this->db,'SELECT d.tai_khoan_id FROM loan_item i JOIN loan l USING(loan_id) JOIN borrow_request r USING(request_id) JOIN doc_gia d USING(doc_gia_id) WHERE i.loan_item_id=?',[$loanItemId])->fetch();
   if(!$owner)throw new ApiException(404,'NOT_FOUND','Không tìm thấy sách đang mượn.');
   Input::query($this->db,'SELECT tai_khoan_id FROM tai_khoan WHERE tai_khoan_id=? FOR UPDATE',[$owner['tai_khoan_id']]);
   $item=Input::query($this->db,'SELECT loan_item_id,status,due_date FROM loan_item WHERE loan_item_id=? FOR UPDATE',[$loanItemId])->fetch();
   if($item['status']!=='borrowed')throw new ApiException(409,'INVALID_STATE','Chỉ xác nhận phí quá hạn của sách đang mượn.');
   $today=(new DateTimeImmutable('now',new DateTimeZone('Asia/Ho_Chi_Minh')))->format('Y-m-d');
   $through=(string)Input::query($this->db,'SELECT MAX(paid_through) FROM fine_record WHERE loan_item_id=? FOR UPDATE',[$loanItemId])->fetchColumn();
   $start=max($item['due_date'],$through);
   $calculation=FineService::calculate(['due_date'=>$start,'return_date'=>$today,'count'=>1,'violation'=>'overdue'],(new SettingsService($this->db))->values());
   if($calculation['total']<1)return ['already_confirmed'=>true,'amount'=>0];
   $calculation['preview_only']=false;
   $calculation['basis']=['due_date'=>$item['due_date'],'period_from'=>$start,'confirmed_date'=>$today];
   Input::query($this->db,'INSERT INTO fine_record(loan_item_id,violation,calculation_json,total,evidence,confirmed_by,created_at,paid_through) VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(),?)',[$loanItemId,'overdue',json_encode($calculation,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),$calculation['total'],null,$actor['tai_khoan_id'],$today]);
   $fineId=(int)$this->db->lastInsertId();
   Input::audit($this->db,'fine.confirm_overdue',(string)$fineId);
   return ['fine_id'=>$fineId,'amount'=>(int)$calculation['total'],'paid_through'=>$today];
  });
 }
}
