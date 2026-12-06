<?php
declare(strict_types=1);

require_once __DIR__.'/../readers/ReaderService.php';
final class FinePaymentService {
    public function __construct(private PDO $pdo) {}

    public function collect(int $fineId, array $cashier, string $method="cash"): array {
        return Input::transaction($this->pdo, fn()=>$this->recordPayment($fineId,$cashier,$method));
    }

    private function recordPayment(int $fineId,array $cashier,string $method):array {
            if (!in_array($method, ["cash","transfer"], true)) throw new ApiException(422,"INVALID_METHOD","Hình thức thanh toán không hợp lệ.");
            $fine = Input::query($this->pdo,
                'SELECT f.fine_id,f.total,i.status,i.returned_at,i.loan_item_id,i.ban_sach_id FROM fine_record f JOIN loan_item i USING(loan_item_id) WHERE f.fine_id=? FOR UPDATE', [$fineId]
            )->fetch();
            if (!$fine) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy khoản phạt.');

            $payment = Input::query($this->pdo,
                'SELECT payment_id,fine_id,amount,received_by,received_at FROM fine_payment WHERE fine_id=?', [$fineId]
            )->fetch();
            if ($payment) return ['payment' => $payment, 'already_paid' => true];
            if (!$fine['returned_at'] || $fine['status']==='borrowed') {
                throw new ApiException(409,'RETURN_REQUIRED','Cần xác nhận trả sách tại quầy trước khi thu tiền.');
            }
            $amount = (int)$fine['total'];
            if ($amount < 1) throw new ApiException(422, 'NO_AMOUNT_DUE', 'Khoản phạt này không có số tiền cần thu.');

            Input::query($this->pdo,
                'INSERT INTO fine_payment(fine_id,amount,received_by,received_at,method) VALUES (?,?,?,UTC_TIMESTAMP(),?)',
                [$fineId, $amount, (int)$cashier['tai_khoan_id'], $method]
            );
            $payment = Input::query($this->pdo,
                'SELECT payment_id,fine_id,amount,received_by,received_at FROM fine_payment WHERE fine_id=?', [$fineId]
            )->fetch();
            if ($fine['status']==='returned') {
                Input::query($this->pdo,"UPDATE ban_sach SET tinh_trang='available'
                    WHERE ban_sach_id=? AND tinh_trang='awaiting_payment'
                    AND NOT EXISTS (SELECT 1 FROM loan_item WHERE ban_sach_id=? AND loan_item_id>?)",
                    [$fine['ban_sach_id'],$fine['ban_sach_id'],$fine['loan_item_id']]);
            }
            $reader=Input::query($this->pdo,'SELECT r.doc_gia_id FROM fine_record f JOIN loan_item i USING(loan_item_id) JOIN loan l USING(loan_id) JOIN borrow_request r USING(request_id) WHERE f.fine_id=?',[$fineId])->fetchColumn();
            if ($reader && !(new ReaderService($this->pdo))->unpaidOverdue((int)$reader)) {
                Input::query($this->pdo,"UPDATE the_doc_gia SET trang_thai='active' WHERE doc_gia_id=? AND trang_thai='locked' AND lock_reason IS NULL",[$reader]);
            }            Input::audit($this->pdo, 'fine.payment', (string)$fineId);
            return ['payment' => $payment, 'already_paid' => false];

    }
}
