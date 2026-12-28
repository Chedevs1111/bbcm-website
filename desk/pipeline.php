<?php
// The pipeline's agents: Finder, Inbox, Sender, Follow-up and Reporter. They follow fixed rules; there is no AI in them.
// The hosting's timer (cPanel, Cron Jobs) runs this file every 5 minutes. The leads page runs the same work when it is opened.
// A lead is marked as written to BEFORE the email leaves, so that a crash can never make us ask anyone twice.
require_once __DIR__ . '/lib.php';
require_once __DIR__ . '/leads.php';
require_once __DIR__ . '/whatsapp.php';

const PIPELINE = ['add' => true, 'ask' => false, 'follow' => false, 'report' => true, 'greet' => false, 'registry' => '']; // the same as in desk.mjs
const FOLLOW_AFTER = ['yes' => 0, 'yes2' => 4, 'yes3' => 7]; // message => days after the yes, or after the email before it
const SA_FIRM = 'South African law firm'; // only these are asked automatically
const REPORT_TO = 'enquiries@bbm.africa';
const REPORT_AT = '18:00';

/** South African time as seconds, so that gmdate shows it. */
function sa_now(): int { return ($GLOBALS['test_now'] ?? time()) + 7200; }
function is_holiday(int $t): bool {
    $y = (int) gmdate('Y', $t); $day = gmdate('Y-m-d', $t);
    $a = $y % 19; $b = intdiv($y, 100); $c = $y % 100;
    $h = (19 * $a + $b - intdiv($b, 4) - intdiv($b - intdiv($b + 8, 25) + 1, 3) + 15) % 30;
    $l = (32 + 2 * ($b % 4) + 2 * intdiv($c, 4) - $h - $c % 4) % 7;
    $n = $h + $l - 7 * intdiv($a + 11 * $h + 22 * $l, 451) + 114;
    $easter = gmmktime(0, 0, 0, intdiv($n, 31), $n % 31 + 1, $y);
    if ($day === gmdate('Y-m-d', $easter - 2 * 86400) || $day === gmdate('Y-m-d', $easter + 86400)) return true;
    foreach (['01-01', '03-21', '04-27', '05-01', '06-16', '08-09', '09-24', '12-16', '12-25', '12-26'] as $f) {
        if ($day === "$y-$f") return true;
        if (gmdate('N', $t) === '1' && gmdate('Y-m-d', $t - 86400) === "$y-$f") return true; // a Sunday holiday moves to Monday
    }
    return false;
}
/** Emails leave on working days from 08:00 to 17:00. The law forbids marketing at night, on Sundays and on public holidays. */
function sending_time(): bool { $t = sa_now(); return gmdate('N', $t) < 6 && !is_holiday($t) && gmdate('H', $t) >= 8 && gmdate('H', $t) < 17; }

// ---- The desk ----
/** Changes the saved desk the way a screen does: with its version, and again if someone else was first. $work answers null when there is nothing to save. */
function desk_change(callable $work) {
    for ($i = 0; ; $i++) {
        [$version, $text] = read_state();
        $st = json_decode($text); // objects stay objects, so that an empty {} is not saved as []
        if (!is_object($st)) return null;
        $st->pipeline = (object) ((array) ($st->pipeline ?? []) + PIPELINE);
        foreach (['leads', 'never', 'log', 'enquiries', 'chats'] as $k) $st->$k = $st->$k ?? [];
        $answer = $work($st);
        if ($answer === null) return null;
        try { save_state($version, (string) json_encode($st, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), []); return $answer; }
        catch (Problem $e) { if ($e->getCode() !== 409 || $i === 9) throw $e; }
    }
}
function note(object $st, string $who, string $what): void {
    array_unshift($st->log, (object) ['at' => gmdate('Y-m-d H:i', sa_now()), 'who' => $who, 'what' => $what]);
    $st->log = array_slice($st->log, 0, 1500);
}
function lead_name(object $l): string { return ($l->name ?? '') !== '' ? $l->name : (string) $l->email; }
/** Our list must have been checked against the National Opt-Out Registry in the last 30 days (Consumer Protection Act, 2026 regulations). */
function registry_fresh(object $st): bool { $t = strtotime(($st->pipeline->registry ?: 'x') . ' UTC'); return $t !== false && $t <= sa_now() && sa_now() - $t < 31 * 86400; }

