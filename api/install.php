<?php
// =====================================================
// Eenmalig: maakt de tabellen aan in MySQL.
// Open in je browser:  .../loek-it-up/api/install.php?key=<admin_key uit config.php>
// Veilig om vaker uit te voeren (CREATE TABLE IF NOT EXISTS).
// =====================================================

define('LOEK_API', true);
require __DIR__ . '/lib.php';

$cfg = config();
$key = isset($_GET['key']) ? (string)$_GET['key'] : '';
if (empty($cfg['admin_key']) || !hash_equals($cfg['admin_key'], $key)) {
    fail('Geen toegang. Zet admin_key in config.php en geef ?key=... mee.', 403);
}

$sql = file_get_contents(__DIR__ . '/schema.sql');
$sql = preg_replace('/^--.*$/m', '', $sql);
$done = [];
foreach (array_filter(array_map('trim', explode(';', $sql))) as $stmt) {
    db()->exec($stmt);
    if (preg_match('/CREATE TABLE IF NOT EXISTS (\w+)/', $stmt, $m)) $done[] = $m[1];
}
json_out(['ok' => true, 'tables' => $done, 'php' => PHP_VERSION]);
