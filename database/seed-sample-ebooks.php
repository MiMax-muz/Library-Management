<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
$config = require __DIR__.'/../backend/bootstrap.php';
$db = Database::connection($config['db']);
$directory = __DIR__.'/../backend/storage/ebooks';
if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) throw new RuntimeException('Cannot create PDF storage');
$samples = [
    'UL-MAP' => 'Đọc bản đồ trong thành phố',
    'UL-NOTE' => 'Ghi chú để nhớ lâu',
    'UL-DATA' => 'Bước đầu đọc dữ liệu',
];
$createdFiles = [];
try {
    $db->beginTransaction();
    $db->exec("INSERT INTO the_loai(ma_the_loai,ten_the_loai) VALUES ('UL-GUIDES','Cẩm nang thực hành') ON DUPLICATE KEY UPDATE the_loai_id=LAST_INSERT_ID(the_loai_id)");
    $category = (int)$db->lastInsertId();
    foreach ($samples as $code => $title) {
        $record = Input::query($db,'SELECT sach_id,ten_sach,the_loai_id FROM sach WHERE ma_sach=? FOR UPDATE',[$code])->fetch();
        if ($record && ($record['ten_sach'] !== $title || (int)$record['the_loai_id'] !== $category)) throw new RuntimeException("Mã sách đã được dùng: $code");
        if (!$record) Input::query($db,'INSERT INTO sach(ma_sach,ten_sach,the_loai_id) VALUES (?,?,?)',[$code,$title,$category]);
        $book = $record ? $record['sach_id'] : $db->lastInsertId();
        if ($code === 'UL-DATA') {
            $db->prepare("INSERT INTO vi_tri_luu_tru(the_loai_id,ma_vi_tri) VALUES (?,'UL-GUIDES-01') ON DUPLICATE KEY UPDATE vi_tri_id=LAST_INSERT_ID(vi_tri_id)")->execute([$category]);
            $shelf = $db->lastInsertId();
            if (!Input::query($db,'SELECT 1 FROM ban_sach WHERE sach_id=? AND ma_ban_sach=?',[$book,$code.'-01'])->fetchColumn())
                Input::query($db,'INSERT INTO ban_sach(ma_ban_sach,sach_id,the_loai_id,vi_tri_id) VALUES (?,?,?,?)',[$code.'-01',$book,$category,$shelf]);
        }
        $ebook = Input::query($db,'SELECT ebook_id FROM ebook WHERE sach_id=? ORDER BY ebook_id LIMIT 1',[$book])->fetchColumn();
        if (!$ebook) {
            Input::query($db,"INSERT INTO ebook(sach_id,access_mode) VALUES (?,'public')",[$book]);
            $ebook = $db->lastInsertId();
        }
        $source = __DIR__.'/sample-ebooks/'.$code.'.pdf';
        $digest = hash_file('sha256',$source);
        if (Input::query($db,'SELECT 1 FROM ebook_file WHERE ebook_id=? AND sha256=?',[$ebook,$digest])->fetchColumn()) continue;
        $key = bin2hex(random_bytes(24)).'.pdf';
        $target = $directory.'/'.$key;
        $createdFiles[] = $target;
        if (!copy($source,$target)) throw new RuntimeException("Cannot copy $source");
        $version = 1 + (int)Input::query($db,'SELECT MAX(file_version) FROM ebook_file WHERE ebook_id=?',[$ebook])->fetchColumn();
        Input::query($db,'INSERT INTO ebook_file(ebook_id,file_version,storage_key,size_bytes,sha256) VALUES (?,?,?,?,?)',[$ebook,$version,$key,filesize($target),$digest]);
    }
    $db->commit();
    echo "Đã có đủ 3 eBook mẫu.\n";
} catch (Throwable $error) {
    if ($db->inTransaction()) $db->rollBack();
    foreach ($createdFiles as $path) if (is_file($path)) unlink($path);
    throw $error;
}
