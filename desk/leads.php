<?php
// BBM Leads Hunter: finds public business details. pipeline.php sends the emails.
// The rules that matter are checked there and not only on the screen: one request for permission per address, ever;
// marketing only to a lead that said yes; never to someone who said no; a daily limit; an ending that cannot be left out.

const HUNT_DAILY = 30;
const HUNT_EACH = 10; // new law firms a day
const HUNT_FORTY = 40; // South African firms for each weekday, for the Excel file
const HUNT_PHONE = '/\+(?!27)[1-9](?:[\s().-]{0,2}\d){7,13}(?!\d)|(?<![\d+])(?:\+?27[\s-]?(?:\(0\)[\s-]?)?|\(?0)\d{2}\)?[\s-]?\d{3}[\s-]?\d{4}(?!\d)/';
const HUNT_EMAIL = '/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i';

// ---- Fetching from the internet ----
/** The public address of a host, or a refusal: this server must never be pointed at itself or at a private network. */
function public_ip(string $host): string {
    $all = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);
    foreach ($all as $ip) if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) || preg_match('/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./', $ip)) throw new Problem('That address cannot be read.', 400);
    if (!$all) throw new Problem('That website could not be found.', 404);
    return $all[0];
}
/** One page as text. Each redirect is checked again, and the checked address is the one that is used. */
function fetch_page(string $url, int $limit = 1048576, int $seconds = 8): array {
    for ($hop = 0; $hop < 4; $hop++) {
        $p = parse_url($url) ?: [];
        $scheme = strtolower($p['scheme'] ?? '');
        $host = strtolower($p['host'] ?? '');
        if (!in_array($scheme, ['http', 'https'], true) || $host === '' || isset($p['user']) || isset($p['port'])) throw new Problem('That is not a website address.', 400);
        $port = $scheme === 'https' ? 443 : 80;
        $text = '';
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_RESOLVE => ["$host:$port:" . public_ip($host)], CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROXY => '',
            CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => $seconds, CURLOPT_ENCODING => '', CURLOPT_USERAGENT => 'BBMLeadsHunter/1.0 (+https://bbm.africa)',
            CURLOPT_WRITEFUNCTION => function ($c, $part) use (&$text, $limit) { $text .= $part; return strlen($text) > $limit ? 0 : strlen($part); }]);
        curl_exec($c);
        $code = (int) curl_getinfo($c, CURLINFO_RESPONSE_CODE);
        $next = (string) curl_getinfo($c, CURLINFO_REDIRECT_URL);
        curl_close($c);
        if ($code >= 300 && $code < 400 && $next !== '') { $url = $next; continue; }
        return [$code, $text, $url];
    }
    throw new Problem('That website sends visitors around in circles.', 400);
}
/** Reads what a website asks of robots. Only the rules for every robot are looked at. */
function may_read(string $url): bool {
    $p = parse_url($url);
    [$code, $text] = fetch_page($p['scheme'] . '://' . $p['host'] . '/robots.txt', 65536, 5);
    if ($code !== 200) return true;
    $for = false; $rules = false;
    foreach (preg_split('/\R/', $text) ?: [] as $line) {
        if (!preg_match('/^\s*(user-agent|disallow)\s*:\s*([^#]*)/i', $line, $m)) continue;
        $v = trim($m[2]);
        if (strtolower($m[1]) === 'user-agent') { $for = ($rules ? false : $for) || $v === '*'; $rules = false; continue; }
        $rules = true;
        if ($for && $v !== '' && strpos(($p['path'] ?? '/') ?: '/', rtrim($v, '*')) === 0) return false;
    }
    return true;
}

// ---- Finding ----
/**
 * The day's new law firms. They come from pool.json, public business entries for all of Africa (add new ones at the end: the place reached is a number) that is kept with the desk's data.
 * A firm whose entry has only a website is looked up there first. The batch is kept until the screen says it was saved, so none get lost.
 */
