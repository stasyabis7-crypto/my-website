<?php
declare(strict_types=1);

// This directory is denied by .htaccess. Runtime data is also excluded from
// Git and FTP synchronization, so publishing code never replaces the board.
function initial_file_board(array $layout): array {
    $magnets = [];
    foreach ($layout['magnets'] as $index => $item) {
        $magnets[] = ['id' => $item['id'], 'x' => $item['x'], 'y' => $item['y'],
            'rotation' => $item['rotation'], 'z' => $index, 'revision' => 0];
    }
    return ['version' => $layout['version'], 'revision' => 0, 'magnets' => $magnets];
}

function read_file_board(string $file, array $layout): array {
    if (!is_file($file)) return initial_file_board($layout);
    $json = @file_get_contents($file);
    if ($json === false) throw new RuntimeException('Cannot read board');
    $state = json_decode($json, true, 16, JSON_THROW_ON_ERROR);
    if (!is_array($state)) throw new RuntimeException('Invalid board');
    // A replaced physical alphabet starts a fresh arrangement.
    if (($state['version'] ?? null) !== $layout['version']) return initial_file_board($layout);
    $ids = array_column($layout['magnets'], 'id');
    if (!is_int($state['revision'] ?? null) || $state['revision'] < 0 || $state['revision'] > 9007199254740991 ||
        !is_array($state['magnets'] ?? null) || count($state['magnets']) !== count($ids)) {
        throw new RuntimeException('Invalid board');
    }
    foreach ($state['magnets'] as $item) {
        $index = is_array($item) ? array_search($item['id'] ?? null, $ids, true) : false;
        if ($index === false || !is_int($item['revision'] ?? null) || $item['revision'] < 0 || $item['revision'] > $state['revision'] ||
            !is_int($item['z'] ?? null) || $item['z'] < 0 || $item['z'] > 9007199254740991) {
            throw new RuntimeException('Invalid magnet');
        }
        foreach (['x', 'y', 'rotation'] as $key) {
            $value = $item[$key] ?? null;
            if ((!is_int($value) && !is_float($value)) || !is_finite((float)$value) ||
                ($key === 'rotation' ? abs($value) > 18 : $value < 0 || $value > 1)) {
                throw new RuntimeException('Invalid position');
            }
        }
        unset($ids[$index]);
    }
    return $state;
}

function shared_file_board(string $directory, array $layout, ?array $patch): array {
    if (!is_dir($directory) && !@mkdir($directory, 0700, true) && !is_dir($directory)) {
        throw new RuntimeException('Cannot create board directory');
    }
    $lock = @fopen($directory . '/state.lock', 'c');
    if ($lock === false) throw new RuntimeException('Cannot open board lock');
    @chmod($directory . '/state.lock', 0600);
    $temporary = null;
    try {
        // A separate stable lock protects the whole read/update/replace cycle.
        // Locking the JSON inode would be unsafe after an atomic rename.
        if (!flock($lock, LOCK_EX)) throw new RuntimeException('Cannot lock board');
        $file = $directory . '/state.json';
        $state = read_file_board($file, $layout);
        if ($patch === null) return ['status' => 200, 'state' => $state];
        $index = array_search($patch['id'], array_column($state['magnets'], 'id'), true);
        if ($state['magnets'][$index]['revision'] !== $patch['expectedRevision']) {
            return ['status' => 409, 'state' => $state];
        }
        $state['revision']++;
        $state['magnets'][$index] = ['id' => $patch['id'], 'x' => $patch['x'], 'y' => $patch['y'],
            'rotation' => $patch['rotation'], 'z' => $state['revision'] + count($layout['magnets']), 'revision' => $state['revision']];
        $json = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        $temporary = @tempnam($directory, 'state-');
        if ($temporary === false || @file_put_contents($temporary, $json) !== strlen($json) || !@rename($temporary, $file)) {
            throw new RuntimeException('Cannot save board');
        }
        $temporary = null;
        return ['status' => 200, 'state' => $state];
    } finally {
        if (is_string($temporary) && is_file($temporary)) @unlink($temporary);
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}
