<?php
// Writes passhash.json: Drupal $S$ hashes made by cgmembers' own includes/password.inc, for
// tests/unit/drupal-password.test.ts. The passwords are throwaway test values.
// Run: php gen-passhash.php [path/to/cgmembers-frame] > passhash.json   (default: the sibling checkout ~/cg)

$cg = $argv[1] ?? dirname(__DIR__, 5) . '/cg';
function variable_get($n, $d = NULL) {return $d;}
function drupal_random_bytes($n) {static $i = 0; return substr(hash('sha256', 'passhash fixture ' . $i++, TRUE), 0, $n);} // fixed salts: reruns give the same file
require "$cg/cgmembers/includes/password.inc";

$itoa = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
$rows = [];
foreach ([
  ['k', 15, 'abcdefgh'], ['k', 15, '.../ZZzz'], ['', 15, 'AAAAAAAA'], ['correct horse', 7, 'saltsalt'], ['correct horse', 12, 'saltsalt'],
  ["p\u{e4}ssw\u{f6}rd \u{1F600}", 15, 'uni code'], ['quote"s;and\\back', 10, 'q1w2e3r4'], [str_repeat('x', 512), 8, 'maxlen00'],
] as [$pw, $log2, $salt]) {
  $setting = '$S$' . $itoa[$log2] . $salt;
  $rows[] = ['password' => $pw, 'setting' => $setting, 'hash' => _password_crypt('sha512', $pw, $setting)];
}
$over = _password_crypt('sha512', str_repeat('x', 513), '$S$Dabcdefgh');
if ($over !== FALSE) throw new Exception('513 bytes should be refused');

// the real entry point (its salt comes from the stub above): node must accept these
$real = [];
foreach (['k', "caf\u{e9} 123", 'another throwaway'] as $pw) $real[] = ['password' => $pw, 'hash' => user_hash_password($pw)];
foreach ($real as $r) if (!user_check_password($r['password'], (object) ['pass' => $r['hash']])) throw new Exception('PHP rejects its own hash');

echo json_encode(['note' => 'made by gen-passhash.php with includes/password.inc, PHP ' . PHP_VERSION, 'fixed' => $rows, 'random' => $real], JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n";
