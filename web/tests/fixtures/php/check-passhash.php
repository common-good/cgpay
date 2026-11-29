<?php
// Reads [{"password":..,"hash":..}, ...] on stdin, prints a JSON list of whether PHP's own
// user_check_password accepts each. Used by tests/unit/drupal-password-hash.test.ts when php is available.
// Run: php check-passhash.php [path/to/cgmembers-frame] < input.json

$cg = $argv[1] ?? getenv('CG_DIR') ?: getenv('HOME') . '/cg';
function variable_get($n, $d = NULL) {return $d;}
function drupal_random_bytes($n) {return random_bytes($n);}
require "$cg/cgmembers/includes/password.inc";
echo json_encode(array_map(fn($r) => (bool) user_check_password($r['password'], (object) ['pass' => $r['hash']]), json_decode(stream_get_contents(STDIN), true))) . "\n";
