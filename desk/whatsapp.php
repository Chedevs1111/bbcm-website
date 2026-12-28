<?php
// WhatsApp through Meta's own service (Cloud API): sends, receives, and answers a first message when the Receptionist is on.
// The keys are in ~/bbm-desk/whatsapp.json, outside the web folder, and are never sent to a screen.
// Meta's rules: free words only within 24 hours of the person's own message; after that only a message Meta approved.
require_once __DIR__ . '/lib.php';

const WA_DAY = 86400;
/** The messages Meta must approve: category, words, examples. whatsapp.mjs shows the same follow-up words. */
const WA_TEMPLATES = [
    'bbm_daily_report' => ['UTILITY', "BBM Legal daily report for {{1}}.\n\nEmails sent: {{2}}\nEmails received: {{3}}\nWhatsApps sent: {{4}}\nWhatsApps received: {{5}}\nLaw firms asked: {{6}}\nLaw firms that replied: {{7}}\nSaid yes: {{8}}\nReplies waiting for you: {{9}}\n\nOpen the desk for the full list.", ['Monday 4 January 2027', '12', '5', '8', '6', '10', '3', '2', '4']],
    'bbm_follow_up' => ['UTILITY', 'Good day {{1}}, this is BBM Legal. You contacted us about a matter. Would you still like us to help? Please reply to this message.', ['Thandi']],
    'bbm_lead_update' => ['MARKETING', 'Good day {{1}}, this is BBM Legal. You agreed to hear from us. We arrange mediation for attorneys and their clients, by video or phone. Would a short call suit you this week? Reply with a day and time, or book at https://bbm.africa/booking.html. Reply STOP and we will not write again.', ['Example Attorneys']],
];
function wa_words(string $name, array $values): string { $t = WA_TEMPLATES[$name][1]; foreach ($values as $i => $v) $t = str_replace('{{' . ($i + 1) . '}}', (string) $v, $t); return $t; }

function wa_number(string $phone): string { return (string) preg_replace('/^0(?=[1-9])/', '27', (string) preg_replace('/\D/', '', $phone)); }
function wa_link(): array { return is_file(DATA . '/whatsapp.json') ? (json_decode((string) file_get_contents(DATA . '/whatsapp.json'), true) ?: []) : []; }
/** One call to Meta. Its own words come back when it refuses. */
function wa_meta(string $path, ?array $body = null, ?array $link = null): array {
    $w = $link ?? wa_link();
    if (!$w) throw new Problem('WhatsApp is not connected.', 400);
    $c = curl_init(($GLOBALS['test_meta'] ?? 'https://graph.facebook.com') . '/v27.0/' . $path);
    $o = [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $w['token']]];
    if ($body !== null) $o += [CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode($body ?: (object) [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)];
    curl_setopt_array($c, $o);
    $answer = json_decode((string) curl_exec($c), true);
    curl_close($c);
    if (!is_array($answer) || isset($answer['error'])) throw new Problem('WhatsApp did not take it: ' . substr(one_line((string) ($answer['error']['error_user_msg'] ?? $answer['error']['message'] ?? 'no answer')), 0, 250), 502);
    return $answer;
}
/** Answers the id that Meta gave the message. */
function wa_post(string $to, array $message): string {
    $id = wa_meta(wa_link()['number'] . '/messages', ['messaging_product' => 'whatsapp', 'recipient_type' => 'individual', 'to' => $to] + $message)['messages'][0]['id'] ?? '';
    if ($id === '') throw new Problem('WhatsApp did not take it.', 502);
    return $id;
}
function wa_text(string $to, string $text): string { return wa_post($to, ['type' => 'text', 'text' => ['body' => $text]]); }
function wa_template(string $to, string $name, array $values): string {
    if (!wa_link()) throw new Problem('WhatsApp is not connected.', 400);
    return wa_post($to, ['type' => 'template', 'template' => ['name' => $name, 'language' => ['code' => 'en'],
        'components' => [['type' => 'body', 'parameters' => array_map(function ($v) { $v = one_line((string) $v); return ['type' => 'text', 'text' => $v === '' ? '-' : $v]; }, $values)]]]]);
}