function hunt_today(bool $more, bool $took): array {
    $path = folder() . '/hunt.json';
    $read = function () use ($path) { return (is_file($path) ? json_decode((string) file_get_contents($path), true) : null) ?: ['day' => '', 'at' => 0, 'owed' => 0, 'batch' => []]; };
    if ($took) { locked(function () use ($path, $read) { put_file($path, (string) json_encode(['batch' => []] + $read())); }); return ['leads' => []]; }
    $pool = is_file(DATA . '/pool.json') ? (json_decode((string) file_get_contents(DATA . '/pool.json'), true) ?: []) : [];
    $old = $read(); $h = $old;
    if (!$h['batch']) {
        $day = gmdate('Y-m-d', time() + 7200);
        // Every day counts for 10, also a day on which nobody looked (a week at most).
        if ($h['day'] !== $day) $h['owed'] += HUNT_EACH * ($h['day'] === '' ? 1 : max(1, min(7, (int) round((strtotime($day) - strtotime($h['day'])) / 86400))));
        $h['day'] = $day;
        if ($more) $h['owed'] += HUNT_EACH;
        if ($h['owed'] > 0 && !allowed('hunt more', 40, 3600)) throw new Problem('That is enough for this hour. Please wait a little.', 429);
        $end = time() + 25;
        $forty = [];
        foreach (is_file(DATA . '/forty-given.json') ? (json_decode((string) file_get_contents(DATA . '/forty-given.json'), true) ?: []) : [] as $rows) $forty += array_flip(array_column($rows, 'email'));
        while (count($h['batch']) < min(HUNT_EACH, $h['owed']) && $h['at'] < count($pool) && time() < $end) {
            $f = $pool[$h['at']++];
            if (isset($forty[strtolower($f['email'] ?? '')])) continue; // already in a day's Excel file
            $lead = ['name' => $f['name'], 'email' => $f['email'] ?? '', 'phone' => $f['phone'] ?? '', 'site' => $f['site'] ?? '', 'place' => $f['place'], 'about' => 'Law firm', 'found' => 'the public business listing of ' . $f['src']];
            if ($lead['email'] === '') {
                try { $r = read_site($lead['site']); } catch (Problem $e) { continue; }
                if ($r['email'] === '') continue;
                $lead = ['email' => $r['email'], 'phone' => $lead['phone'] ?: $r['phone'], 'found' => 'your website, ' . one_line((string) parse_url($r['site'], PHP_URL_HOST))] + $lead;
            }
            $h['batch'][] = $lead;
        }
        $h['owed'] = $h['at'] < count($pool) ? $h['owed'] - count($h['batch']) : 0;
        locked(function () use ($path, $read, $h, $old) { if ($read() == $old) put_file($path, (string) json_encode($h, JSON_INVALID_UTF8_SUBSTITUTE)); }); // two members at the same moment: the first one counts
        $h = $read();
    }
    return ['leads' => $h['batch'], 'left' => count($pool) - $h['at'], 'owed' => $h['owed']];
}
/**
 * The 40 South African firms of a weekday, each with an email and a WhatsApp or cell number. They come from forty.json, which is already spread over the provinces.
 * The first look on a weekday fixes that day's 40 in forty-given.json; a weekend shows Friday's. A firm is given once, ever, and never one the desk already knows.
 */