// ---- Finder: puts the day's 40 South African firms in the pipeline ----
function finder_agent(): void {
    $day = gmdate('Y-m-d', sa_now());
    if (gmdate('N', sa_now()) > 5 || !is_file(DATA . '/forty.json')) return;
    $p = json_decode(read_state()[1])->pipeline ?? (object) [];
    if (!($p->add ?? true) || ($p->added ?? '') === $day) return;
    $rows = hunt_forty($day)['rows'];
    desk_change(function ($st) use ($rows, $day) {
        if (($st->pipeline->added ?? '') === $day) return null;
        $tail = function ($p) { return substr((string) preg_replace('/\D/', '', (string) $p), -9); };
        $known = array_flip($st->never);
        foreach ($st->never as $n) if (strpos($n, '@') === false) $known[$tail($n)] = 1;
        foreach (array_merge($st->leads, $st->enquiries) as $l) { $known[strtolower($l->email ?? '')] = 1; if ($tail($l->phone ?? '') !== '') $known[$tail($l->phone)] = 1; }
        $n = 0;
        foreach ($rows as $r) if (!isset($known[$r['email']]) && !isset($known[$r['number']]) && count($st->leads) < 2000) {
            $id = bin2hex(random_bytes(16));
            $st->leads[] = (object) ['name' => $r['firm'], 'email' => $r['email'], 'phone' => '0' . $r['number'], 'site' => $r['site'], 'place' => implode(', ', array_filter([$r['town'], $r['province']])), 'about' => SA_FIRM,
                'found' => 'the public business listing of ' . str_replace('their website', 'your website', $r['found']), 'note' => '', 'id' => $id, 'stage' => 'New', 'added' => $day, 'asked' => '', 'yes' => '', 'last' => '', 'reply' => ''];
            $n++;
        }
        $st->pipeline->added = $day;
        if ($n) note($st, 'Finder agent', "Added $n law firms to the pipeline");
        return $n;
    });
}

// ---- Inbox: puts each answer on its lead. A plain no is final; a yes is always confirmed by a person. ----
function lead_answers(string $text): string { return preg_match('/^\W*(no|nee|stop|unsubscribe|remove me)\b/i', $text) ? 'no' : ''; } // as in leads.mjs
function lead_forget(object $st, object $l): void {
    if ($l->email !== '' && !in_array($l->email, $st->never, true)) $st->never[] = $l->email;
    $to = wa_number($l->phone ?? '');
    if ($to !== '' && !in_array($to, $st->never, true)) $st->never[] = $to;
    foreach (['stage' => 'Said no', 'phone' => '', 'site' => '', 'note' => '', 'reply' => '', 'queue' => null, 'no' => gmdate('Y-m-d', sa_now())] as $k => $v) $l->$k = $v;
}
function inbox_agent(): void {
    $people = array_column(mail_people(), null, 'email');
    if ($people) desk_change(function ($st) use ($people) {
        $n = 0;
        foreach ($st->leads as $l) {
            $p = $people[$l->email] ?? null;
            if (!$p || ($l->asked ?? '') === '' || !in_array($l->stage, ['Asked', 'Said yes'], true) || $p['at'] < ($l->last ?: $l->asked) || ($l->heard ?? '') === $p['at']) continue;
            $l->heard = $p['at'];
            $n++;
            if (lead_answers($p['text']) === 'no') { lead_forget($st, $l); note($st, 'Inbox agent', lead_name($l) . ' said no. We will not write again.'); continue; }
            $l->reply = $p['text'];
            if ($l->stage === 'Asked') $l->stage = 'Replied';
            note($st, 'Inbox agent', lead_name($l) . ' replied');
        }
        return $n ?: null;
    });
}

