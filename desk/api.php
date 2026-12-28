<?php
// Answers the desk's screens. Everything except `request`, `hook`, `login` and `widget` needs a signed-in member.
require __DIR__ . '/lib.php';
require __DIR__ . '/leads.php';
require __DIR__ . '/pipeline.php';
ini_set('display_errors', '0');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex');

function answer($data): void {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function body(): array { $d = json_decode((string) file_get_contents('php://input'), true); return is_array($d) ? $d : []; }

try {
    $do = (string) ($_GET['do'] ?? '');
    $post = $_SERVER['REQUEST_METHOD'] === 'POST';
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');

    if ($do === 'request' && $post) { // from the website form, which is public
        if (!allowed("request $ip", 10, 3600)) throw new Problem('Too many requests.', 429);
        take_request((string) file_get_contents('php://input', false, null, 0, 4100), (string) ($_GET['via'] ?? ''));
        http_response_code(204);
        exit;
    }
    if ($do === 'hook') { // Meta delivers WhatsApps here; each delivery is signed with our app secret
        header('Content-Type: text/plain');
        if ($post) wa_receive((string) file_get_contents('php://input', false, null, 0, 3000000), (string) ($_SERVER['HTTP_X_HUB_SIGNATURE_256'] ?? ''));
        else echo wa_verify($_GET);
        exit;
    }
    if ($do === 'widget' && !$post) { // a phone's widget: its own key, and only this summary
        if (!phone_ok((string) ($_SERVER['HTTP_X_BBM_PHONE'] ?? ''))) {
            if (!allowed("phone $ip", 30, 900)) throw new Problem('Too many tries. Please wait 15 minutes.', 429);
            throw new Problem('This phone is not connected.', 401);
        }
        answer(widget());
    }
    // A form on another website cannot set this header, so it cannot act for a signed-in member.
    if ($post && ($_SERVER['HTTP_X_BBM'] ?? '') !== '1') throw new Problem('Not allowed.', 403);

    ini_set('session.use_strict_mode', '1');
    ini_set('session.gc_maxlifetime', '43200');
    session_save_path(folder('sessions'));
    session_name('bbm_desk');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
    session_start();

    if ($do === 'login' && $post) {
        if (!allowed("login $ip", 6, 900) || !allowed('login all', 200, 3600)) throw new Problem('Too many tries. Please wait 15 minutes.', 429);
        if (!password_ok((string) (body()['password'] ?? ''))) throw new Problem('That password is not right.', 401);
        forget_tries("login $ip");
        session_regenerate_id(true);
        $_SESSION = ['in' => true, 'at' => time(), 'key' => md5((string) @file_get_contents(DATA . '/password'))];
        answer(['ok' => true]);
    }
    // Signed out after two quiet hours, and everywhere when the password changes.
    $in = !empty($_SESSION['in']) && time() - $_SESSION['at'] < 7200 && $_SESSION['key'] === md5((string) @file_get_contents(DATA . '/password'));
    if (!$in) throw new Problem('Please sign in.', 401);
    if (empty($_GET['quiet'])) $_SESSION['at'] = time();
    if ($do === 'logout' && $post) { $_SESSION = []; session_destroy(); answer(['ok' => true]); }
    if ($do === 'password' && $post) {
        $d = body();
        if (!allowed("login $ip", 6, 900)) throw new Problem('Too many tries. Please wait 15 minutes.', 429);
        if (!password_ok((string) ($d['now'] ?? ''))) throw new Problem('The current password is not right.', 400);
        set_password((string) ($d['next'] ?? ''));
        forget_tries("login $ip");
        $_SESSION['key'] = md5((string) file_get_contents(DATA . '/password'));
        answer(['ok' => true]);
    }
    session_write_close();

    $box = (string) ($_GET['box'] ?? '');
    $folder = (string) ($_GET['folder'] ?? 'inbox');
    $id = (string) ($_GET['id'] ?? '');

    if ($do === 'state' && !$post) { [$v, $state] = read_state(); answer(['version' => $v, 'state' => $state, 'arrivals' => arrivals(), 'unread' => unread(), 'wa' => wa_status()]); }
    if ($do === 'state') { $d = body(); answer(['version' => save_state((int) ($d['version'] ?? -1), (string) ($d['state'] ?? ''), (array) ($d['took'] ?? []))]); }
    if ($do === 'mail' && !$post) answer(['mail' => list_mail($box, $folder), 'unread' => unread()]);
    if ($do === 'open' && !$post) {
        $path = find_mail($box, $folder, $id);
        [$h, $text, $files] = open_mail($path);
        if ($folder === 'inbox' && !has_flag($path, 'S')) $path = flag_mail($path, 'S');
        $size = function ($f) { return ['name' => $f['name'], 'size' => strlen($f['data'])]; };
        answer(summary($id, $path, $h) + ['text' => $text, 'files' => array_map($size, $files), 'headers' => ['to' => words($h['to'] ?? ''), 'authentication-results' => $h['authentication-results'] ?? '']]);
    }
    if ($do === 'file' && !$post) {
        $f = open_mail(find_mail($box, $folder, $id))[2][(int) ($_GET['n'] ?? -1)] ?? null;
        if ($f === null) throw new Problem('That attachment is no longer here.', 404);
        // Always a download, never shown: a stranger's file must not run on this address.
        header('Content-Type: application/octet-stream');
        header('Content-Disposition: attachment; filename="' . preg_replace('/[^A-Za-z0-9 ._()-]+/', '-', $f['name']) . '"');
        header('Content-Length: ' . strlen($f['data']));
        echo $f['data'];
        exit;
    }
    if ($do === 'unread' && $post) { // put back as unread
        $path = find_mail($box, 'inbox', $id);
        $name = basename($path);
        if (has_flag($path, 'S')) rename($path, dirname($path) . '/' . preg_replace_callback('/:2,(.*)$/', function ($m) { return ':2,' . str_replace('S', '', $m[1]); }, $name));
        answer(['ok' => true]);
    }
    if ($do === 'phones' && !$post) answer(['phones' => array_map(function ($p) { unset($p['hash']); return $p; }, phones())]);
    if ($do === 'phones') {
        $d = body();
        if (isset($d['cancel'])) { cancel_phone((string) $d['cancel']); answer(['ok' => true]); }
        answer(['key' => add_phone((string) ($d['name'] ?? ''))]);
    }
    if ($do === 'document' && $post) {
        if (!allowed('document', 200, 3600)) throw new Problem('200 documents were sent this hour.', 429);
        $d = body();
        file_document((string) ($d['title'] ?? ''), (string) ($d['name'] ?? ''), (string) ($d['data'] ?? ''));
        answer(['ok' => true]);
    }
    if ($do === 'send' && $post) {
        if (!allowed('send', 100, 3600)) throw new Problem('100 emails were sent this hour. Please wait a little.', 429);
        answer(['ok' => true, 'kept' => send_mail(body())]);
    }
    if ($do === 'hunt-today' && $post) { $d = body(); answer(hunt_today(!empty($d['more']), !empty($d['took']))); }
    if ($do === 'hunt-forty' && $post) answer(hunt_forty((string) (body()['day'] ?? '')));
    if ($do === 'hunt-mail' && !$post) answer(['people' => mail_people()]);
    if ($do === 'hunt-site' && $post) {
        if (!allowed('hunt site', 300, 3600)) throw new Problem('300 websites were read this hour. Please wait a little.', 429);
        answer(read_site((string) (body()['url'] ?? '')));
    }
    if ($do === 'agents' && $post) run_agents(false);
    if ($do === 'agents') answer(agents_status());
    if ($do === 'whatsapp' && $post) {
        if (!allowed('whatsapp', 20, 3600)) throw new Problem('Too many tries. Please wait an hour.', 429);
        $d = body(); whatsapp_set($d);
        answer(agents_status() + (empty($d['approved']) ? [] : ['approved' => (object) wa_approved()]));
    }
    if ($do === 'wa-send' && $post) {
        if (!allowed('wa send', 200, 3600)) throw new Problem('200 WhatsApps were sent this hour. Please wait a little.', 429);
        answer(wa_send(body()));
    }
    if ($do === 'wa-hand' && $post) { wa_hand((string) (body()['id'] ?? '')); answer(['ok' => true]); }
    throw new Problem('Not found.', 404);
} catch (Problem $e) {
    http_response_code($e->getCode() ?: 400);
    answer(['error' => $e->getMessage()]);
} catch (Throwable $e) {
    error_log('BBM desk: ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    http_response_code(500);
    answer(['error' => 'Something went wrong on the server. Please try again.']);
}