function hunt_forty(string $want): array {
    return locked(function () use ($want) {
        $read = function (string $name) { return is_file(DATA . "/$name") ? (json_decode((string) file_get_contents(DATA . "/$name"), true) ?: []) : []; };
        $list = $read('forty.json');
        if (!$list) throw new Problem('The list of South African firms is not on the server.', 500);
        $given = $read('forty-given.json');
        $now = time() + 7200;
        $today = gmdate('Y-m-d', $now - max(0, (int) gmdate('N', $now) - 5) * 86400);
        $number = function ($p) { return substr((string) preg_replace('/\D/', '', (string) $p), -9); };
        $known = [];
        foreach ($given as $rows) foreach ($rows as $r) $known[$r['email']] = $known[$r['number']] = true;
        $st = json_decode(read_state()[1], true) ?: [];
        foreach (array_merge($st['leads'] ?? [], $st['enquiries'] ?? []) as $l) $known[strtolower((string) ($l['email'] ?? ''))] = $known[$number($l['phone'] ?? '')] = true;
        foreach ($st['never'] ?? [] as $e) $known[$e] = true;
        $asked = $read('asked.json');
        $free = array_values(array_filter($list, function ($r) use ($known, $asked) { return !isset($known[$r['email']]) && !isset($known[$r['number']]) && !isset($asked[hash('sha256', $r['email'])]); }));
        if (!isset($given[$today]) && $free) {
            $given[$today] = array_splice($free, 0, HUNT_FORTY);
            put_file(folder() . '/forty-given.json', (string) json_encode($given, JSON_UNESCAPED_UNICODE));
        }
        krsort($given);
        $day = isset($given[$want]) ? $want : $today;
        return ['day' => $day, 'days' => array_keys($given), 'rows' => $given[$day] ?? [], 'left' => count($free), 'waiting' => scout_waiting()];
    });
}
// ---- Scout: makes more leads for the daily 40 by itself ----
const SCOUT_AGAIN = 90 * 86400; // a website without a cell number is read again after three months
/** 082 123 4567, +27 82 123 4567 and 0027... all become 821234567 when it is a cell number; anything else becomes ''. */
function cell(string $p): string { $d = ltrim((string) preg_replace('/^(00)?27(?=0?\d{9}$)/', '', (string) preg_replace('/\D/', '', $p)), '0'); return preg_match('/^(6\d|7\d|8[1-4])\d{7}$/', $d) && !preg_match('/^(\d)\1+$|1234567$/', $d) ? $d : ''; }
function takes_mail(string $email): bool { $d = substr((string) strrchr($email, '@'), 1); return $d !== '' && (checkdnsrr("$d.", 'MX') || checkdnsrr("$d.", 'A')); }
/**
 * Works through raw.json, public listings of South African firms that lack an email or a cell number, or were not checked yet (add new ones at the end).
 * It reads each firm's own website, and adds the firms that have both to forty.json. Its place is kept in scout.json, so each run goes on where the last one stopped.
 */
