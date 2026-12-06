<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
$config = require __DIR__.'/../../backend/bootstrap.php';
$db = Database::connection($config['db']);
$db->exec("CREATE TABLE IF NOT EXISTS chat_message (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    reader_id BIGINT UNSIGNED NOT NULL,
    sender_id BIGINT UNSIGNED NOT NULL,
    body VARCHAR(2000) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_chat_reader (reader_id,id),
    FOREIGN KEY (reader_id) REFERENCES tai_khoan(tai_khoan_id) ON DELETE CASCADE,
    FOREIGN KEY (sender_id) REFERENCES tai_khoan(tai_khoan_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
Input::query($db, 'INSERT IGNORE INTO schema_migrations(version) VALUES (?)', ['019_chat_messages']);