/** Who wrote in the last 24 hours, and which messages were already taken in: Meta may deliver one twice. */
function wa_seen(): array { return (is_file(DATA . '/wa-seen.json') ? (json_decode((string) file_get_contents(DATA . '/wa-seen.json'), true) ?: []) : []) + ['from' => [], 'ids' => []]; }
function wa_is_open(string $number): bool { return (wa_seen()['from'][$number] ?? 0) > time() - WA_DAY; }
function wa_status(): array {
    $w = wa_link();
    return ['on' => (bool) $w, 'to' => $w ? substr($w['to'], -4) : '', 'from' => $w['shown'] ?? '', 'verify' => $w['verify'] ?? '', 'heard' => ($last = max([0, ...array_values(wa_seen()['from'])])) ? gmdate('Y-m-d H:i', $last + 7200) : '',
        'open' => array_map('strval', array_keys(array_filter(wa_seen()['from'], function ($t) { return $t > time() - WA_DAY; })))];
}
/** A member pressed send. Within 24 hours their own words go; later only the approved follow-up, which the screen showed. */
function wa_send(array $d): array {
    $to = wa_number((string) ($d['to'] ?? '')); $text = trim((string) ($d['text'] ?? ''));
    if (!preg_match('/^\d{10,15}$/', $to)) throw new Problem('That is not a WhatsApp number.', 400);
    if (!empty($d['fixed'])) {
        if (in_array($to, json_decode(read_state()[1], true)['never'] ?? [], true)) throw new Problem('This person asked us not to write.', 400);
        $name = one_line((string) ($d['name'] ?? '')) ?: 'Sir or Madam';
        return ['id' => wa_template($to, 'bbm_follow_up', [$name]), 'text' => wa_words('bbm_follow_up', [$name])];
    }
    if ($text === '' || strlen($text) > 4000) throw new Problem('Write the reply first, up to 4,000 letters.', 400);
    if (!wa_is_open($to)) throw new Problem('More than 24 hours passed since their last message. Open this page again to send the fixed message.', 409);
    return ['id' => wa_text($to, $text), 'text' => $text];
}