function scout(int $seconds): array {
    $lock = fopen(folder() . '/scout.lock', 'c');
    $read = function (string $name) { return is_file(DATA . "/$name") ? (json_decode((string) file_get_contents(DATA . "/$name"), true) ?: []) : []; };
    $raw = $read('raw.json');
    $s = $read('scout.json') + ['at' => 0, 'again' => [], 'hosts' => []];
    if (!flock($lock, LOCK_EX | LOCK_NB)) return ['found' => 0, 'read' => 0, 'waiting' => count($raw) - $s['at']];
    $found = []; $done = 0;
    for ($end = time() + $seconds; time() < $end; $done++) {
        if ($s['at'] < count($raw)) $i = $s['at']++;
        elseif ($s['again'] && $s['again'][0][1] < time() - SCOUT_AGAIN) $i = array_shift($s['again'])[0];
        else break;
        $f = $raw[$i] + ['firm' => '', 'town' => '', 'province' => '', 'email' => '', 'phone' => '', 'site' => '', 'src' => ''];
        $listed = cell($f['phone']); $web = ['email' => '', 'wa' => [], 'cells' => []];
        if ($f['site'] !== '') try { $web = read_site($f['site']) + $web; } catch (Problem $e) {}
        $host = strtolower((string) preg_replace('/^www\./', '', (string) parse_url(preg_match('#^https?://#i', $f['site']) ? $f['site'] : 'https://' . $f['site'], PHP_URL_HOST)));
        $number = '';
        foreach (array_merge($web['wa'], $listed !== '' ? [$listed] : [], $web['cells']) as $n) {
            if ($n !== $listed && $host !== '') $s['hosts'][$n] = array_slice(array_unique(array_merge($s['hosts'][$n] ?? [], [$host])), 0, 3);
            if ($number === '' && count($s['hosts'][$n] ?? []) < 3) $number = $n; // on three websites it is the web designer's or a directory's
        }
        $email = strtolower($f['email'] ?: $web['email']);
        if ($number === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || !takes_mail($email)) { if ($f['site'] !== '') $s['again'][] = [$i, time()]; continue; }
        $other = (string) preg_replace('/^(00)?27/', '0', (string) preg_replace('/\D/', '', $f['phone']));
        $found[] = ['firm' => $f['firm'], 'town' => $f['town'], 'province' => $f['province'], 'email' => $email, 'number' => $number, 'sure' => in_array($number, $web['wa'], true), 'other' => $listed === '' && strlen($other) === 10 ? $other : '', 'site' => $f['site'],
            'found' => implode(' and ', array_filter([$f['src'], $number !== $listed || $f['email'] === '' ? 'their website' : '']))];
    }
    $new = locked(function () use ($found, $read) {
        $list = $read('forty.json'); $known = [];
        foreach ($list as $x) $known[$x['email']] = $known[$x['number']] = true;
        $n = 0;
        foreach ($found as $x) if (!isset($known[$x['email']]) && !isset($known[$x['number']])) { $list[] = $x; $known[$x['email']] = $known[$x['number']] = true; $n++; }
        if ($n) put_file(folder() . '/forty.json', (string) json_encode($list, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
        return $n;
    });
    if ($done) put_file(folder() . '/scout.json', (string) json_encode($s, JSON_INVALID_UTF8_SUBSTITUTE));
    flock($lock, LOCK_UN);
    return ['found' => $new, 'read' => $done, 'waiting' => count($raw) - $s['at']];
}
function scout_waiting(): int {
    $n = is_file(DATA . '/raw.json') ? count(json_decode((string) file_get_contents(DATA . '/raw.json'), true) ?: []) : 0;
    $s = is_file(DATA . '/scout.json') ? (json_decode((string) file_get_contents(DATA . '/scout.json'), true) ?: []) : [];
    return max(0, $n - ($s['at'] ?? 0));
}
/** The email and number a business shows on its own home page or contact page. */
function read_site(string $url): array {
    if (!preg_match('#^https?://#i', $url)) $url = "https://$url";
    $out = ['name' => '', 'email' => '', 'phone' => '', 'site' => $url, 'wa' => [], 'cells' => []];
    if (!may_read($url)) throw new Problem('That website asks not to be read by robots.', 403);
    [$code, $html, $at] = fetch_page($url);
    if ($code !== 200) throw new Problem('That website did not answer.', 502);
    $pages = [$html];
    $home = (string) preg_replace('/^www\./', '', strtolower((string) parse_url($at, PHP_URL_HOST)));
    if (preg_match('#href\s*=\s*["\']([^"\']*contact[^"\']*)["\']#i', $html, $m) && stripos($m[1], 'mailto:') !== 0) {
        $link = html_entity_decode($m[1]);
        if (!preg_match('#^https?://#i', $link)) $link = parse_url($at, PHP_URL_SCHEME) . (strpos($link, '//') === 0 ? ":$link" : '://' . parse_url($at, PHP_URL_HOST) . '/' . ltrim($link, './'));
        if (preg_replace('/^www\./', '', strtolower((string) parse_url($link, PHP_URL_HOST))) === $home && may_read($link)) try { [$code, $more] = fetch_page($link); if ($code === 200) $pages[] = $more; } catch (Problem $e) {}
    }
    if (preg_match('#<title[^>]*>(.*?)</title>#is', $html, $m)) $out['name'] = one_line(html_entity_decode(trim((preg_split('/\s[|\x{2013}\x{2014}-]\s/u', utf8($m[1])) ?: [''])[0]), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    $emails = []; $phones = [];
    foreach (array_reverse($pages) as $page) { // the contact page first
        $page = html_entity_decode(rawurldecode(utf8((string) preg_replace('#<(script|style)\b.*?</\1>#is', ' ', $page))), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        preg_match_all(HUNT_EMAIL, $page, $m);
        foreach ($m[0] as $e) if (!preg_match('/\.(png|jpe?g|gif|webp|svg|css|js)$|@(example|sentry|wixpress|domain|email)\.|^(you|name|your)/i', $e)) $emails[] = strtolower($e);
        preg_match_all(HUNT_PHONE, (string) preg_replace('/<[^>]+>/', ' ', str_ireplace('tel:', '> ', $page)), $m);
        $phones = array_merge($phones, $m[0]);
        preg_match_all('#(?:wa\.me/|(?:api|web)\.whatsapp\.com/send/?\?[^"\'<>\s]*?phone=|whatsapp://send/?\?[^"\'<>\s]*?phone=)\+?(\d{9,13})#i', $page, $w);
        $out['wa'] = array_merge($out['wa'], array_filter(array_map('cell', $w[1])));
        $out['cells'] = array_merge($out['cells'], array_filter(array_map('cell', $m[0])));
    }
    // An address at the firm's own domain is surely the firm's; a general one is better than one person's.
    usort($emails, function ($a, $b) use ($home) {
        $score = function ($e) use ($home) { return ($home !== '' && substr($e, -strlen("@$home")) === "@$home" ? 2 : 0) + (preg_match('/^(info|enquir|admin|office|reception|contact|mail|law)/', $e) ? 1 : 0); };
        return $score($b) <=> $score($a);
    });
    $out['email'] = $emails[0] ?? '';
    $out['phone'] = trim($phones[0] ?? '');
    return $out;
}
/** People in the firm's own three inboxes: who, how to reach them, and the start of their newest message. */
function mail_people(): array {
    $out = [];
    foreach (BOXES as $box) foreach (array_slice(mail_files($box, 'inbox'), 0, 300, true) as $id => $path) {
        if (has_flag($path, 'T')) continue;
        [$h, $body] = split_part((string) @file_get_contents($path, false, null, 0, 65536));
        [$name, $email] = person($h['from'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || substr($email, -strlen('@' . MAIL_DOMAIN)) === '@' . MAIL_DOMAIN || preg_match('/no-?reply|donotreply|mailer-daemon|postmaster|notification|newsletter|bounce/i', $email)) continue;
        if (isset($h['list-unsubscribe']) || preg_match('/bulk|list|junk/i', $h['precedence'] ?? '') || !preg_match('/^(no)?$/i', $h['auto-submitted'] ?? '') || preg_match('/\b(spf|dmarc)=fail\b/i', $h['authentication-results'] ?? '')) continue;
        $part = ['text' => '', 'html' => '', 'files' => []];
        walk($h, $body, $part);
        $text = trim((string) preg_split(OLDER, "\n" . (trim($part['text']) !== '' ? str_replace("\r\n", "\n", $part['text']) : plain($part['html'])))[0]);
        $m = summary((string) $id, $path, $h);
        $urgent = (bool) preg_match(URGENT_MAIL, $m['subject'] . "\n" . $text);
        $phone = preg_match(HUNT_PHONE, $text, $p) ? trim($p[0]) : '';
        $old = $out[$email] ?? null;
        if ($old && $old['at'] >= $m['at']) { $out[$email]['urgent'] = $old['urgent'] || $urgent; if ($old['phone'] === '') $out[$email]['phone'] = $phone; continue; }
        $out[$email] = ['name' => $name, 'email' => $email, 'phone' => $phone !== '' ? $phone : ($old['phone'] ?? ''), 'at' => $m['at'], 'text' => preg_match('/^.{0,300}/us', $text, $t) ? $t[0] : '', 'urgent' => $urgent || !empty($old['urgent'])];
    }
    return array_values($out);
}
