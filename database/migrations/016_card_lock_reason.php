<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
$config = require __DIR__.'/../../backend/bootstrap.php';
$db = Database::connection($config['db']);
$db->exec('ALTER TABLE the_doc_gia ADD COLUMN IF NOT EXISTS lock_reason VARCHAR(500) NULL');
Input::query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['016_card_lock_reason']);