// ---- Sender and Follow-up: one email at a time ----
function lead_fill(string $text, object $l): string {
    return str_replace(['{name}', '{town}'], [($l->name ?? '') !== '' ? $l->name : 'Sir or Madam', trim(explode(',', $l->place ?? '')[0]) ?: 'your area'], $text);
}
/** The next email that may leave, with its lead already marked. First what a member queued, then follow-ups, then new firms. */
function claim_email(object $st): ?array {
    $at = gmdate('Y-m-d H:i', sa_now()); $day = substr($at, 0, 10);
    $chat = function ($l) { return ($l->queue->via ?? '') === 'whatsapp'; };
    $may = function ($l) use ($st, $chat) { if ($chat($l)) return $l->stage === 'Said yes' && !in_array(wa_number($l->phone), $st->never, true); return in_array($l->stage, ['New', 'Said yes'], true) && ($l->email ?? '') !== '' && !in_array($l->email, $st->never, true) && ($l->stage === 'New' ? ($l->found ?? '') !== '' : preg_match('/^\d{4}-\d\d-\d\d$/', $l->yes)); };
    $leads = array_values(array_filter($st->leads, $may));
    $used = count(array_filter($st->leads, function ($l) use ($day) { return strpos($l->asked ?? '', $day) === 0 || strpos($l->last ?? '', $day) === 0; }));
    if ($used >= HUNT_DAILY) return null;
    $pick = null; $who = 'Sender agent';
    $queued = array_values(array_filter($leads, function ($l) { return !empty($l->queue); }));
    usort($queued, function ($a, $b) { return $a->queue->at <=> $b->queue->at; });
    if ($queued) $pick = [$queued[0], $queued[0]->queue->subject ?? '', $queued[0]->queue->text ?? ''];
    elseif (registry_fresh($st)) {
        $saved = (array) ($st->leadTexts ?? []);
        $words = function ($key, $l) use ($saved) { $t = $saved[$key] ?? null; return $t && trim($t->subject ?? '') !== '' && trim($t->text ?? '') !== '' ? [$l, lead_fill($t->subject, $l), lead_fill($t->text, $l)] : null; };
        if ($st->pipeline->follow) foreach ($leads as $l) {
            $step = $l->step ?? 0; $key = array_keys(FOLLOW_AFTER)[$step] ?? null;
            if ($pick || $l->stage !== 'Said yes' || $key === null || !empty($l->error) || ($step && ($l->heard ?? '') > $l->last)) continue; // they answered: a person goes on
            if (strtotime(substr($step ? $l->last : $l->yes, 0, 10) . ' UTC') + FOLLOW_AFTER[$key] * 86400 <= strtotime("$day UTC")) { $pick = $words($key, $l); $who = 'Follow-up agent'; }
        }
        if (!$pick && $st->pipeline->ask) foreach ($leads as $l) if (!$pick && $l->stage === 'New' && ($l->about ?? '') === SA_FIRM && empty($l->error)) $pick = $words('ask', $l);
    }
    if (!$pick) return null;
    [$l, $subject, $text] = $pick;
    $before = ['stage' => $l->stage, 'asked' => $l->asked, 'last' => $l->last, 'step' => $l->step ?? 0, 'queue' => $l->queue ?? null, 'wa' => $l->wa ?? ''];
    $yes = $l->stage === 'Said yes' ? $l->yes : '';
    $by = $chat($l);
    if ($by) $l->last = $l->wa = $at; elseif ($yes !== '') { $l->last = $at; $l->step = $before['step'] + 1; } else { $l->stage = 'Asked'; $l->asked = $at; }
    $l->queue = null; $l->error = '';
    note($st, $who, ($by ? 'WhatsApp to ' : ($yes !== '' ? 'Wrote to ' : 'Asked permission from ')) . lead_name($l));
    return ['id' => $l->id, 'chat' => $by ? wa_number($l->phone) : '', 'name' => lead_name($l), 'to' => $l->email, 'subject' => $subject, 'text' => $text, 'yes' => $yes, 'found' => $l->found ?? '', 'before' => $before];
}
/** Remembers for ever, as a hash, that an address was asked. Answers false if it was asked before. */
function asked_once(string $email, bool $add): bool {
    return locked(function () use ($email, $add) {
        $path = folder() . '/asked.json'; $key = hash('sha256', $email);
        $all = is_file($path) ? (json_decode((string) file_get_contents($path), true) ?: []) : [];
        if ($add && isset($all[$key])) return false;
        if ($add) $all[$key] = gmdate('Y-m-d', sa_now()); else unset($all[$key]);
        put_file($path, (string) json_encode((object) $all));
        return true;
    });
}
function sender_agent(): void {
    if (!sending_time()) return;
    $m = desk_change('claim_email');
    if (!$m) return;
    $first = $m['yes'] === '';
    if ($first && !asked_once($m['to'], true)) return; // asked long ago: it stays under Asked, and nothing leaves
    try {
        if ($m['chat'] === '' && (!filter_var($m['to'], FILTER_VALIDATE_EMAIL) || preg_match('/[,;\s]/', $m['to']))) throw new Problem('This lead has no proper email address.', 400);
        if (!allowed('hunt day ' . gmdate('Y-m-d', sa_now()), HUNT_DAILY, 86400)) throw new Problem('Today\'s limit of ' . HUNT_DAILY . ' messages is reached.', 429);
        if ($m['chat'] !== '') {
            $id = wa_template($m['chat'], 'bbm_lead_update', [$m['name']]);
            desk_change(function ($st) use ($m, $id) { foreach ($st->leads as $l) if ($l->id === $m['id']) { $l->waId = $id; return true; } return null; });
            return;
        }
        $end = "\n\n--\nBBM Legal, 083 762 7112, enquiries@" . MAIL_DOMAIN . "\n" . ($first
            ? 'Where we found your address: ' . one_line($m['found']) . '. We write once to ask. Reply NO, or do not reply, and you will get no marketing from us.'
            : "You said yes to our emails on {$m['yes']}. Reply STOP and we will not write again.");
        send_mail(['box' => 'enquiries', 'to' => $m['to'], 'subject' => $m['subject'], 'text' => rtrim($m['text']) . $end]);
    } catch (Throwable $e) {
        if ($first) asked_once($m['to'], false);
        desk_change(function ($st) use ($m, $e) {
            foreach ($st->leads as $l) if ($l->id === $m['id']) {
                foreach ($m['before'] as $k => $v) $l->$k = $v;
                if ($e->getCode() !== 429) { $l->queue = null; $l->error = $e instanceof Problem ? $e->getMessage() : 'It could not be sent.'; }
                note($st, 'Sender agent', 'Not sent to ' . lead_name($l) . ': ' . $e->getMessage());
                return true;
            }
            return null;
        });
    }
}

