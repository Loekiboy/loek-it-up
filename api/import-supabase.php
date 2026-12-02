<?php
// =====================================================
// Eenmalig: importeert de export uit Supabase (accounts mét wachtwoorden,
// woordenlijsten, deellinks en feedback).
//
// 1. Draai tools/supabase-export.sql in de Supabase SQL Editor.
// 2. Sla de JSON-uitkomst op als api/supabase-export.json en upload die.
// 3. Open: .../loek-it-up/api/import-supabase.php?key=<admin_key>
// 4. Verwijder daarna supabase-export.json van de server (het deploy-script doet dat niet automatisch).
//
// Bestaande rijen (zelfde id) worden overgeslagen, dus opnieuw draaien kan geen kwaad.
// =====================================================

define('LOEK_API', true);
require __DIR__ . '/lib.php';

$cfg = config();
$key = isset($_GET['key']) ? (string)$_GET['key'] : '';
if (empty($cfg['admin_key']) || !hash_equals($cfg['admin_key'], $key)) {
    fail('Geen toegang.', 403);
}

$file = __DIR__ . '/supabase-export.json';
if (!is_file($file)) fail('api/supabase-export.json niet gevonden.', 404);
$data = json_decode(file_get_contents($file), true);
// De SQL Editor geeft soms [{ "export": {...} }] terug
if (isset($data[0]['export'])) $data = $data[0]['export'];
if (isset($data['export'])) $data = $data['export'];
if (!is_array($data)) fail('Ongeldige JSON in supabase-export.json.');

$pdo = db();
$counts = ['users' => 0, 'word_lists' => 0, 'shares' => 0, 'feedback' => 0];
$pdo->beginTransaction();
try {
    $st = $pdo->prepare('INSERT IGNORE INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)');
    foreach ((array)($data['users'] ?? []) as $u) {
        if (empty($u['email']) || empty($u['encrypted_password'])) continue;
        $st->execute([$u['id'], strtolower($u['email']), $u['encrypted_password'], to_db_time($u['created_at']) ?: now_utc()]);
        $counts['users'] += $st->rowCount();
    }

    $st = $pdo->prepare('INSERT IGNORE INTO word_lists
        (id, user_id, title, lang_from, lang_to, subject, icon, words, is_public, search_text,
         status, progress_pct, total_correct, total_wrong, last_studied, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $userExists = $pdo->prepare('SELECT 1 FROM users WHERE id = ?');
    foreach ((array)($data['word_lists'] ?? []) as $l) {
        $userExists->execute([$l['user_id']]);
        if (!$userExists->fetch()) continue;
        $created = to_db_time($l['created_at'] ?? null) ?: now_utc();
        $st->execute([
            $l['id'], $l['user_id'], (string)($l['title'] ?? ''), $l['lang_from'] ?? null, $l['lang_to'] ?? null,
            $l['subject'] ?? null, $l['icon'] ?? null, json_encode($l['words'] ?? [], JSON_UNESCAPED_UNICODE),
            !empty($l['is_public']) ? 1 : 0, $l['search_text'] ?? null, $l['status'] ?? 'not_started',
            (int)($l['progress_pct'] ?? 0), (int)($l['total_correct'] ?? 0), (int)($l['total_wrong'] ?? 0),
            to_db_time($l['last_studied'] ?? null), $created, to_db_time($l['updated_at'] ?? null) ?: $created,
        ]);
        $counts['word_lists'] += $st->rowCount();
    }

    $st = $pdo->prepare('INSERT IGNORE INTO shares (id, data, created_at, expires_at) VALUES (?, ?, ?, ?)');
    foreach ((array)($data['shares'] ?? []) as $s) {
        $st->execute([
            $s['id'], json_encode($s['data'], JSON_UNESCAPED_UNICODE),
            to_db_time($s['created_at'] ?? null) ?: now_utc(),
            to_db_time($s['expires_at'] ?? null) ?: gmdate('Y-m-d H:i:s', time() + 90 * 86400),
        ]);
        $counts['shares'] += $st->rowCount();
    }

    $st = $pdo->prepare('INSERT IGNORE INTO feedback (id, type, subject, description, email, user_id, user_agent, created_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    foreach ((array)($data['feedback'] ?? []) as $f) {
        $st->execute([
            $f['id'], $f['type'], mb_substr((string)$f['subject'], 0, 150), (string)$f['description'],
            $f['email'] ?? null, $f['user_id'] ?? null, mb_substr((string)($f['user_agent'] ?? ''), 0, 500),
            to_db_time($f['created_at'] ?? null) ?: now_utc(),
        ]);
        $counts['feedback'] += $st->rowCount();
    }
    $pdo->commit();
} catch (Exception $e) {
    $pdo->rollBack();
    error_log('Loek import failed: ' . $e->getMessage());
    fail('Import mislukt: ' . $e->getMessage(), 500);
}

json_out(['ok' => true, 'imported' => $counts, 'reminder' => 'Verwijder api/supabase-export.json nu van de server.']);
