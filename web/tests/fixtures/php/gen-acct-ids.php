<?php
// Writes acct-ids.json: results of cgmembers' own n2a, a2n, uidRegion, Qo::uid2 (mainQid), shortName,
// fmtPhone and uniqueName, for tests/unit/acct-ids.test.ts.
// The functions are cut out of the PHP source files and run as they are, with small stubs for what they
// call (the framework is too big to load for this). Run: php gen-acct-ids.php [path/to/cgmembers-frame] > acct-ids.json
// (default: the sibling checkout ~/cg), JSON on stdout: php gen-acct-ids.php > acct-ids.json.

$cg = $argv[1] ?? dirname(__DIR__, 5) . '/cg';
$rc = "$cg/cgmembers/rcredits";

function fnSrc($file, $name) { // source of a function, found by name and brace counting
  $s = file_get_contents($file);
  if (!preg_match('/^[ \t]*(public static )?function ' . $name . '\b/m', $s, $m, PREG_OFFSET_CAPTURE)) throw new Exception("no $name in $file");
  $i = $m[0][1]; $j = strpos($s, '{', $i); $d = 0;
  for ($k = $j; $k < strlen($s); $k++) {
    if ($s[$k] == '{') $d++; elseif ($s[$k] == '}' and !--$d) break;
  }
  return preg_replace('/^\s*public static /', '', substr($s, $i, $k - $i + 1));
}
function constVal($file, $name) { // value of "const NAME = <literal>;" or define('NAME', <literal>)
  $s = file_get_contents($file);
  if (!preg_match("/(?:const $name\s*=\s*|define\('$name',\s*)('(?:[^'\\\\]|\\\\.)*'|[\d_.]+)/", $s, $m)) throw new Exception("no $name");
  return $m[1];
}
$defs = "$rc/defs.inc"; $util = "$rc/cg-util.inc"; $cgf = "$rc/cg.inc";
eval('const R_REGION_MAX = ' . constVal($defs, 'R_REGION_MAX') . '; const R_TEMP_NAME_PREFIX = ' . constVal($defs, 'R_TEMP_NAME_PREFIX')
  . '; const PHONE_PUNC = ' . constVal($defs, 'PHONE_PUNC') . '; const MAX_PHONE_DIGITS = ' . constVal($util, 'MAX_PHONE_DIGITS')
  . '; const MIN_PHONE_DIGITS = ' . constVal($util, 'MIN_PHONE_DIGITS') . ';');
function nn(&$a, $else = '') {return isset($a) ? $a : $else;}
function now() {return 1700000000;}
function test() {return FALSE;}
function just($these, $info) {return array_intersect_key($info, array_flip(explode(' ', $these)));}
function ray($s) {return explode(' ', $s);}
$TAKEN = [];