// ---- Receiving ----
/** Meta checks this address once, when it is typed in at Meta. */
function wa_verify(array $q): string {
    $w = wa_link();
    if (!$w || ($q['hub_mode'] ?? '') !== 'subscribe' || !hash_equals($w['verify'], (string) ($q['hub_verify_token'] ?? ''))) throw new Problem('Not allowed.', 403);
    return (string) preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($q['hub_challenge'] ?? ''));
}
function wa_receive(string $raw, string $signature): void {
    $w = wa_link();
    if (!$w || !hash_equals('sha256=' . hash_hmac('sha256', $raw, $w['secret']), $signature)) throw new Problem('Not allowed.', 403);
    foreach (json_decode($raw, true)['entry'] ?? [] as $entry) foreach ($entry['changes'] ?? [] as $change) {
        $v = $change['value'] ?? [];
        if (($v['metadata']['phone_number_id'] ?? '') !== $w['number']) continue;
        $names = [];
        foreach ($v['contacts'] ?? [] as $c) $names[$c['wa_id'] ?? ''] = $c['profile']['name'] ?? '';
        foreach ($v['messages'] ?? [] as $m) wa_take($m, (string) ($names[$m['from'] ?? ''] ?? ''));
        foreach ($v['statuses'] ?? [] as $s) if (($s['status'] ?? '') === 'failed') wa_failed((string) $s['id'], one_line((string) ($s['errors'][0]['title'] ?? 'It was not delivered.')));
    }
}
function wa_take(array $m, string $name): void {
    $from = (string) ($m['from'] ?? ''); $id = (string) ($m['id'] ?? '');
    if (!preg_match('/^\d{8,15}$/', $from) || $id === '' || ($m['type'] ?? '') === 'reaction') return;
    $new = locked(function () use ($from, $id) { // true for a first message in 24 hours, null for one we have
        $seen = wa_seen();
        if (isset($seen['ids'][$id])) return null;
        $first = ($seen['from'][$from] ?? 0) < time() - WA_DAY;
        $recent = function ($t) { return $t > time() - 3 * WA_DAY; };
        $seen['from'] = array_filter($seen['from'], $recent); $seen['ids'] = array_filter($seen['ids'], $recent);
        $seen['from'][$from] = $seen['ids'][$id] = time();
        put_file(folder() . '/wa-seen.json', (string) json_encode(['from' => (object) $seen['from'], 'ids' => (object) $seen['ids']]));
        return $first;
    });
    if ($new === null) return;
    try { wa_keep($m, $from, $id, $name, $new); } catch (Throwable $e) { // Meta tries again later, so it must count as new then
        locked(function () use ($id) { $seen = wa_seen(); unset($seen['ids'][$id]); put_file(folder() . '/wa-seen.json', (string) json_encode(['from' => (object) $seen['from'], 'ids' => (object) $seen['ids']])); });
        throw $e;
    }
}
function wa_keep(array $m, string $from, string $id, string $name, bool $new): void {
    $text = trim(utf8((string) ($m['text']['body'] ?? $m['button']['text'] ?? $m['interactive']['button_reply']['title'] ?? $m[$m['type'] ?? '']['caption'] ?? '')));
    if (($m['type'] ?? '') !== 'text' && !isset($m['button']) && !isset($m['interactive'])) $text = trim("[They sent: {$m['type']}. The desk cannot show it, so please ask them to email it.]\n$text");
    $lead = wa_lead_answered($from, $text);
    if ($lead === 'no') return; // a no is final: nothing more is written, not even a greeting
    $auto = '';
    $st = json_decode(read_state()[1], true) ?: [];
    if ($new && $lead === '' && !empty($st['pipeline']['greet'])) {
        $auto = preg_match(URGENT_CHAT, $text) ? 'safety' : 'greeting';
        $words = $auto === 'greeting' && !empty($st['texts']['greeting']) ? $st['texts']['greeting'] : ($st['pipeline'][$auto] ?? '');
        try { wa_text($from, $words); } catch (Throwable $e) { $auto = ''; error_log('BBM Receptionist: ' . $e->getMessage()); }
    }
    // The same waiting room as requests from the website: the desk takes it in when it is next opened.
    put_file(folder('arrivals') . '/' . time() . '-' . substr(hash('sha256', $id), 0, 12) . '.txt', "cloud\nName: " . (substr(one_line(utf8($name)), 0, 80) ?: 'WhatsApp ' . substr($from, -4)) . "\nWhatsApp: +$from\nAuto: $auto\n\n" . substr($text, 0, 4000));
}
/** A law firm on the pipeline answered by WhatsApp. Answers 'no', 'yes' for any other answer, or '' for someone else. */
function wa_lead_answered(string $from, string $text): string {
    return (string) desk_change(function ($st) use ($from, $text) {
        foreach ($st->leads as $l) if (wa_number($l->phone ?? '') === $from && ($l->asked ?? '') !== '') {
            $l->heard = gmdate('Y-m-d H:i', sa_now());
            if (lead_answers($text) === 'no') { note($st, 'Inbox agent', lead_name($l) . ' said no by WhatsApp. We will not write again.'); lead_forget($st, $l); return 'no'; }
            $l->reply = $text;
            if ($l->stage === 'Asked') $l->stage = 'Replied';
            note($st, 'Inbox agent', lead_name($l) . ' replied by WhatsApp');
            return 'yes';
        }
        return null;
    });
}
function wa_failed(string $id, string $why): void {
    desk_change(function ($st) use ($id, $why) {
        foreach ($st->chats as $c) if (($c->wa ?? '') === $id) { $c->status = 'failed'; $c->error = $why; note($st, 'WhatsApp agent', "A WhatsApp was not delivered: $why"); return true; }
        foreach ($st->leads as $l) if (($l->waId ?? '') === $id) { $l->error = "WhatsApp: $why"; note($st, 'WhatsApp agent', 'Not delivered to ' . lead_name($l) . ": $why"); return true; }
        return null;
    });
}

