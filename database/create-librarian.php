<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
$config = require __DIR__ . '/../backend/bootstrap.php';
require_once __DIR__ . '/../backend/accounts/AccountService.php';

$db = Database::connection($config['db']);
$email = 'thuthu@example.test';
if (Input::query($db, 'SELECT tai_khoan_id FROM tai_khoan WHERE email=?', [$email])->fetch()) {
    exit("Email da ton tai. Khong ghi de tai khoan.\n");
}
$password = bin2hex(random_bytes(9));
(new AccountService($db))->create([
    'email' => $email,
    'password' => $password,
    'ho_ten' => 'Thủ thư',
    'vai_tro' => 'librarian',
], true);
echo "Email: $email\nMat khau: $password\n";
