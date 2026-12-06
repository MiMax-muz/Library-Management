<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
$config=require __DIR__.'/../../backend/bootstrap.php';
$db=Database::connection($config['db']);
$version='013_counter_returns';
if (!Input::query($db,'SELECT version FROM schema_migrations WHERE version=?',[$version])->fetchColumn()) {
    $db->exec("ALTER TABLE ban_sach MODIFY tinh_trang ENUM('available','borrowed','damaged','lost','awaiting_payment') NOT NULL DEFAULT 'available'");
    Input::query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',[$version]);
}
