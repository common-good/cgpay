<?php
/**
 * Write cry.json: PHP's u\cry output for known inputs, for web/tests/unit/cry.test.ts.
 * Uses fixed throwaway TEST keys, written into the fixture itself. Never point this at real keys:
 * with xor and rot, a known plaintext and its ciphertext reveal the key.
 * Run from anywhere: php gen-cry.php [path to cgmembers-frame checkout] > cry.json
 * (default: the checkout named cg beside this repo).
 */

define('isDEV', FALSE);
$cg = $argv[1] ?? dirname(__DIR__, 5) . '/cg';
require_once "$cg/cgmembers/rcredits/bootstrap.inc";
require_once "$cg/cgmembers/rcredits/cg-util.inc";
preg_match("~const PHONE_PUNC = '(.*?)';~", file_get_contents("$cg/cgmembers/rcredits/defs.inc"), $m);
define('PHONE_PUNC', $m[1]); // defs.inc cannot load without the site's config
use CG\Util as u;

$key = fn($t, $what, $len) => u\b64encode(substr(hash('sha512', "cgpay TEST key, not secret: $t $what", TRUE), 0, $len));
// Every kind of step, scram in several places: a site's config may use any of them in any order.
$steps = ['C' => 'scram xor b64', 'H' => 'xor scram aes-256-ctr', 'P' => 'scram rot xor aes-256-ctr b64', 'S' => 'rot aes-256-ctr scram camellia-256-ofb xor'];
foreach ($steps as $t => $how) $cryHows[$t] = [$how, $key($t, 'pw', 36), $key($t, 'iv', 18)];

// V: a throwaway RSA key pair made fresh each run. Its private key goes into the fixture so the test can check node's output.
$pk = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
openssl_pkey_export($pk, $vPriv);
$vPub = u\unfmtKey(openssl_pkey_get_details($pk)['key']);
$cryHows['V'] = ['xor scram rot pp', u\b64encode($vPub), $key('V', 'iv', 18)];

$all = implode('', array_map('chr', range(0, 255)));
$ins = ['a', 'ab', 'abc', 'hello world', 'abe.one@example.com', '+14135550001', '12345', "Jos\u{e9} caf\u{e9} \u{2713}",
  'a:2:{s:3:"ssn";s:9:"123456789";s:3:"dob";i:-86400;}', str_repeat('0123456789', 13), $all];
for ($n = 4; $n <= 24; $n++) $ins[] = substr($all, 100, $n); // every rot bit offset across lengths

$cry = [];
foreach (array_keys($steps) as $t) foreach ($ins as $in) {
  $out = u\cry($t, $in);
  u\EXPECT(u\decry($t, $out) === $in, "PHP round trip failed for $t");
  $cry[] = ['type' => $t, 'in' => bin2hex($in), 'out' => bin2hex($out)];
}

$v = [];
foreach (['123456789', '0123456789012', "Jos\u{e9}", substr($all, 0, 150)] as $in) {
  $out = u\cry('V', $in);
  u\EXPECT(u\starts($out, CRYPT_FLAG . 'V') and $out !== u\cry('V', $in), 'V output must be flagged and random');
  $v[] = ['in' => bin2hex($in), 'out' => bin2hex($out)];
}
$v = ['privateKey' => $vPriv, 'samples' => $v];

$phones = ['(413) 555-1212', '413.555.1212', '1 413 555 1212', '+1 413/555-1212', '+44 20 7946 0958', '+7 495 123 45 67',
  '0135551212', '1135551212', '41355512', '12345', '+123456', '+1234567890123456', 'abc', ''];
$phone = [];
foreach ($phones as $p) $phone[] = ['in' => $p, 'out' => u\fmtPhone($p, '+n') ?: NULL];

$note = 'Made by gen-cry.php with throwaway TEST keys (below). Not real keys; regenerate rather than edit.';
echo json_encode(compact('note', 'cryHows', 'cry', 'v', 'phone'), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n";
