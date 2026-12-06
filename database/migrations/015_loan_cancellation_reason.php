<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
$config = require __DIR__.'/../../backend/bootstrap.php';
$db = Database::connection($config['db']);
$db->exec('ALTER TABLE borrow_request ADD COLUMN IF NOT EXISTS cancel_reason VARCHAR(500) NULL');
Input::query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['015_loan_cancellation_reason']);
