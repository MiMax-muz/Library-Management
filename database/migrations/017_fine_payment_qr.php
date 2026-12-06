<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
$config = require __DIR__.'/../../backend/bootstrap.php';
$db = Database::connection($config['db']);
$db->exec('CREATE TABLE IF NOT EXISTS fine_payment_qr (
 id TINYINT UNSIGNED PRIMARY KEY,
 storage_key VARCHAR(100) NULL,
 mime_type VARCHAR(30) NULL,
 updated_by BIGINT UNSIGNED NULL,
 updated_at TIMESTAMP NULL,
 FOREIGN KEY (updated_by) REFERENCES tai_khoan(tai_khoan_id)
) ENGINE=InnoDB');
Input::query($db, 'INSERT IGNORE INTO fine_payment_qr(id) VALUES (1)');
Input::query($db, 'INSERT IGNORE INTO schema_migrations(version) VALUES (?)', ['017_fine_payment_qr']);
