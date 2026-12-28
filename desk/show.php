<?php
// The members' presentations and guides. They lie outside the web folder, in ~/bbm-desk/show/, and open only for a signed-in member.
require __DIR__ . '/lib.php';
const KINDS = ['html' => 'text/html; charset=utf-8', 'css' => 'text/css', 'js' => 'text/javascript', 'webp' => 'image/webp', 'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
ini_set('display_errors', '0');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex');
$file = ltrim((string) ($_SERVER['PATH_INFO'] ?? ''), '/');
$ok = preg_match('/^[a-z0-9-]+\.(html|css|js|webp|xlsx)$/i', $file, $m) === 1;
open_session();
$in = signed_in();
if ($in) $_SESSION['at'] = time();
session_write_close();
if (!$in) {
    if ($ok && $m[1] === 'html') header("Location: /desk/?to=$file", true, 302);
    else http_response_code(401);
    exit;
}
if (!$ok || !is_file(DATA . "/show/$file")) { http_response_code(404); exit('There is no such page.'); }
header('Content-Type: ' . KINDS[strtolower($m[1])]);
readfile(DATA . "/show/$file");
