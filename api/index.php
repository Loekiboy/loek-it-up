<?php
// =====================================================
// Loek it Up — API (vervangt Supabase)
// Aanroep: POST api/?action=<naam> met JSON-body
// =====================================================

define('LOEK_API', true);
require __DIR__ . '/lib.php';

header('X-Content-Type-Options: nosniff');

$action = isset($_GET['action']) ? $_GET['action'] : '';

// Apps zonder cookies (Pebble) sturen hun token in de X-Loek-Token-header. Die verzoeken
// zijn niet CSRF-gevoelig (een andere site kent het token niet), dus CORS mag open.
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-Loek-Token');
    header('Access-Control-Max-Age: 86400');
    http_response_code(204);
    exit;
}
$usesHeaderToken = header_token() !== '';
if ($usesHeaderToken) header('Access-Control-Allow-Origin: *');

// Alleen same-origin: weiger cookie-POST's vanaf andere sites (CSRF-bescherming)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && !$usesHeaderToken) {
    $origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
    if ($origin !== '') {
        $host = parse_url($origin, PHP_URL_HOST);
        if ($host !== $_SERVER['HTTP_HOST'] && $host !== preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'])) {
            fail('Verboden herkomst.', 403);
        }
    }
}

function require_post()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Gebruik POST.', 405);
}