// ---- Connecting ----
/** Connects or disconnects, sets up the messages, or tests the report. */
function whatsapp_set(array $d): void {
    if (!empty($d['off'])) { @unlink(DATA . '/whatsapp.json'); return; }
    if (!empty($d['test'])) { whatsapp_report(report_of(gmdate('Y-m-d', sa_now()))); return; }
    if (!empty($d['approved'])) return;
    $w = ['to' => wa_number((string) ($d['to'] ?? ''))];
    foreach (['number', 'account', 'token', 'secret'] as $k) $w[$k] = trim((string) ($d[$k] ?? ''));
    if (!preg_match('/^\d{10,15}$/', $w['to'])) throw new Problem('Type the WhatsApp number that must get the report.', 400);
    if (!preg_match('/^\d{8,25}$/', $w['number'])) throw new Problem('The phone number ID is a long number from Meta, not the phone number itself.', 400);
    if (!preg_match('/^\d{8,25}$/', $w['account'])) throw new Problem('The WhatsApp Business account ID is a long number from Meta.', 400);
    if (!preg_match('/^[A-Za-z0-9_-]{40,600}$/', $w['token'])) throw new Problem('That is not a full access token.', 400);
    if (!preg_match('/^[a-f0-9]{32}$/', $w['secret'])) throw new Problem('The app secret has 32 letters and numbers. It is under App settings, Basic.', 400);
    $w['shown'] = one_line((string) (wa_meta($w['number'] . '?fields=display_phone_number', null, $w)['display_phone_number'] ?? '')); // Meta refuses a wrong key here
    $w['verify'] = bin2hex(random_bytes(16));
    wa_meta($w['account'] . '/subscribed_apps', [], $w);
    $have = array_column(wa_meta($w['account'] . '/message_templates?fields=name,status&limit=200', null, $w)['data'] ?? [], 'name');
    foreach (WA_TEMPLATES as $name => [$category, $text, $example]) if (!in_array($name, $have, true))
        wa_meta($w['account'] . '/message_templates', ['name' => $name, 'language' => 'en', 'category' => $category, 'components' => [['type' => 'BODY', 'text' => $text, 'example' => ['body_text' => [$example]]]]], $w);
    put_file(folder() . '/whatsapp.json', (string) json_encode($w));
}
/** What Meta says about our three messages: APPROVED, PENDING or REJECTED. */
function wa_approved(): array {
    return array_intersect_key(array_column(wa_meta(wa_link()['account'] . '/message_templates?fields=name,status&limit=200')['data'] ?? [], 'status', 'name'), WA_TEMPLATES);
}

// ---- Law firms on the pipeline, by hand ----
/** A member is about to press send in their own WhatsApp. The same rules as for email are checked and noted first. */
function wa_hand(string $id): void {
    if (!sending_time()) throw new Problem('Messages to law firms go out on working days from 08:00 to 17:00.', 400);
    $find = function ($st) use ($id) { foreach ($st->leads as $l) if ($l->id === $id) return $l; throw new Problem('That lead is no longer here.', 404); };
    $l = $find(json_decode(read_state()[1])); $to = wa_number($l->phone ?? ''); $first = $l->stage === 'New';
    $may = function ($st, $l) use ($to) { return in_array($l->stage, ['New', 'Said yes'], true) && empty($l->queue) && !in_array($to, $st->never, true) && !in_array($l->email ?: '-', $st->never, true) && ($l->stage !== 'New' || ($l->found ?? '') !== ''); };
    if (!preg_match('/^\d{10,15}$/', $to)) throw new Problem('This lead has no proper WhatsApp number.', 400);
    if (!$may(json_decode(read_state()[1]), $l)) throw new Problem('We may only write once to ask, and again after a yes.', 400);
    if ($first && ($l->email ?? '') !== '' && !asked_once($l->email, true)) throw new Problem('This firm was asked before.', 400);
    if ($first && !asked_once($to, true)) throw new Problem('This number was asked before.', 400);
    try {
        if (!allowed('hunt day ' . gmdate('Y-m-d', sa_now()), HUNT_DAILY, 86400)) throw new Problem('Today\'s limit of ' . HUNT_DAILY . ' messages is reached.', 429);
        desk_change(function ($st) use ($find, $may, $first) {
            $l = $find($st); $at = gmdate('Y-m-d H:i', sa_now());
            if (!$may($st, $l)) throw new Problem('Someone else just wrote to this firm.', 409);
            $l->wa = $at; $l->error = '';
            if ($first) { $l->stage = 'Asked'; $l->asked = $at; } else $l->last = $at;
            note($st, 'WhatsApp agent', ($first ? 'Asked permission by WhatsApp from ' : 'WhatsApp to ') . lead_name($l));
            return true;
        });
    } catch (Throwable $e) { if ($first) { asked_once($to, false); if (($l->email ?? '') !== '') asked_once($l->email, false); } throw $e; }
}