// ---- Reporter: what was sent and received, each weekday at 18:00 ----
/** The mails of one day in a folder: [who, subject], newest first. Our own notices do not count. */
function mails_of(string $box, string $folder, string $day): array {
    $out = [];
    foreach (mail_files($box, $folder) as $id => $path) {
        $d = gmdate('Y-m-d', (int) $id + 7200);
        if ($d < $day) break;
        if ($d > $day || has_flag($path, 'T')) continue;
        $m = summary((string) $id, $path, split_part((string) @file_get_contents($path, false, null, 0, 65536))[0]);
        if ($folder === 'inbox' && substr($m['email'], -strlen('@' . MAIL_DOMAIN)) === '@' . MAIL_DOMAIN) continue;
        $out[] = ($folder === 'sent' ? $m['to'] : ($m['name'] ?: $m['email'])) . ': ' . $m['subject'];
    }
    return $out;
}
function report_of(string $day): array {
    $st = json_decode(read_state()[1]) ?: (object) [];
    $leads = $st->leads ?? [];
    $on = function ($all, $key) use ($day) { return count(array_filter($all, function ($x) use ($key, $day) { return strpos((string) ($x->$key ?? ''), $day) === 0; })); };
    $at = function ($stage) use ($leads) { return count(array_filter($leads, function ($l) use ($stage) { return $l->stage === $stage; })); };
    $chats = function ($way) use ($st, $on) { return $on(array_filter($st->chats ?? [], function ($c) use ($way) { return $c->direction === $way && !in_array($c->status, ['failed', 'undelivered'], true); }), 'at'); };
    $sent = $got = [];
    foreach (BOXES as $box) { $sent = array_merge($sent, mails_of($box, 'sent', $day)); $got = array_merge($got, mails_of($box, 'inbox', $day)); }
    $mails = ['Emails sent' => count($sent), 'Emails received' => count($got)];
    $name = array_column(array_map(function ($e) { return ['id' => $e->id, 'name' => $e->name]; }, $st->enquiries ?? []), 'name', 'id');
    foreach ($st->chats ?? [] as $c) if (strpos($c->at, $day) === 0) { $line = 'WhatsApp: ' . ($name[$c->person] ?? 'someone'); if ($c->direction === 'in') $got[] = $line; elseif (!in_array($c->status, ['failed', 'undelivered'], true)) $sent[] = $line; }
    foreach ($leads as $l) if (strpos($l->wa ?? '', $day) === 0) $sent[] = 'WhatsApp: ' . lead_name($l);
    $new = array_filter(arrivals(), function ($a) use ($day) { return gmdate('Y-m-d', $a['at'] + 7200) === $day; });
    $cloud = array_filter($new, function ($a) { return $a['via'] === 'cloud'; }); // written while the desk was closed
    foreach ($cloud as $a) $got[] = 'WhatsApp: ' . (preg_match('/^Name: (.*)/', $a['text'], $x) ? $x[1] : 'someone');
    $web = $on(array_filter($st->enquiries ?? [], function ($e) { return $e->source === 'website'; }), 'received') + count($new) - count($cloud);
    $waiting = count(array_filter($st->chats ?? [], function ($c) { return $c->direction === 'in' && $c->status === 'waiting'; })) + count(array_filter(arrivals(), function ($a) { return $a['via'] === 'cloud'; }));
    $n = $mails + [ 'WhatsApps sent' => $chats('out') + $on($leads, 'wa'), 'WhatsApps received' => $chats('in') + count($cloud), 'Website requests' => $web,
        'Law firms asked' => $on($leads, 'asked'), 'Follow-ups sent' => $on($leads, 'last'), 'Law firms that replied' => $on($leads, 'heard'), 'Said yes' => $on($leads, 'yes'), 'Said no' => $on($leads, 'no'),
        'Replies waiting for you' => $at('Replied') + $waiting, 'New firms ready' => $at('New')];
    $left = is_file(DATA . '/forty.json') ? hunt_forty('')['left'] : PHP_INT_MAX;
    $lines = [];
    foreach ($n as $k => $v) $lines[] = ($k === 'Law firms asked' ? "\n" : ($k === 'Replies waiting for you' ? "\n" : '')) . "$k: $v";
    $short = "BBM Legal daily report\n" . gmdate('l j F Y', strtotime("$day UTC")) . "\n\n" . implode("\n", $lines) . ($left < 10 * HUNT_FORTY ? "\n\nNew leads are left for " . intdiv($left, HUNT_FORTY) . ' more weekdays. Please add firms to the list.' : '');
    $list = function ($title, $rows) { return $rows ? "\n\n$title\n- " . implode("\n- ", array_slice($rows, 0, 60)) . (count($rows) > 60 ? "\n- and " . (count($rows) - 60) . ' more' : '') : ''; };
    return ['day' => $day, 'numbers' => $n, 'short' => $short, 'full' => $short . $list('SENT', $sent) . $list('RECEIVED', $got) . "\n\nThe desk: https://bbm.africa/desk/"];
}
/** Sends the numbers with the approved message bbm_daily_report. No names go along. */
function whatsapp_report(array $report): void {
    $n = $report['numbers'];
    wa_template(wa_link()['to'] ?? '', 'bbm_daily_report', [gmdate('l j F Y', strtotime($report['day'] . ' UTC')), $n['Emails sent'], $n['Emails received'], $n['WhatsApps sent'], $n['WhatsApps received'], $n['Law firms asked'], $n['Law firms that replied'], $n['Said yes'], $n['Replies waiting for you']]);
}
function reports(): array { return is_file(DATA . '/reports.json') ? (json_decode((string) file_get_contents(DATA . '/reports.json'), true) ?: []) : []; }
function reporter_agent(): void {
    $day = gmdate('Y-m-d', sa_now());
    if (gmdate('N', sa_now()) > 5 || gmdate('H:i', sa_now()) < REPORT_AT || isset(reports()[$day]) || !((json_decode(read_state()[1])->pipeline->report ?? true))) return;
    $r = report_of($day);
    $keep = function (array $how) use ($r, $day) { locked(function () use ($r, $day, $how) { $all = [$day => ['short' => $r['short'], 'full' => $r['full']] + $how] + reports(); krsort($all); put_file(folder() . '/reports.json', (string) json_encode(array_slice($all, 0, 30, true), JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE)); }); };
    $how = ['email' => 'not sent', 'whatsapp' => 'not connected'];
    $keep($how); // first, so that it can never go out twice
    [$to, $subject, $headers, $body] = compose(['box' => 'enquiries', 'to' => REPORT_TO, 'subject' => 'BBM Legal daily report, ' . gmdate('j F Y', sa_now()), 'text' => $r['full']]);
    if (mail($to, $subject, $body, $headers, '-fenquiries@' . MAIL_DOMAIN)) $how['email'] = 'sent';
    if (wa_link()) try { whatsapp_report($r); $how['whatsapp'] = 'sent'; } catch (Problem $e) { $how['whatsapp'] = $e->getMessage(); }
    $keep($how);
}