eval("namespace CG\\DB; function exists(\$table, \$where, \$subs) {global \$TAKEN; return in_array(\$subs['name'], \$TAKEN);}");
eval("namespace CG\\Util; use CG\\Util as u;
function code() {return 'rnd';}
" . fnSrc($util, 'n2a') . fnSrc($util, 'a2n') . fnSrc($util, 'shortName') . fnSrc($util, 'noPhonePunc') . fnSrc($util, 'fmtPhone'));
eval("namespace CG; use CG as r; use CG\\Util as u; use CG\\DB as db;\n" . fnSrc($cgf, 'uidRegion') . fnSrc($cgf, 'uniqueName') . fnSrc("$rc/classes/qo.class", 'uid2')
  . "\nfunction qid(\$main, \$agent = '') {return uid2(\$main, \$agent);}");

$out = ['n2a' => [], 'a2n' => [], 'region' => [], 'mainQid' => [], 'shortName' => [], 'phone' => [], 'uniqueName' => []];
foreach ([[0, -3], [1, -3], [25, -3], [26, -3], [17575, -3], [17576, -3], [123456, -3], [5, 1], [27, 2], [700, 2], [0, 4], [5, 0]] as [$n, $len])
  $out['n2a'][] = ['n' => $n, 'len' => $len, 'base' => 26, 'out' => CG\Util\n2a($n, $len)];
foreach ([[0, 1, 36], [35, 1, 36], [36, -2, 36], [255, -2, 16], [99999, -4, 36], [26, 1, 35], [34, 1, 35], [35 * 35 + 30, -2, 35], [1000000, -5, 35]] as [$n, $len, $base])
  $out['n2a'][] = ['n' => $n, 'len' => $len, 'base' => $base, 'out' => CG\Util\n2a($n, $len, $base)];
foreach (['A', 'AAA', 'ZPA', 'NEW', 'ZZZ', 'AAAA', 'BAAA'] as $s) $out['a2n'][] = ['s' => $s, 'base' => 26, 'out' => CG\Util\a2n($s)];
foreach ([['0', 36], ['Z', 36], ['10', 36], ['FF', 16], ['A1', 35], ['AO', 35], ['A0', 35], ['1', 35], ['ZZ1', 35]] as [$s, $base]) $out['a2n'][] = ['s' => $s, 'base' => $base, 'out' => CG\Util\a2n($s, $base)];

$region3 = CG\Util\a2n('NEW');
$uids = [1, 2, 26, 27, 17576, 17577, R_REGION_MAX, R_REGION_MAX + 1, 2 * R_REGION_MAX, 2 * R_REGION_MAX + 1, 1 + R_REGION_MAX * $region3, 1 + R_REGION_MAX * $region3 + CG\Util\a2n('ZPA'),
  1 + R_REGION_MAX * $region3 + CG\Util\a2n('ZPI'), 1 + R_REGION_MAX * CG\Util\a2n('ZZZ'), 1 + R_REGION_MAX * CG\Util\a2n('ZZZ') + 17575, 1 + R_REGION_MAX * 17576, 1 + R_REGION_MAX * 17576 + 5, 3 * R_REGION_MAX, 3 * R_REGION_MAX + 1, 999999999999, -1, -2, -(1 + R_REGION_MAX * $region3 + 5)];
foreach ($uids as $uid) {
  $out['region'][] = ['uid' => $uid, 'out' => CG\uidRegion($uid)];
  $q = CG\uid2($uid);
  // Qo::id(): uid = -serverUid(region) + a2n(tail), serverUid = -1 - R_REGION_MAX * a2n(region), "!" for negative uids
  $out['mainQid'][] = ['uid' => $uid, 'qid' => $q];
}

foreach (['Acme Inc.', 'Acme & Sons LLC', 'Bob\'s Cafe Co.', 'Corp. Thing Corp.', 'Zoe Unal', "Zo\u{eb} \u{dc}nal", "Jos\u{e9} Mu\u{f1}oz-Smith", "Stra\u{df}e & M\u{fc}ller GmbH", "\u{c6}gir \u{d8}stby", "\u{141}\u{f3}d\u{17a}", '  spaced   out  ', 'A.B.C. P.C. Partners LLP', 'x_y z', '123 Main', '!!!', '', '0', "\u{4e2d}\u{6587}", "Zo\u{eb} Un\u{308}al", "e\u{301}", "\u{41f}\u{440}\u{438}\u{432}\u{435}\u{442} \u{41c}\u{438}\u{440}", "\u{924}\u{93e}\u{91c}", "\u{39f}\u{394}\u{3a5}\u{3a3}\u{3a3}\u{395}\u{3a5}\u{3a3}", "\u{130}stanbul", "Smile \u{1F600}!", "\u{212b}ngstr\u{f6}m", "\u{ff21}\u{ff22}\u{ff23} 123", "x\u{2122}y\u{b2}z\u{2460}", 'Mary-Jane O\'Neil', 'tab' . "\t" . 'bed', "caf\u{e9}\ncrepe", '\\$1 $0']
  as $n) $out['shortName'][] = ['in' => $n, 'filler' => '', 'out' => CG\Util\shortName($n)];
// input that is not valid UTF-8, as hex; PHP drops the bad bytes
foreach (["bad\xffbyte", "caf\xc3", "\xe4\xb8x", "ok\xed\xa0\x80ok"] as $n) $out['shortNameBytes'][] = ['hex' => bin2hex($n), 'out' => CG\Util\shortName($n)];
foreach ([['Mary-Jane O\'Neil', ' '], ['A & B', '-'], ['a.b', '_'], ["caf\u{e9} au lait", '.']] as [$n, $f]) $out['shortName'][] = ['in' => $n, 'filler' => $f, 'out' => CG\Util\shortName($n, $f)];

foreach (['(413) 555-1234', '413-555-1234', '+1 413 555 1234', '14135551234', '413.555.1234', '1135551234', '413555123', '+44 20 7946 0958', '+7 495 123 4567', '555', '', 'abc', '413 555 1234 x5', '0123456789', '+442079460958123456'] as $p) {
  $r = CG\Util\fmtPhone($p, 'n');
  $out['phone'][] = ['in' => $p, 'out' => $r === FALSE ? FALSE : $r];
}

foreach ([
  ['Zoe Unal', [], []], ['Zoe Unal', [], ['zoeunal']], ['Zoe Unal', [], ['zoeunal', 'zoeunal2', 'zoeunal3']],
  ['', ['phone' => '(413) 555-1234'], []], ['', ['phone' => '(413) 555-1234'], ['unknown4135551234']], ['', ['phone' => 'junk'], []],
  ['', ['email' => 'a.b@example.com'], []], ['', ['phone' => '', 'email' => 'a.b@example.com'], []],
  ['', [], []], ['', [], ['unknowntemp']], ['0', ['email' => 'x@y.org'], []],
] as [$fullName, $info, $taken]) {
  $TAKEN = $taken;
  $out['uniqueName'][] = ['fullName' => $fullName, 'info' => (object) $info, 'taken' => $taken, 'now' => now(), 'out' => CG\uniqueName($fullName, $info)];
}

// Which single characters shortName keeps. For every code point c (except surrogates) in the ranges below, the shortName of
// "0<c>b" (a digit before it, so a combining mark has nothing to compose with): 'kept' lists the code point ranges for which it is not just "0b", and 'changed' maps those whose middle part is not c itself
// (lower case, NFC) to what it is, and 'unassigned' the code points PCRE's tables do not know. Ranges: planes 0 to 3 and the tag block (the rest of Unicode holds no letters, digits or marks).
$ranges = [[0, 0xD7FF], [0xE000, 0x3FFFF], [0xE0000, 0xE0FFF]];
$kept = []; $changed = []; $unassigned = []; // unassigned: code points PCRE's Unicode tables do not know yet (node may keep newer letters)
foreach ($ranges as [$a, $b]) for ($c = $a; $c <= $b; $c++) {
  $ch = mb_chr($c);
  if (preg_match('/\p{Cn}/u', $ch)) { $n = count($unassigned); if ($n and $unassigned[$n - 1][1] == $c - 1) $unassigned[$n - 1][1] = $c; else $unassigned[] = [$c, $c]; }
  $s = CG\Util\shortName('0' . $ch . 'b');
  if ($s === '0b') continue;
  $n = count($kept);
  if ($n and $kept[$n - 1][1] == $c - 1) $kept[$n - 1][1] = $c; else $kept[] = [$c, $c];
  if ($s !== '0' . $ch . 'b') $changed[dechex($c)] = bin2hex(substr($s, 1, -1));
}
$out['chars'] = ['ranges' => $ranges, 'kept' => $kept, 'changed' => $changed, 'unassigned' => $unassigned, 'pcre' => PCRE_VERSION, 'icu' => INTL_ICU_VERSION];

$out['note'] = 'made by gen-acct-ids.php from the cgmembers-frame PHP source (functions run as they are); PHP ' . PHP_VERSION;
echo json_encode($out, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n";
