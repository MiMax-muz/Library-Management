Set-Location -LiteralPath $PSScriptRoot

$env:DB_HOST='127.0.0.1'
$env:DB_PORT='3306'
$env:DB_NAME='ittv_library'
$env:DB_USER='root'
$env:DB_PASSWORD=''
$env:SESSION_SECURE='0'

& C:/xampp/php/php.exe database/migrations/012_overdue_receipts.php
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& C:/xampp/php/php.exe database/migrations/013_counter_returns.php
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& C:/xampp/php/php.exe database/migrations/014_ebook_protection.php
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

foreach ($migration in @('015_loan_cancellation_reason', '016_card_lock_reason', '017_fine_payment_qr', '018_fine_payment_batches', '019_chat_messages')) {
    & C:/xampp/php/php.exe "database/migrations/$migration.php"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (!$env:POPPLER_BIN -and !(Get-Command pdftoppm -ErrorAction SilentlyContinue)) {
    $runtime = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($runtime) {
        $bin = Join-Path $runtime.InstallLocation 'dependencies/native/poppler/Library/bin'
        if (Test-Path (Join-Path $bin 'pdftoppm.exe')) { $env:POPPLER_BIN = $bin }
    }
}
$phpOptions = @()
if (!(& C:/xampp/php/php.exe -m | Select-String '^gd$')) { $phpOptions += '-d','extension=gd' }
& C:/xampp/php/php.exe @phpOptions -S 127.0.0.1:8080 -t frontend backend/dev-router.php
