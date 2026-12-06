<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit;
$config=require __DIR__.'/../../backend/bootstrap.php';
$db=Database::connection($config['db']);
$db->exec("ALTER TABLE ebook ADD COLUMN IF NOT EXISTS allow_download TINYINT(1) NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS watermark_enabled TINYINT(1) NOT NULL DEFAULT 1");
Input::query($db,'INSERT IGNORE INTO schema_migrations(version) VALUES (?)',['014_ebook_protection']);
