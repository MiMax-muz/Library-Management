<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require __DIR__.'/seed-demo-books.php';
require __DIR__.'/seed-sample-ebooks.php';

$keep = ['DEMO-001'=>'10','DEMO-013'=>'10','DEMO-019'=>'10','UL-MAP'=>'01','UL-NOTE'=>'01','UL-DATA'=>'11'];
try {
    $db->beginTransaction();
    $rows = $db->query('SELECT sach_id,ma_sach FROM sach ORDER BY sach_id FOR UPDATE')->fetchAll();
    foreach ($rows as $book) {
        $code = $book['ma_sach'];
        if (isset($keep[$code])) continue;
        if (!preg_match('/^DEMO-(00[1-9]|01[0-9]|020)$/D', $code)) {
            throw new RuntimeException("Có đầu sách ngoài bộ mẫu: $code. Cần chọn cách xử lý riêng.");
        }
        $id = $book['sach_id'];
        $db->exec('SAVEPOINT trim_book');
        try {
            Input::query($db,'DELETE FROM ban_sach WHERE sach_id=?',[$id]);
            Input::query($db,'DELETE FROM sach_tac_gia WHERE sach_id=?',[$id]);
            Input::query($db,'DELETE FROM sach WHERE sach_id=?',[$id]);
        } catch (PDOException $error) {
            if ((int)($error->errorInfo[1] ?? 0) !== 1451) throw $error;
            $db->exec('ROLLBACK TO SAVEPOINT trim_book');
            Input::query($db,'UPDATE sach SET dang_luu_hanh=0 WHERE sach_id=?',[$id]);
        }
    }
    $remaining = $db->query("SELECT ma_sach,
        CONCAT(EXISTS(SELECT 1 FROM ban_sach b WHERE b.sach_id=s.sach_id),
               EXISTS(SELECT 1 FROM ebook e JOIN ebook_file f USING(ebook_id) WHERE e.sach_id=s.sach_id AND e.active=1 AND s.dang_luu_hanh=1)) format_flags
        FROM sach s WHERE s.dang_luu_hanh=1")->fetchAll(PDO::FETCH_KEY_PAIR);
    ksort($remaining);
    ksort($keep);
    if ($remaining !== $keep) throw new RuntimeException('Danh mục chưa khớp 6 đầu sách và định dạng đã chọn.');
    $db->commit();
    echo "Đã kiểm tra: 3 sách vật lý, 2 eBook, 1 đầu sách có cả hai định dạng.\n";
} catch (Throwable $error) {
    if ($db->inTransaction()) $db->rollBack();
    fwrite(STDERR, "Chưa xóa sách: ".$error->getMessage().PHP_EOL);
    exit(1);
}
