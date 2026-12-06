<?php
declare(strict_types=1);

return static function (Router $router, array $config): void {
    $db = static fn() => Database::connection($config['db']);
    $readerFor = static function (PDO $pdo, array $user, string $key): int {
        if ($user['vai_tro'] === 'user') {
            if ($key !== 'me') throw new ApiException(403, 'FORBIDDEN', 'Bạn chỉ có thể xem cuộc trò chuyện của mình.');
            return (int)$user['tai_khoan_id'];
        }
        $id = Input::id($key);
        if (!Input::query($pdo, 'SELECT 1 FROM chat_message WHERE reader_id=? LIMIT 1', [$id])->fetchColumn()) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy cuộc trò chuyện.');
        }
        return $id;
    };
    $router->add('GET', '/api/chat/threads', static function () use ($db): void {
        $pdo = $db();
        Auth::requireRoles($pdo, ['librarian']);
        Response::json($pdo->query("SELECT t.reader_id, t.last_incoming, COALESCE(NULLIF(a.ho_ten,''),a.email) AS name
            FROM (SELECT reader_id, MAX(id) AS latest, MAX(CASE WHEN sender_id=reader_id THEN id ELSE NULL END) AS last_incoming FROM chat_message GROUP BY reader_id) t
            JOIN tai_khoan a ON a.tai_khoan_id=t.reader_id ORDER BY t.latest DESC")->fetchAll());
    });
    $router->add('GET', '/api/chat/threads/:reader/messages', static function ($params) use ($db, $readerFor): void {
        $pdo = $db();
        $user = Auth::requireRoles($pdo, ['user','librarian']);
        $reader = $readerFor($pdo, $user, $params['reader']);
        $messages = Input::query($pdo, "SELECT m.id, m.body, m.sender_id, m.created_at, a.ho_ten AS sender_name
            FROM chat_message m JOIN tai_khoan a ON a.tai_khoan_id=m.sender_id
            WHERE m.reader_id=? ORDER BY m.id DESC LIMIT 80", [$reader])->fetchAll();
        Response::json(array_reverse($messages));
    });
    $router->add('POST', '/api/chat/threads/:reader/messages', static function ($params) use ($db, $readerFor): void {
        $pdo = $db();
        $user = Auth::requireRoles($pdo, ['user','librarian']);
        $reader = $readerFor($pdo, $user, $params['reader']);
        $body = Input::text(Input::body(), 'body', 2000);
        Input::query($pdo, 'INSERT INTO chat_message(reader_id,sender_id,body) VALUES (?,?,?)', [$reader,$user['tai_khoan_id'],$body]);
        Response::json(['id'=>$pdo->lastInsertId()], 201);
    });
};
