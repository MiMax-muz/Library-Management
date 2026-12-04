<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
$config=require __DIR__.'/../../backend/bootstrap.php';
$db=Database::connection($config['db']);
if (!$db->query("SHOW COLUMNS FROM fine_record LIKE 'paid_through'")->fetch()) {
    $db->exec("ALTER TABLE fine_record ADD paid_through VARCHAR(10) NOT NULL DEFAULT '',
        ADD UNIQUE KEY uq_item_period (loan_item_id,paid_through), DROP INDEX loan_item_id");
}
Input::query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['012_overdue_receipts']);
