<?php
// Gedeelde helpers voor de Loek it Up API. Niet direct aanroepbaar (zie api/.htaccess).

if (!defined('LOEK_API')) {
    http_response_code(403);
    exit;
}

const AUTH_COOKIE = 'loek_auth';

function config()
{
    static $cfg = null;
    if ($cfg === null) {
        $file = __DIR__ . '/config.php';
        if (!is_file($file)) {
            json_out(['error' => 'Server is nog niet geconfigureerd (api/config.php ontbreekt).'], 500);
        }
        $cfg = require $file;
    }
    return $cfg;
}

function db()
{
    static $pdo = null;
    if ($pdo === null) {
        $c = config();
        try {
            $pdo = new PDO(
                'mysql:host=' . $c['db_host'] . ';dbname=' . $c['db_name'] . ';charset=utf8mb4',
                $c['db_user'],
                $c['db_pass'],
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES => false,
                ]
            );
            $pdo->exec("SET time_zone = '+00:00'");
        } catch (PDOException $e) {
            error_log('Loek DB connect failed: ' . $e->getMessage());
            json_out(['error' => 'Database niet bereikbaar.'], 500);
        }
    }
    return $pdo;
}

function json_out($data, $status = 200)
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail($message, $status = 400)
{
    json_out(['error' => $message], $status);
}

function body()
{
    static $body = null;
    if ($body === null) {
        $raw = file_get_contents('php://input');
        if (strlen($raw) > 5 * 1024 * 1024) fail('Verzoek te groot.', 413);
        $body = $raw === '' ? [] : json_decode($raw, true);
        if (!is_array($body)) fail('Ongeldige JSON.');
    }
    return $body;
}

function uuid4()
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    $h = bin2hex($b);
    return substr($h, 0, 8) . '-' . substr($h, 8, 4) . '-' . substr($h, 12, 4) . '-' . substr($h, 16, 4) . '-' . substr($h, 20);
}

function is_uuid($s)
{
    return is_string($s) && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $s);
}

function now_utc()
{
    return gmdate('Y-m-d H:i:s');
}

// ISO-8601 (of null) → MySQL DATETIME in UTC
function to_db_time($iso)
{
    if ($iso === null || $iso === '') return null;
    $ts = strtotime((string)$iso);
    return $ts === false ? null : gmdate('Y-m-d H:i:s', $ts);
}

// MySQL DATETIME (UTC) → ISO-8601
function to_iso($dt)
{
    return $dt ? gmdate('Y-m-d\TH:i:s\Z', strtotime($dt . ' UTC')) : null;
}

function client_ip()
{
    return isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '0.0.0.0';
}

// Eenvoudige rate limit per IP: max $max hits per $window seconden.
function rate_limit($name, $max, $window)
{
    $bucket = substr($name . ':' . hash('sha256', client_ip()), 0, 100);
    $now = time();
    $pdo = db();
    $row = $pdo->prepare('SELECT hits, window_start FROM rate_limits WHERE bucket = ?');
    $row->execute([$bucket]);
    $r = $row->fetch();
    if (!$r || $now - (int)$r['window_start'] >= $window) {
        $pdo->prepare('REPLACE INTO rate_limits (bucket, hits, window_start) VALUES (?, 1, ?)')->execute([$bucket, $now]);
        return;
    }
    if ((int)$r['hits'] >= $max) {
        fail('Te veel verzoeken. Probeer het over een paar minuten opnieuw.', 429);
    }
    $pdo->prepare('UPDATE rate_limits SET hits = hits + 1 WHERE bucket = ?')->execute([$bucket]);
}

// ---------- Auth ----------

function is_https()
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
}

function set_auth_cookie($value, $expires)
{
    // Cookie alleen meesturen naar /…/api/
    $path = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/';
    if (PHP_VERSION_ID >= 70300) {
        setcookie(AUTH_COOKIE, $value, [
            'expires' => $expires,
            'path' => $path,
            'secure' => is_https(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    } else {
        setcookie(AUTH_COOKIE, $value, $expires, $path . '; samesite=Lax', '', is_https(), true);
    }
}

// Token uit de X-Loek-Token-header (Pebble-app en andere apps zonder cookies), anders ''.
function header_token()
{
    $t = isset($_SERVER['HTTP_X_LOEK_TOKEN']) ? trim((string)$_SERVER['HTTP_X_LOEK_TOKEN']) : '';
    return preg_match('/^[0-9a-f]{64}$/', $t) ? $t : '';
}

// $asToken: geef het token terug in plaats van een cookie te zetten (blijft 1 jaar geldig).
function create_session($userId, $asToken = false)
{
    $token = bin2hex(random_bytes(32));
    $days = $asToken ? 365 : (int)(config()['session_days'] ?? 60);
    $expires = time() + $days * 86400;
    db()->prepare('INSERT INTO auth_tokens (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
        ->execute([hash('sha256', $token), $userId, gmdate('Y-m-d H:i:s', $expires), now_utc()]);
    if ($asToken) return $token;
    set_auth_cookie($token, $expires);
    return null;
}

function current_user()
{
    static $user = false;
    if ($user !== false) return $user;
    $user = null;
    $token = header_token();
    if ($token === '') $token = isset($_COOKIE[AUTH_COOKIE]) ? $_COOKIE[AUTH_COOKIE] : '';
    if (!preg_match('/^[0-9a-f]{64}$/', $token)) return null;
    $st = db()->prepare(
        'SELECT u.id, u.email FROM auth_tokens t JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = ? AND t.expires_at > UTC_TIMESTAMP()'
    );
    $st->execute([hash('sha256', $token)]);
    $row = $st->fetch();
    if ($row) $user = $row;
    return $user;
}

function require_user()
{
    $u = current_user();
    if (!$u) fail('Niet ingelogd.', 401);
    return $u;
}

function destroy_session()
{
    $headerToken = header_token();
    $token = $headerToken !== '' ? $headerToken : (isset($_COOKIE[AUTH_COOKIE]) ? $_COOKIE[AUTH_COOKIE] : '');
    if (preg_match('/^[0-9a-f]{64}$/', $token)) {
        db()->prepare('DELETE FROM auth_tokens WHERE token_hash = ?')->execute([hash('sha256', $token)]);
    }
    if ($headerToken === '') set_auth_cookie('', time() - 3600);
}

// ---------- Woordenlijsten ----------

function list_row_out($r)
{
    return [
        'id' => $r['id'],
        'user_id' => $r['user_id'],
        'title' => $r['title'],
        'lang_from' => $r['lang_from'],
        'lang_to' => $r['lang_to'],
        'subject' => $r['subject'],
        'icon' => $r['icon'],
        'words' => json_decode($r['words'], true) ?: [],
        'is_public' => (bool)$r['is_public'],
        'status' => isset($r['status']) ? $r['status'] : 'not_started',
        'progress_pct' => isset($r['progress_pct']) ? (int)$r['progress_pct'] : 0,
        'total_correct' => isset($r['total_correct']) ? (int)$r['total_correct'] : 0,
        'total_wrong' => isset($r['total_wrong']) ? (int)$r['total_wrong'] : 0,
        'last_studied' => isset($r['last_studied']) ? to_iso($r['last_studied']) : null,
        'created_at' => isset($r['created_at']) ? to_iso($r['created_at']) : null,
        'updated_at' => isset($r['updated_at']) ? to_iso($r['updated_at']) : null,
    ];
}

function str_field($arr, $key, $max, $default = null)
{
    if (!isset($arr[$key]) || $arr[$key] === null) return $default;
    return mb_substr((string)$arr[$key], 0, $max);
}