// ---- All together ----
function run_agents(bool $timer): void {
    $lock = fopen(folder() . '/agents.lock', 'c');
    if (!flock($lock, LOCK_EX | LOCK_NB)) return; // a run is already busy
    $wrong = [];
    foreach (['Finder' => 'finder_agent', 'Inbox' => 'inbox_agent', 'Sender' => 'sender_agent', 'Reporter' => 'reporter_agent'] as $name => $work) try { $work(); } catch (Throwable $e) {
        $wrong[] = "$name agent: " . ($e instanceof Problem ? $e->getMessage() : 'something went wrong');
        error_log("BBM $name agent: " . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    }
    $old = agents_seen();
    put_file(folder() . '/agents.json', (string) json_encode(['timer' => $timer ? gmdate('Y-m-d H:i', sa_now()) : $old['timer'], 'wrong' => $wrong]));
    flock($lock, LOCK_UN);
}
function agents_seen(): array { return (is_file(DATA . '/agents.json') ? (json_decode((string) file_get_contents(DATA . '/agents.json'), true) ?: []) : []) + ['timer' => '', 'wrong' => []]; }
function agents_status(): array { return agents_seen() + ['open' => sending_time(), 'today' => report_of(gmdate('Y-m-d', sa_now()))['short'], 'reports' => reports(), 'wa' => wa_status()]; }

if (PHP_SAPI !== 'embed' && !isset($_SERVER['REMOTE_ADDR']) && realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === __FILE__) {
    run_agents(true);
    try { scout(60); } catch (Throwable $e) { error_log('BBM Scout agent: ' . $e->getMessage()); }
}
