<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function reply(int $status, array $body): void {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

function board(PDO $db): array {
    $revision = $db->query('SELECT revision FROM fridge_board WHERE id = 1')->fetchColumn();
    if ($revision === false) throw new RuntimeException('Board not initialized');
    $rows = $db->query('SELECT id, x, y, rotation, z, revision FROM fridge_magnets ORDER BY z')->fetchAll(PDO::FETCH_ASSOC);
    if (count($rows) !== 10) throw new RuntimeException('Magnets not initialized');
    return ['version' => 2, 'revision' => (int)$revision, 'magnets' => array_map(static function (array $row): array {
        return ['id' => $row['id'], 'x' => (float)$row['x'], 'y' => (float)$row['y'],
            'rotation' => (float)$row['rotation'], 'z' => (int)$row['z'], 'revision' => (int)$row['revision']];
    }, $rows)];
}

$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    reply(405, ['error' => 'method']);
}

$patch = null;
$layout = json_decode(file_get_contents(__DIR__ . '/../components/fridge-magnets/fridge-layout.json'), true, 16, JSON_THROW_ON_ERROR);
if ($method === 'POST') {
    if (!preg_match('/^application\/json(?:;|$)/i', $_SERVER['CONTENT_TYPE'] ?? '')) reply(415, ['error' => 'content-type']);
    if (isset($_SERVER['HTTP_ORIGIN'])) {
        $origin = parse_url($_SERVER['HTTP_ORIGIN']);
        $host = strtolower(($origin['host'] ?? '') . (isset($origin['port']) ? ':' . $origin['port'] : ''));
        if ($host !== strtolower($_SERVER['HTTP_HOST'] ?? '')) reply(403, ['error' => 'origin']);
    }
    $body = file_get_contents('php://input', false, null, 0, 1025);
    if (strlen($body) > 1024) reply(413, ['error' => 'size']);
    try { $patch = json_decode($body, true, 16, JSON_THROW_ON_ERROR); }
    catch (JsonException $error) { reply(400, ['error' => 'json']); }
    $ids = array_column($layout['magnets'], 'id');
    $numeric = static fn($value): bool => (is_int($value) || is_float($value)) && is_finite((float)$value);
    if (!is_array($patch) || !in_array($patch['id'] ?? null, $ids, true) ||
        !$numeric($patch['x'] ?? null) || $patch['x'] < 0 || $patch['x'] > 1 ||
        !$numeric($patch['y'] ?? null) || $patch['y'] < 0 || $patch['y'] > 1 ||
        !$numeric($patch['rotation'] ?? null) || abs($patch['rotation']) > 18 ||
        !is_int($patch['expectedRevision'] ?? null) || $patch['expectedRevision'] < 0 || $patch['expectedRevision'] > 9007199254740991) {
        reply(422, ['error' => 'patch']);
    }
}

try {
    $configFile = __DIR__ . '/fridge/config.php';
    if (!is_file($configFile)) {
        require __DIR__ . '/fridge/file-store.php';
        $result = shared_file_board(__DIR__ . '/fridge/storage', $layout, $patch);
        reply($result['status'], $result['state']);
    }
    $config = require $configFile;
    $db = new PDO($config['dsn'], $config['user'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_STRINGIFY_FETCHES => false,
    ]);
    $db->beginTransaction();
    if ($method === 'POST') {
        // Lock the board before reading any state. Different magnets merge;
        // two edits based on the same revision of one magnet return 409.
        $db->query('SELECT revision FROM fridge_board WHERE id = 1 FOR UPDATE')->fetchColumn();
        $state = board($db);
        $current = array_values(array_filter($state['magnets'], static fn(array $item): bool => $item['id'] === $patch['id']))[0];
        if ($current['revision'] !== $patch['expectedRevision']) {
            $db->rollBack();
            reply(409, $state);
        }
        $revision = $state['revision'] + 1;
        $update = $db->prepare('UPDATE fridge_magnets SET x = ?, y = ?, rotation = ?, z = ?, revision = ? WHERE id = ?');
        $update->execute([$patch['x'], $patch['y'], $patch['rotation'], $revision + 10, $revision, $patch['id']]);
        $db->prepare('UPDATE fridge_board SET revision = ? WHERE id = 1')->execute([$revision]);
    }
    $state = board($db);
    $db->commit();
    reply(200, $state);
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    error_log('Fridge API: ' . $error->getMessage());
    reply(503, ['error' => 'unavailable']);
}
