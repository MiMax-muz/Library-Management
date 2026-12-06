<?php
declare(strict_types=1);

final class EbookViewer {
    private static function renderCommand(string $tool, array $args): string {
        $dir = getenv('POPPLER_BIN');
        $binary = ($dir ? rtrim($dir, '/\\').DIRECTORY_SEPARATOR : '').$tool.(PHP_OS_FAMILY === 'Windows' ? '.exe' : '');
        $null = PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null';
        $process = @proc_open(array_merge([$binary], $args), [
            0 => ['file', $null, 'r'], 1 => ['pipe', 'wb'], 2 => ['file', $null, 'a']
        ], $pipes, null, null, ['bypass_shell'=>true]);
        if (!is_resource($process)) throw new ApiException(503,'RENDER_UNAVAILABLE','Máy chủ cần Poppler để hiển thị Ebook.');
        $output = stream_get_contents($pipes[1]);
        fclose($pipes[1]);
        if (proc_close($process) !== 0 || !$output) throw new ApiException(503,'RENDER_FAILED','Không thể hiển thị PDF. Kiểm tra tệp và cấu hình Poppler trên máy chủ.');
        return $output;
    }

    public static function serve(array $file, array $user, string $view): void {
        $key = $file['storage_key'];
        $path = __DIR__.'/../storage/ebooks/'.$key;
        header('Cache-Control: private, no-store');
        header('X-Content-Type-Options: nosniff');
        if ($view === 'download' && !(int)$file['allow_download']) throw new ApiException(403,'DOWNLOAD_DISABLED','Thư viện chưa cho phép tải Ebook này.');
        if (!preg_match('/^[a-f0-9]{48}\.pdf$/D',$key) || !is_file($path)) throw new ApiException(404,'PDF_MISSING','Không tìm thấy tệp PDF.');
        if ($view === 'download') {
            header('Content-Type: application/pdf');
            header('Content-Disposition: attachment; filename="ebook-'.(int)$file['ebook_id'].'-v'.(int)$file['file_version'].'.pdf"');
            readfile($path);
            return;
        }
        $page = Input::id($_GET['page'] ?? 1);
        $protected = (bool)$file['watermark_enabled'];
        if ($protected) header('Permissions-Policy: display-capture=()');
        if ($view === 'page') {
            $jpeg = self::renderCommand('pdftoppm',['-f',(string)$page,'-l',(string)$page,'-singlefile','-scale-to','1400','-jpeg',$path]);
            if ($protected) {
                if (!function_exists('imagecreatefromstring')) throw new ApiException(503,'GD_REQUIRED','Máy chủ cần PHP GD để gắn dấu nhận diện.');
                $image = imagecreatefromstring($jpeg);
                if (!$image) throw new ApiException(503,'INVALID_PAGE','Không thể mở trang sách.');
                $ink = imagecolorallocatealpha($image,36,62,56,105);
                for ($y=12,$row=0;$y<imagesy($image);$y+=84,$row++) {
                    $offset = 12 + ($row % 2) * 76;
                    for ($x=$offset;$x<imagesx($image);$x+=152) {
                        imagestring($image,4,$x,$y,'UNILIB',$ink);
                    }
                }
                header('Content-Type: image/jpeg');
                imagejpeg($image,null,88);
            } else {
                header('Content-Type: image/jpeg');
                echo $jpeg;
            }
            return;
        }
        $info = self::renderCommand('pdfinfo',[$path]);
        if (!preg_match('/^Pages:\s+(\d+)/m',$info,$match)) throw new ApiException(422,'INVALID_PDF','Không đọc được số trang của Ebook.');
        $count = (int)$match[1];
        $page = min($page,$count);
        header('Content-Type: text/html; charset=utf-8');
        header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'; form-action 'self'; base-uri 'none'");
        ?>
<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Đọc Ebook</title>
<style>body{margin:0;background:#edf3f0;color:#153d33;font:16px system-ui}nav{display:flex;gap:1em;align-items:center;justify-content:center;flex-wrap:wrap;padding:.7em;background:white}a{color:#15674e}img{display:block;width:100%;max-width:1000px;height:auto;margin:auto}input{width:5em}</style>
<nav aria-label="Điều hướng trang">
<?php if ($page>1): ?><a href="?page=<?= $page-1 ?>">Trang trước</a><?php endif; ?>
<form><label>Trang <input name="page" type="number" min="1" max="<?= $count ?>" value="<?= $page ?>" required></label> / <?= $count ?> <button>Đi tới</button></form>
<?php if ($page<$count): ?><a href="?page=<?= $page+1 ?>">Trang sau</a><?php endif; ?>
<?php if ($file['allow_download']): ?><a href="download">Tải PDF</a><?php endif; ?>
</nav><img src="page?page=<?= $page ?>" alt="Nội dung Ebook, trang <?= $page ?>"></html>
<?php
    }
}
