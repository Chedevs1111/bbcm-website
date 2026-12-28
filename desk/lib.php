<?php
// The members' desk: storage, mailboxes and sending. Runs on the firm's own hosting (PHP, cPanel).
// Client data and the password hash live OUTSIDE the web folder, in ~/bbm-desk. Nothing secret is in this repository.
// Mail is read from the account's own mail folders, so no mailbox password is needed or stored.

const BOXES = ['enquiries', 'bookings', 'claims'];
const MAIL_DOMAIN = 'bbm.africa';
const DOCUMENTS_TO = 'documents@bbm.africa';
const FOLDERS = ['inbox' => '', 'sent' => '.Sent'];
defined('ACCOUNT') || define('ACCOUNT', dirname(__DIR__, 2)); // /home/<account>
defined('DATA') || define('DATA', ACCOUNT . '/bbm-desk');
defined('MAIL') || define('MAIL', ACCOUNT . '/mail/' . MAIL_DOMAIN);

class Problem extends Exception {}

// ---- Storage ----
function folder(string $name = ''): string {
    $dir = DATA . ($name === '' ? '' : "/$name");
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) throw new Problem('The desk folder could not be made.', 500);
    return $dir;
}
/** Writes to a new file first, so a crash can never leave half a file. */
function put_file(string $path, string $text): void {
    $new = $path . '.' . bin2hex(random_bytes(4));
    if (@file_put_contents($new, $text) !== strlen($text)) { @unlink($new); throw new Problem('The change could not be saved. Is the hosting full?', 500); }
    chmod($new, 0600);
    if (!rename($new, $path)) throw new Problem('The change could not be saved.', 500);
}
/** One request at a time may change the files. */
function locked(callable $work) {
    $f = fopen(folder() . '/lock', 'c');
    flock($f, LOCK_EX);
    try { return $work(); } finally { flock($f, LOCK_UN); fclose($f); }
}
/** [version, state as JSON text]. The first line of the file is the version. */
function read_state(): array {
    $text = is_file(DATA . '/state.json') ? (string) file_get_contents(DATA . '/state.json') : '';
    if ($text === '') return [0, ''];
    $at = strpos($text, "\n");
    return [(int) substr($text, 0, $at), substr($text, $at + 1)];
}
function save_state(int $version, string $state, array $took): int {
    return locked(function () use ($version, $state, $took) {
        [$now, $old] = read_state();
        if ($now !== $version) throw new Problem('Someone else changed the desk.', 409);
        if (!is_array(json_decode($state, true))) throw new Problem('That is not a desk.', 400);
        $day = gmdate('Y-m-d', time() + 7200);
        if ($old !== '' && !is_file(folder('backups') . "/$day.json")) {
            put_file(folder('backups') . "/$day.json", "$now\n$old");
            foreach (array_slice(array_reverse(glob(DATA . '/backups/*.json') ?: []), 30) as $f) unlink($f);
        }
        put_file(folder() . '/state.json', ($now + 1) . "\n$state");
        foreach ($took as $id) if (is_string($id) && preg_match('/^\d{10}-[0-9a-f]{12}$/', $id)) @unlink(DATA . "/arrivals/$id.txt");
        return $now + 1;
    });
}
/** Counts tries per key inside a period. Answers false once there were too many. */
function allowed(string $what, int $max, int $seconds): bool {
    return locked(function () use ($what, $max, $seconds) {
        $path = folder() . '/tries.json';
        $all = is_file($path) ? (json_decode((string) file_get_contents($path), true) ?: []) : [];
        $now = time();
        $all = array_filter($all, function ($t) use ($now) { return $t['until'] > $now; });
        $key = hash('sha256', $what);
        $row = $all[$key] ?? ['n' => 0, 'until' => $now + $seconds];
        $row['n']++;
        $all[$key] = $row;
        put_file($path, (string) json_encode($all));
        return $row['n'] <= $max;
    });
}
function forget_tries(string $what): void {
    locked(function () use ($what) {
        $path = DATA . '/tries.json';
        $all = is_file($path) ? (json_decode((string) file_get_contents($path), true) ?: []) : [];
        unset($all[hash('sha256', $what)]);
        put_file($path, (string) json_encode((object) $all));
    });
}