switch ($action) {

    // ---------- Status ----------
    case 'health':
        db()->query('SELECT 1');
        json_out(['ok' => true, 'php' => PHP_VERSION]);

    // ---------- Auth ----------
    case 'session':
        $u = current_user();
        json_out(['user' => $u ? ['id' => $u['id'], 'email' => $u['email']] : null]);

    case 'signup':
        require_post();
        rate_limit('signup', 5, 3600);
        $b = body();
        $email = strtolower(trim(isset($b['email']) ? $b['email'] : ''));
        $password = isset($b['password']) ? (string)$b['password'] : '';
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 255) fail('Ongeldig e-mailadres.');
        if (strlen($password) < 6) fail('Wachtwoord moet minimaal 6 tekens zijn.');
        if (strlen($password) > 72) fail('Wachtwoord is te lang (max 72 tekens).');
        $st = db()->prepare('SELECT id FROM users WHERE email = ?');
        $st->execute([$email]);
        if ($st->fetch()) fail('Er bestaat al een account met dit e-mailadres.', 409);
        $id = uuid4();
        db()->prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
            ->execute([$id, $email, password_hash($password, PASSWORD_BCRYPT), now_utc()]);
        $tok = create_session($id, !empty($b['token']));
        json_out(['user' => ['id' => $id, 'email' => $email]] + ($tok ? ['token' => $tok] : []));

    case 'login':
        require_post();
        rate_limit('login', 10, 600);
        $b = body();
        $email = strtolower(trim(isset($b['email']) ? $b['email'] : ''));
        $password = isset($b['password']) ? (string)$b['password'] : '';
        $st = db()->prepare('SELECT id, email, password_hash FROM users WHERE email = ?');
        $st->execute([$email]);
        $u = $st->fetch();
        // Werkt ook met bcrypt-hashes die uit Supabase zijn geïmporteerd ($2a$)
        if (!$u || !password_verify($password, $u['password_hash'])) {
            fail('Onjuist e-mailadres of wachtwoord.', 401);
        }
        if (password_needs_rehash($u['password_hash'], PASSWORD_BCRYPT)) {
            db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
                ->execute([password_hash($password, PASSWORD_BCRYPT), $u['id']]);
        }
        db()->exec('DELETE FROM auth_tokens WHERE expires_at < UTC_TIMESTAMP()');
        $tok = create_session($u['id'], !empty($b['token']));
        json_out(['user' => ['id' => $u['id'], 'email' => $u['email']]] + ($tok ? ['token' => $tok] : []));

    case 'logout':
        require_post();
        destroy_session();
        json_out(['ok' => true]);

    // ---------- Eigen woordenlijsten ----------
    case 'lists':
        $u = require_user();
        $st = db()->prepare('SELECT * FROM word_lists WHERE user_id = ? ORDER BY created_at DESC');
        $st->execute([$u['id']]);
        json_out(['lists' => array_map('list_row_out', $st->fetchAll())]);

    case 'list_save':
        require_post();
        $u = require_user();
        $b = body();
        $words = isset($b['words']) && is_array($b['words']) ? $b['words'] : [];
        $wordsJson = json_encode($words, JSON_UNESCAPED_UNICODE);
        $status = isset($b['status']) && in_array($b['status'], ['not_started', 'in_progress', 'completed'], true)
            ? $b['status'] : 'not_started';
        $id = isset($b['id']) && is_uuid($b['id']) ? strtolower($b['id']) : null;

        $pdo = db();
        if ($id) {
            $st = $pdo->prepare('SELECT user_id FROM word_lists WHERE id = ?');
            $st->execute([$id]);
            $existing = $st->fetch();
            if ($existing && $existing['user_id'] !== $u['id']) {
                $id = null; // id van iemand anders: maak een nieuwe kopie
                $existing = false;
            }
        } else {
            $existing = false;
        }
        if (!$id) $id = uuid4();

        $vals = [
            'title' => str_field($b, 'title', 255, ''),
            'lang_from' => str_field($b, 'lang_from', 64),
            'lang_to' => str_field($b, 'lang_to', 64),
            'subject' => str_field($b, 'subject', 64),
            'icon' => str_field($b, 'icon', 64),
            'words' => $wordsJson,
            'is_public' => !empty($b['is_public']) ? 1 : 0,
            'search_text' => str_field($b, 'search_text', 2000),
            'status' => $status,
            'progress_pct' => max(0, min(100, (int)(isset($b['progress_pct']) ? $b['progress_pct'] : 0))),
            'total_correct' => max(0, (int)(isset($b['total_correct']) ? $b['total_correct'] : 0)),
            'total_wrong' => max(0, (int)(isset($b['total_wrong']) ? $b['total_wrong'] : 0)),
            'last_studied' => to_db_time(isset($b['last_studied']) ? $b['last_studied'] : null),
            'updated_at' => now_utc(),
        ];

        if ($existing) {
            $sets = implode(', ', array_map(function ($k) { return "$k = :$k"; }, array_keys($vals)));
            $vals['id'] = $id;
            $pdo->prepare("UPDATE word_lists SET $sets WHERE id = :id")->execute($vals);
        } else {
            $vals['id'] = $id;
            $vals['user_id'] = $u['id'];
            $vals['created_at'] = now_utc();
            $cols = implode(', ', array_keys($vals));
            $ph = implode(', ', array_map(function ($k) { return ":$k"; }, array_keys($vals)));
            $pdo->prepare("INSERT INTO word_lists ($cols) VALUES ($ph)")->execute($vals);
        }
        $st = $pdo->prepare('SELECT * FROM word_lists WHERE id = ?');
        $st->execute([$id]);
        json_out(['list' => list_row_out($st->fetch())]);

    case 'list_delete':
        require_post();
        $u = require_user();
        $b = body();
        $id = isset($b['id']) ? (string)$b['id'] : '';
        db()->prepare('DELETE FROM word_lists WHERE id = ? AND user_id = ?')->execute([$id, $u['id']]);
        json_out(['ok' => true]);

    // ---------- Openbare lijsten ----------
    case 'public_search':
        rate_limit('search', 120, 60);
        $q = trim(isset($_GET['q']) ? (string)$_GET['q'] : '');
        if ($q === '') json_out(['lists' => []]);
        $like = '%' . addcslashes(mb_substr($q, 0, 100), '%_\\') . '%';
        $st = db()->prepare(
            'SELECT id, user_id, title, lang_from, lang_to, subject, icon, words, is_public, updated_at
             FROM word_lists WHERE is_public = 1 AND (title LIKE ? OR search_text LIKE ?)
             ORDER BY updated_at DESC LIMIT 20'
        );
        $st->execute([$like, $like]);
        json_out(['lists' => array_map('list_row_out', $st->fetchAll())]);

    case 'public_list':
        $id = isset($_GET['id']) ? (string)$_GET['id'] : '';
        $st = db()->prepare('SELECT * FROM word_lists WHERE id = ? AND is_public = 1');
        $st->execute([$id]);
        $row = $st->fetch();
        if (!$row) fail('Lijst niet gevonden.', 404);
        json_out(['list' => list_row_out($row)]);

    // ---------- Deellinks ----------
    case 'share_create':
        require_post();
        rate_limit('share', 30, 3600);
        $b = body();
        $data = isset($b['data']) && is_array($b['data']) ? $b['data'] : null;
        if (!$data) fail('Geen data.');
        $json = json_encode($data, JSON_UNESCAPED_UNICODE);
        if (strlen($json) > 1024 * 1024) fail('Lijst te groot om te delen.', 413);
        $id = uuid4();
        db()->prepare('INSERT INTO shares (id, data, created_at, expires_at) VALUES (?, ?, ?, ?)')
            ->execute([$id, $json, now_utc(), gmdate('Y-m-d H:i:s', time() + 90 * 86400)]);
        if (mt_rand(1, 50) === 1) db()->exec('DELETE FROM shares WHERE expires_at < UTC_TIMESTAMP()');
        json_out(['id' => $id]);

    case 'share_get':
        $id = isset($_GET['id']) ? (string)$_GET['id'] : '';
        $st = db()->prepare('SELECT data FROM shares WHERE id = ? AND expires_at > UTC_TIMESTAMP()');
        $st->execute([$id]);
        $row = $st->fetch();
        if (!$row) fail('Deellink ongeldig of verlopen.', 404);
        json_out(['data' => json_decode($row['data'], true)]);

    // ---------- Feedback ----------
    case 'feedback':
        require_post();
        rate_limit('feedback', 5, 3600);
        $b = body();
        $type = isset($b['type']) ? $b['type'] : '';
        $subject = trim(isset($b['subject']) ? (string)$b['subject'] : '');
        $description = trim(isset($b['description']) ? (string)$b['description'] : '');
        $email = trim(isset($b['email']) ? (string)$b['email'] : '');
        if (!in_array($type, ['feature', 'bug'], true)) fail('Ongeldig type.');
        if (mb_strlen($subject) < 3 || mb_strlen($subject) > 150) fail('Onderwerp is verplicht (3–150 tekens).');
        if (mb_strlen($description) < 10 || mb_strlen($description) > 2000) fail('Beschrijving is verplicht (10–2000 tekens).');
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Ongeldig e-mailadres.');
        $u = current_user();
        $ua = mb_substr(isset($_SERVER['HTTP_USER_AGENT']) ? $_SERVER['HTTP_USER_AGENT'] : '', 0, 500);
        db()->prepare('INSERT INTO feedback (id, type, subject, description, email, user_id, user_agent, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([uuid4(), $type, $subject, $description, $email ?: null, $u ? $u['id'] : null, $ua, now_utc()]);

        $cfg = config();
        if (!empty($cfg['feedback_to'])) {
            $label = $type === 'bug' ? 'Bug report' : 'Feature request';
            $text = "Nieuwe $label via Loek it Up\n\nOnderwerp: $subject\n\n$description\n\n"
                . ($email ? "E-mail afzender: $email\n" : "Geen e-mailadres opgegeven\n")
                . ($u ? "Gebruiker: {$u['email']}\n" : "Niet ingelogd\n");
            $headers = 'From: Loek it Up <' . $cfg['mail_from'] . ">\r\n"
                . 'Content-Type: text/plain; charset=UTF-8' . "\r\n";
            if ($email) $headers .= 'Reply-To: ' . str_replace(["\r", "\n"], '', $email) . "\r\n";
            $subj = '=?UTF-8?B?' . base64_encode("[Loek it Up] $label: " . str_replace(["\r", "\n"], ' ', $subject)) . '?=';
            @mail($cfg['feedback_to'], $subj, $text, $headers);
        }
        json_out(['ok' => true]);

    default:
        fail('Onbekende actie.', 404);
}
