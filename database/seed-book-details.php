<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
$config = require __DIR__.'/../backend/bootstrap.php';
$db = Database::connection($config['db']);
$samplesOnly = in_array('--samples', $argv, true);
$count = Input::transaction($db, function () use ($db,$samplesOnly) {
    $samples = [
        'UL-NOTE'=>['Kỹ năng học tập','Tự nhớ trước khi xem lại','Bài thực hành','Tự kiểm tra trí nhớ bằng ba ý chính, đối chiếu với bài đọc và ôn lại bằng câu hỏi.'],
        'UL-MAP'=>['Đọc bản đồ','Tỉ lệ và khoảng cách','Bài thực hành','Quy đổi khoảng cách theo tỉ lệ bản đồ và so sánh chiều dài tuyến đường với khoảng cách đường thẳng.'],
        'UL-DATA'=>['Phân tích dữ liệu','Từ bảng số liệu đến câu hỏi','Bài thực hành','Dùng số lượt mượn sách để tính tổng, trung bình và so sánh với trung vị.'],
    ];
    $codes = [...array_keys($samples),'DEMO-001','DEMO-013','DEMO-019'];
    $where = $samplesOnly ? ' WHERE s.ma_sach IN (?,?,?,?,?,?)' : '';
    $books = Input::query($db,'SELECT s.*,t.ten_the_loai FROM sach s JOIN the_loai t USING(the_loai_id)'.$where.' FOR UPDATE',$samplesOnly ? $codes : [])->fetchAll();
    $count = 0;
    foreach ($books as $book) {
        $title = $book['ten_sach'];
        $topic = explode(' —', $book['ten_the_loai'])[0];
        $chapters = match ($topic) {
            'Văn học' => ['Cuộc gặp đầu tiên','Những lá thư còn lại','Trở về'],
            'Kinh tế' => ['Bài toán nguồn lực','So sánh các phương án','Đọc kết quả từ một tình huống'],
            'Công nghệ thông tin' => ['Mô hình và thuật ngữ','Xây dựng ví dụ đầu tiên','Kiểm tra và cải tiến'],
            'Khoa học' => ['Quan sát và đặt câu hỏi','Thiết kế thí nghiệm','Giải thích kết quả'],
            default => ['Nhận diện vấn đề','Thử nghiệm một phương pháp','Tự đánh giá và điều chỉnh']
        };
        $base = '978'.str_pad((string)$book['sach_id'],9,'0',STR_PAD_LEFT);
        $sum = 0;
        foreach (str_split($base) as $i=>$digit) $sum += (int)$digit * ($i%2 ? 3 : 1);
        $values = [
            'subtitle'=>"Tủ sách $topic · Ấn bản minh họa", 'edition'=>'Ấn bản thứ nhất',
            'languages'=>'Tiếng Việt', 'publish_place'=>'Hà Nội', 'nam_xuat_ban'=>2024,
            'subjects'=>$topic, 'tags'=>"$title, $topic", 'isbn'=>$base.((10-$sum%10)%10),
            'table_of_contents'=>"1. {$chapters[0]}\n2. {$chapters[1]}\n3. {$chapters[2]}",
            'mo_ta'=>"Trong “{$title}”, người đọc lần lượt khám phá ba phần: ".implode(', ', $chapters).'. Nội dung minh họa của UniLib.'
        ];
        $code = $book['ma_sach'];
        if (isset($samples[$code])) {
            [$subject,$first,$second,$summary] = $samples[$code];
            $values = array_merge($values, [
                'subtitle'=>'Cẩm nang thực hành UniLib', 'subjects'=>$subject,
                'tags'=>"$subject, thực hành", 'mo_ta'=>$summary,
                'table_of_contents'=>"1. $first\n2. $second", 'nam_xuat_ban'=>2026,
                'cover_path'=>'/assets/covers/'.strtolower($code).'.svg',
            ]);
        }
        if (in_array($code,$codes,true)) {
            Input::query($db,'INSERT IGNORE INTO nha_xuat_ban(ten_nha_xuat_ban) VALUES (?)',['UniLib - nhà xuất bản mẫu']);
            $values['nha_xuat_ban_id']=Input::query($db,'SELECT nha_xuat_ban_id FROM nha_xuat_ban WHERE ten_nha_xuat_ban=?',['UniLib - nhà xuất bản mẫu'])->fetchColumn();
            $values['cover_path'] ??= '/assets/covers/'.strtolower($code).'.svg';
            if (!Input::query($db,'SELECT 1 FROM sach_tac_gia WHERE sach_id=?',[$book['sach_id']])->fetchColumn()) {
                $name='Nhóm biên soạn UniLib (dữ liệu mẫu)';
                $author=Input::query($db,'SELECT tac_gia_id FROM tac_gia WHERE ho_ten=? LIMIT 1',[$name])->fetchColumn();
                if (!$author) {
                    Input::query($db,'INSERT INTO tac_gia(ho_ten) VALUES (?)',[$name]);
                    $author=$db->lastInsertId();
                }
                Input::query($db,'INSERT INTO sach_tac_gia(sach_id,tac_gia_id) VALUES (?,?)',[$book['sach_id'],$author]);
            }
        }
        $changes = [];
        foreach ($values as $key=>$value) {
            if (($key==="mo_ta" && str_starts_with((string)$book[$key],"Trong ".chr(226).chr(128).chr(156).", người đọc")) || trim((string)$book[$key]) === '' || ($key==='mo_ta' && str_starts_with((string)$book[$key],'Sách và bìa minh họa do UniLib tạo để kiểm thử.'))) $changes[$key]=$value;
        }
        if (!$changes) continue;
        $fields = implode(',',array_map(fn($key)=>"$key=?",array_keys($changes)));
        Input::query($db,"UPDATE sach SET $fields WHERE sach_id=?",[...array_values($changes),$book['sach_id']]);
        ++$count;
    }
    return $count;
});
echo "Updated: $count\n";