// ---- Requests from the website form ----
function take_request(string $text, string $via): void {
    $text = utf8(str_replace("\r\n", "\n", $text));
    if (strlen($text) > 4000 || !preg_match('/^Website (booking|enquiry) BBM-\d{6}-[A-Z0-9]{4}\nName: \S/', $text)) throw new Problem('That is not a website request.', 400);
    $dir = folder('arrivals');
    if (count(glob("$dir/*.txt") ?: []) >= 500) throw new Problem('Too many requests are waiting.', 429);
    put_file($dir . '/' . time() . '-' . bin2hex(random_bytes(6)) . '.txt', ($via === 'email' ? 'email' : 'whatsapp') . "\n$text");
}
function arrivals(): array {
    $out = [];
    foreach (array_slice(glob(DATA . '/arrivals/*.txt') ?: [], 0, 200) as $f) {
        $parts = explode("\n", (string) file_get_contents($f), 2);
        $out[] = ['id' => basename($f, '.txt'), 'at' => (int) basename($f), 'via' => $parts[0], 'text' => $parts[1] ?? ''];
    }
    return $out;
}

// ---- Reading mail ----
function utf8(string $s, string $from = 'UTF-8'): string {
    $s = str_replace("\0", '', $s);
    $out = @iconv($from === '' ? 'UTF-8' : $from, 'UTF-8//IGNORE', $s);
    if ($out === false) $out = @iconv('ISO-8859-1', 'UTF-8//IGNORE', $s);
    return $out === false ? '' : $out;
}
function words(string $s): string {
    $out = strpos($s, '=?') === false ? $s : @iconv_mime_decode($s, ICONV_MIME_DECODE_CONTINUE_ON_ERROR, 'UTF-8');
    return trim(utf8($out === false ? $s : $out));
}
function box_dir(string $box, string $folder): string {
    if (!in_array($box, BOXES, true) || !isset(FOLDERS[$folder])) throw new Problem('There is no such mailbox.', 404);
    return MAIL . "/$box" . (FOLDERS[$folder] === '' ? '' : '/' . FOLDERS[$folder]);
}
/** id => path, newest first. The id is the file name without its flags, so it stays the same when a mail is read. */
function mail_files(string $box, string $folder): array {
    $out = [];
    foreach (['new', 'cur'] as $sub) {
        $dir = box_dir($box, $folder) . "/$sub";
        foreach (is_dir($dir) ? (scandir($dir) ?: []) : [] as $name) if ($name[0] !== '.') $out[explode(':', $name)[0]] = "$dir/$name";
    }
    uksort($out, function ($a, $b) { return [(int) $b, $b] <=> [(int) $a, $a]; });
    return $out;
}
function has_flag(string $path, string $flag): bool {
    $at = strrpos(basename($path), ':2,');
    return $at !== false && strpos(substr(basename($path), $at + 3), $flag) !== false;
}
/** Marks a mail as read (S) or answered (R), exactly as a mail app does, so webmail shows the same. */
function flag_mail(string $path, string $flags): string {
    $name = basename($path);
    $at = strrpos($name, ':2,');
    $have = $at === false ? '' : substr($name, $at + 3);
    $all = array_unique(str_split($have . $flags));
    sort($all);
    $to = dirname($path, 2) . '/cur/' . ($at === false ? $name : substr($name, 0, $at)) . ':2,' . implode('', $all);
    if ($to !== $path) @rename($path, $to);
    return $to;
}
function find_mail(string $box, string $folder, string $id): string {
    $path = mail_files($box, $folder)[$id] ?? null;
    if ($path === null) throw new Problem('That email is no longer here.', 404);
    return $path;
}
function headers_of(string $block): array {
    $out = [];
    foreach (preg_split('/\r?\n(?![ \t])/', $block) ?: [] as $line) {
        $p = explode(':', $line, 2);
        if (count($p) === 2) { $k = strtolower(trim($p[0])); if (!isset($out[$k])) $out[$k] = trim((string) preg_replace('/\r?\n[ \t]+/', ' ', $p[1])); }
    }
    return $out;
}
function split_part(string $raw): array {
    $p = preg_split('/\r?\n\r?\n/', $raw, 2);
    // A part with no headers of its own starts with the empty line.
    if (preg_match('/^\r?\n/', $raw)) return [[], (string) preg_replace('/^\r?\n/', '', $raw)];
    return [headers_of($p[0]), $p[1] ?? ''];
}
function param(string $header, string $name): string {
    if (preg_match('/;\s*' . $name . '\*=\s*"?([^\'";]*)\'[^\']*\'([^";]+)/i', $header, $m)) return utf8(rawurldecode($m[2]), $m[1]);
    if (preg_match('/;\s*' . $name . '\s*=\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([^;\s]+))/i', $header, $m)) return words(stripslashes($m[1] !== '' ? $m[1] : ($m[2] ?? '')));
    return '';
}
/** Walks through a mail: adds to text, html and files. */
function walk(array $h, string $body, array &$out, int $depth = 0): void {
    $type = strtolower(trim(explode(';', $h['content-type'] ?? 'text/plain')[0]));
    if (strpos($type, 'multipart/') === 0 && $depth < 10) {
        $edge = param($h['content-type'], 'boundary');
        if ($edge === '') return;
        $parts = preg_split('/(?:^|\r?\n)--' . preg_quote($edge, '/') . '(?:--)?[ \t]*(?=\r?\n|$)/', $body) ?: [];
        foreach (array_slice($parts, 1, 60) as $part) {
            $part = (string) preg_replace('/^\r?\n/', '', $part);
            if (trim($part) === '') continue;
            [$ph, $pb] = split_part($part);
            walk($ph, $pb, $out, $depth + 1);
        }
        return;
    }
    $how = strtolower(trim($h['content-transfer-encoding'] ?? ''));
    if ($how === 'base64') $body = (string) base64_decode($body);
    elseif ($how === 'quoted-printable') $body = quoted_printable_decode($body);
    $where = $h['content-disposition'] ?? '';
    $name = param($where, 'filename');
    if ($name === '') $name = param($h['content-type'] ?? '', 'name');
    if ($name !== '' || stripos($where, 'attachment') === 0 || ($type !== 'text/plain' && $type !== 'text/html')) {
        $out['files'][] = ['name' => $name === '' ? 'attachment' : basename(str_replace('\\', '/', $name)), 'type' => $type, 'data' => $body];
        return;
    }
    $text = utf8($body, param($h['content-type'] ?? '', 'charset'));
    if ($type === 'text/plain') $out['text'] .= ($out['text'] === '' ? '' : "\n") . $text;
    else $out['html'] .= $text;
}
/** An HTML mail becomes plain text on purpose: nothing a stranger wrote can run or load pictures here. */
function plain(string $html): string {
    $s = (string) preg_replace('#<(script|style|head|title)\b.*?</\1>#is', '', $html);
    $s = (string) preg_replace('#\s+#', ' ', $s);
    $s = (string) preg_replace('#<(br|/p|/div|/tr|/li|/h[1-6])\b[^>]*>\s*#i', "\n", $s);
    $s = html_entity_decode(strip_tags($s), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    return trim((string) preg_replace('/\n[ \t]*\n[ \t\n]*/', "\n\n", $s));
}
function person(string $header): array {
    if (preg_match('/^(.*?)<\s*([^<>\s]+)\s*>/s', $header, $m)) return [words(trim($m[1], " \t\"'")), strtolower($m[2])];
    return ['', strtolower(trim(words($header)))];
}
function summary(string $id, string $path, array $h): array {
    [$name, $email] = person($h['from'] ?? '');
    $when = strtotime($h['date'] ?? '');
    if (!$when) $when = (int) $id;
    return ['id' => $id, 'name' => $name, 'email' => $email, 'to' => words($h['to'] ?? ''), 'cc' => words($h['cc'] ?? ''), 'subject' => words($h['subject'] ?? ''),
        'at' => gmdate('Y-m-d H:i', $when + 7200), 'seen' => has_flag($path, 'S'), 'answered' => has_flag($path, 'R')];
}
function list_mail(string $box, string $folder): array {
    $out = [];
    foreach (array_slice(mail_files($box, $folder), 0, 200, true) as $id => $path) {
        if (has_flag($path, 'T')) continue;
        $start = (string) @file_get_contents($path, false, null, 0, 65536);
        $out[] = summary((string) $id, $path, split_part($start)[0]);
    }
    return $out;
}
function unread(): array {
    $out = [];
    foreach (BOXES as $box) { $out[$box] = 0; foreach (mail_files($box, 'inbox') as $p) if (!has_flag($p, 'S') && !has_flag($p, 'T')) $out[$box]++; }
    return $out;
}
function open_mail(string $path): array {
    if (filesize($path) > 40 * 1048576) throw new Problem('This email is too large to open here. Please use webmail.', 413);
    [$h, $body] = split_part((string) file_get_contents($path));
    $out = ['text' => '', 'html' => '', 'files' => []];
    walk($h, $body, $out);
    return [$h, trim($out['text']) !== '' ? str_replace("\r\n", "\n", trim($out['text'])) : plain($out['html']), $out['files']];
}

// ---- Sending mail ----
function one_line(string $s): string { return trim((string) preg_replace('/[\r\n\0]+/', ' ', $s)); }
function header_words(string $s): string {
    $s = one_line($s);
    if (!preg_match('/[^\x20-\x7e]/', $s)) return $s;
    // Short pieces, split between letters: a mail header word may not be longer than 75 characters.
    preg_match_all('/.{1,12}/us', $s, $m);
    return implode("\r\n ", array_map(function ($p) { return '=?UTF-8?B?' . base64_encode($p) . '?='; }, $m[0]));
}
function addresses(string $s): array {
    $out = array_values(array_unique(array_filter(array_map('trim', preg_split('/[,;]+/', $s) ?: []))));
    foreach ($out as $a) if (!filter_var($a, FILTER_VALIDATE_EMAIL)) throw new Problem("Please check this email address: $a", 400);
    if (count($out) > 10) throw new Problem('Send to 10 addresses or fewer.', 400);
    return $out;
}
/** [to, subject, headers, body, everything as one text for the Sent folder] */
function compose(array $m): array {
    if (!in_array($m['box'] ?? '', BOXES, true)) throw new Problem('Choose which address to send from.', 400);
    $from = $m['box'] . '@' . MAIL_DOMAIN;
    $to = addresses((string) ($m['to'] ?? ''));
    $cc = addresses((string) ($m['cc'] ?? ''));
    $text = str_replace("\r\n", "\n", utf8((string) ($m['text'] ?? '')));
    if (!$to) throw new Problem('Type the email address first.', 400);
    if (trim($text) === '') throw new Problem('Write the message first.', 400);
    $files = is_array($m['files'] ?? null) ? $m['files'] : [];
    $size = 0;
    $h = ['From' => "BBM Legal <$from>", 'Date' => date('r'), 'Message-ID' => '<' . bin2hex(random_bytes(12)) . '@' . MAIL_DOMAIN . '>', 'MIME-Version' => '1.0'];
    if ($cc) $h['Cc'] = implode(', ', $cc);
    if (!empty($m['answers'])) { $h['In-Reply-To'] = $m['answers']; $h['References'] = one_line(trim(($m['thread'] ?? '') . ' ' . $m['answers'])); }
    $letter = chunk_split(base64_encode($text), 76, "\n");
    if ($files) {
        $edge = 'bbm-' . bin2hex(random_bytes(12));
        $h['Content-Type'] = "multipart/mixed; boundary=\"$edge\"";
        $body = "--$edge\nContent-Type: text/plain; charset=UTF-8\nContent-Transfer-Encoding: base64\n\n$letter";
        foreach ($files as $f) {
            $data = base64_decode((string) ($f['data'] ?? ''), true);
            if ($data === false || $data === '') throw new Problem('An attachment is empty or damaged.', 400);
            $size += strlen($data);
            if ($size > 15 * 1048576) throw new Problem('Attachments may be 15 MB together.', 413);
            $name = (string) preg_replace('/[^A-Za-z0-9 ._()-]+/', '-', basename(str_replace('\\', '/', (string) ($f['name'] ?? 'file'))));
            $type = preg_match('#^[a-z0-9.+-]+/[a-z0-9.+-]+$#i', (string) ($f['type'] ?? '')) ? $f['type'] : 'application/octet-stream';
            $body .= "--$edge\nContent-Type: $type; name=\"$name\"\nContent-Transfer-Encoding: base64\nContent-Disposition: attachment; filename=\"$name\"\n\n" . chunk_split(base64_encode($data), 76, "\n");
        }
        $body .= "--$edge--\n";
    } else {
        $h['Content-Type'] = 'text/plain; charset=UTF-8';
        $h['Content-Transfer-Encoding'] = 'base64';
        $body = $letter;
    }
    $subject = header_words(utf8((string) ($m['subject'] ?? '')) ?: 'BBM Legal');
    $lines = [];
    foreach ($h as $k => $v) $lines[] = "$k: $v";
    $copy = 'To: ' . implode(', ', $to) . "\nSubject: " . str_replace("\r\n", "\n", $subject) . "\n" . implode("\n", $lines) . "\n\n$body";
    return [implode(', ', $to), $subject, implode("\r\n", $lines), $body, $copy];
}
/** Puts a mail in a mail folder the way a mail server does: written in tmp, then moved into place. */
function store_mail(string $box, string $folder, string $raw): bool {
    $dir = box_dir($box, $folder);
    if (!is_dir(MAIL . "/$box")) return false;
    foreach (['', '/tmp', '/cur', '/new'] as $sub) if (!is_dir($dir . $sub)) @mkdir($dir . $sub, 0751);
    $name = time() . '.M' . random_int(1, 999999) . 'P' . getmypid() . '.' . (php_uname('n') ?: 'host') . ',S=' . strlen($raw);
    if (@file_put_contents("$dir/tmp/$name", $raw) !== strlen($raw)) return false;
    chmod("$dir/tmp/$name", 0660);
    return rename("$dir/tmp/$name", "$dir/cur/$name:2,S");
}
function send_mail(array $m): bool {
    $reply = null;
    if (!empty($m['reply'])) {
        $reply = find_mail((string) $m['box'], 'inbox', (string) $m['reply']);
        $h = split_part((string) file_get_contents($reply, false, null, 0, 65536))[0];
        if (preg_match('/<[^<>\s]+>/', $h['message-id'] ?? '', $id)) $m['answers'] = $id[0];
        preg_match_all('/<[^<>\s]+>/', $h['references'] ?? '', $ids);
        $m['thread'] = implode(' ', array_slice($ids[0], -10));
    }
    [$to, $subject, $headers, $body, $copy] = compose($m);
    if (!mail($to, $subject, $body, $headers, '-f' . $m['box'] . '@' . MAIL_DOMAIN)) throw new Problem('The mail server did not accept the email. Nothing was sent.', 502);
    if ($reply !== null) flag_mail($reply, 'RS');
    return store_mail((string) $m['box'], 'sent', $copy);
}

/** A PDF of every generated document goes to the firm's documents mailbox. The page cannot choose another address. */
function file_document(string $title, string $name, string $pdf): void {
    if (strncmp((string) base64_decode(substr($pdf, 0, 8)), '%PDF', 4) !== 0) throw new Problem('That is not a PDF.', 400);
    [$to, $subject, $headers, $body] = compose(['box' => 'enquiries', 'to' => DOCUMENTS_TO, 'subject' => $title, 'text' => "This PDF was generated in the BBM Legal Document Generator.\n\n$title\n" . gmdate('Y-m-d H:i', time() + 7200),
        'files' => [['name' => $name, 'type' => 'application/pdf', 'data' => $pdf]]]);
    if (!mail($to, $subject, $body, $headers, '-fenquiries@' . MAIL_DOMAIN)) throw new Problem('The mail server did not accept it.', 502);
}

// ---- Password ----
function password_ok(string $given): bool {
    $hash = is_file(DATA . '/password') ? trim((string) file_get_contents(DATA . '/password')) : '';
    return $hash !== '' && password_verify($given, $hash);
}
function set_password(string $new): void {
    if (strlen($new) < 12) throw new Problem('Use 12 characters or more.', 400);
    if (strlen($new) > 72) throw new Problem('Use 72 characters or fewer.', 400);
    put_file(folder() . '/password', (string) password_hash($new, PASSWORD_BCRYPT, ['cost' => 12]));
}

// ---- Phones: a widget reads the summary below with its own key. It can do nothing else. ----
function phones(): array { return is_file(DATA . '/phones.json') ? (json_decode((string) file_get_contents(DATA . '/phones.json'), true) ?: []) : []; }
/** Answers the key once. Only its hash is kept, so it can never be shown again. */
function add_phone(string $name): string {
    $name = one_line(utf8($name));
    if ($name === '' || strlen($name) > 80) throw new Problem('Give the phone a short name first.', 400);
    $key = 'bbm-' . bin2hex(random_bytes(24));
    locked(function () use ($name, $key) {
        $all = phones();
        if (count($all) >= 10) throw new Problem('10 phones are connected. Cancel one first.', 400);
        $all[] = ['id' => bin2hex(random_bytes(6)), 'name' => $name, 'hash' => hash('sha256', $key), 'made' => gmdate('Y-m-d', time() + 7200), 'used' => ''];
        put_file(folder() . '/phones.json', (string) json_encode($all));
    });
    return $key;
}
function cancel_phone(string $id): void {
    locked(function () use ($id) { put_file(folder() . '/phones.json', (string) json_encode(array_values(array_filter(phones(), function ($p) use ($id) { return $p['id'] !== $id; })))); });
}
function phone_ok(string $key): bool {
    $hash = hash('sha256', $key);
    foreach (phones() as $p) if (hash_equals($p['hash'], $hash)) {
        $day = gmdate('Y-m-d', time() + 7200);
        if ($p['used'] !== $day) locked(function () use ($p, $day) {
            $all = phones();
            foreach ($all as &$one) if ($one['id'] === $p['id']) $one['used'] = $day;
            put_file(folder() . '/phones.json', (string) json_encode($all));
        });
        return true;
    }
    return false;
}
// The same words as URGENT in agent.mjs and whatsapp.mjs, and the same cut as fresh() in agent.mjs. Change them together.
const URGENT_MAIL = '/\b(urgent|emergency|danger|abus\w+|violen\w+|assault\w*|threat\w*|hit me|hurt me|scared|afraid|protection order|kidnap\w*|suicid\w*)\b/i';
const URGENT_CHAT = '/\b(danger|abus\w+|violen\w+|assault\w*|threat\w*|hit (me|her|him)|hurt|scared|afraid|not safe|unsafe|protection order|kidnap\w*|suicid\w*)\b/i';
const OLDER = '/\n(?:>|On .{5,120}wrote:|-{2,} ?Original Message|From: .+\n(?:Sent|Date): )/i';
/** What a widget shows: numbers, and who wrote about what. Never the text of a message or a phone number. */
function widget(): array {
    $now = gmdate('Y-m-d H:i', time() + 7200);
    $today = substr($now, 0, 10);
    $items = [];
    foreach (BOXES as $box) {
        $n = ['new' => 0, 'read' => 0];
        foreach (mail_files($box, 'inbox') as $id => $path) {
            $kind = has_flag($path, 'S') ? 'read' : 'new';
            if (has_flag($path, 'T') || ++$n[$kind] > ($kind === 'new' ? 25 : 4)) continue;
            [$h, $body] = split_part((string) @file_get_contents($path, false, null, 0, 65536));
            $m = summary((string) $id, $path, $h);
            $flag = '';
            if ($kind === 'new') {
                $out = ['text' => '', 'html' => '', 'files' => []];
                walk($h, $body, $out);
                $text = trim($out['text']) !== '' ? str_replace("\r\n", "\n", trim($out['text'])) : plain($out['html']);
                if (preg_match('/\b(spf|dmarc)=fail\b/i', $h['authentication-results'] ?? '')) $flag = 'suspect';
                elseif (preg_match(URGENT_MAIL, $m['subject'] . "\n" . preg_split(OLDER, $text)[0])) $flag = 'urgent';
            }
            $items[] = ['from' => $box, 'name' => $m['name'] ?: $m['email'], 'about' => $m['subject'], 'at' => $m['at'], 'new' => $kind === 'new', 'flag' => $flag];
        }
    }
    $st = json_decode(read_state()[1], true) ?: [];
    $people = array_column($st['enquiries'] ?? [], null, 'id');
    $waiting = [];
    foreach ($st['chats'] ?? [] as $c) if ($c['direction'] === 'in' && $c['status'] === 'waiting') {
        $waiting[$c['person']] = true;
        $items[] = ['from' => 'whatsapp', 'name' => $people[$c['person']]['name'] ?? '', 'about' => $c['want'] ?? '', 'at' => $c['at'], 'new' => true, 'flag' => !empty($c['urgent']) ? 'urgent' : ''];
    }
    $arrived = 0;
    foreach (arrivals() as $a) if ($a['via'] === 'whatsapp') { // an emailed request is already in its mailbox
        $arrived++;
        $line = function ($label) use ($a) { return preg_match("/^$label:[ \\t]*(.+)$/im", $a['text'], $m) ? trim($m[1]) : ''; };
        $items[] = ['from' => 'website', 'name' => $line('name'), 'about' => $line('help needed') ?: (strpos($a['text'], 'Website booking') === 0 ? 'Booking request' : 'Enquiry'), 'at' => gmdate('Y-m-d H:i', $a['at'] + 7200), 'new' => true, 'flag' => preg_match(URGENT_CHAT, $a['text']) ? 'urgent' : ''];
    }
    $next = null;
    $follow = 0;
    foreach ($people as $e) {
        if ($e['status'] === 'Consultation booked' && $e['slot'] >= $now && (!$next || $e['slot'] < $next['at'])) $next = ['name' => $e['name'], 'at' => $e['slot'], 'how' => $e['how'] ?? ''];
        if (!empty($e['follow']) && $e['follow'] <= $today && !in_array($e['status'], ['Client', 'Closed'], true) && ($e['step'] ?? 0) < 3 && !isset($waiting[$e['id']]) && !preg_match('/i will contact you|phone call only/i', $e['safe'] ?? '') && strlen((string) preg_replace('/\D/', '', $e['phone'] ?? '')) >= 10) $follow++;
    }
    $short = function ($s) { return preg_match('/^.{0,80}/us', one_line($s), $m) ? $m[0] : ''; };
    foreach ($items as &$i) { $i['name'] = $short($i['name']); $i['about'] = $short($i['about']); }
    unset($i);
    $rank = function ($i) { return [$i['flag'] === 'urgent' ? 1 : 0, $i['new'] ? 1 : 0, $i['at']]; };
    usort($items, function ($a, $b) use ($rank) { return $rank($b) <=> $rank($a); });
    $urgent = count(array_filter($items, function ($i) { return $i['flag'] === 'urgent'; }));
    return ['at' => $now, 'unread' => unread(), 'whatsapp' => count($waiting) + $arrived, 'urgent' => $urgent, 'follow' => $follow, 'next' => $next, 'items' => array_slice($items, 0, 40)];
}

// ---- Who is signed in ----
const QUIET_FOR = 1800; // signed out after half an hour without use, and everywhere when the password changes
function open_session(): void {
    ini_set('session.use_strict_mode', '1');
    ini_set('session.gc_maxlifetime', '43200');
    session_save_path(folder('sessions'));
    session_name('bbm_desk');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
    session_start();
}
function signed_in(): bool { return !empty($_SESSION['in']) && time() - $_SESSION['at'] < QUIET_FOR && $_SESSION['key'] === md5((string) @file_get_contents(DATA . '/password')); }
