<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
$config = require __DIR__.'/../../backend/bootstrap.php';
$db = Database::connection($config['db']);
$db->exec("CREATE TABLE IF NOT EXISTS fine_payment_batch (
 batch_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 doc_gia_id BIGINT UNSIGNED NOT NULL,
 amount BIGINT UNSIGNED NOT NULL,
 method ENUM('cash','transfer') NOT NULL,
 transfer_note VARCHAR(255) NOT NULL,
 received_by BIGINT UNSIGNED NOT NULL,
 received_at DATETIME NOT NULL,
 FOREIGN KEY (doc_gia_id) REFERENCES doc_gia(doc_gia_id),
 FOREIGN KEY (received_by) REFERENCES tai_khoan(tai_khoan_id),
 KEY idx_fine_payment_batch_reader (doc_gia_id,received_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
if (!$db->query("SHOW COLUMNS FROM fine_payment LIKE 'batch_id'")->fetch()) {
 $db->exec('ALTER TABLE fine_payment ADD COLUMN batch_id BIGINT UNSIGNED NULL, ADD CONSTRAINT fk_fine_payment_batch FOREIGN KEY (batch_id) REFERENCES fine_payment_batch(batch_id)');
}
Input::query($db, 'INSERT IGNORE INTO schema_migrations(version) VALUES (?)', ['018_fine_payment_batches']);
