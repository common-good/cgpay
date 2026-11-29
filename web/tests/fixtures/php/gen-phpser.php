<?php
// Writes phpser.json: values serialized by PHP's own serialize(), for tests/unit/phpser.test.ts.
// Run: php gen-phpser.php > phpser.json   (plain PHP, no cgmembers code needed)
// Case fields: name, ser (PHP's output), value (json_encode of the PHP value), and optionally
//   float: the value is a PHP float with an integral value (JSON loses that), so node writes a PhpFloat
//   special: NAN, INF or -INF (no JSON form)    bigint: an int outside +-2^53 as a string
//   oneWay: node can read ser but writes it differently (JS reorders integer-like object keys)

$cases = [
  ['null', null],
  ['true', true],
  ['false', false],
  ['int zero', 0],
  ['int negative', -5],
  ['int', 42],
  ['int safe max', 9007199254740991],
  ['int 64-bit max', PHP_INT_MAX, 'bigint' => (string) PHP_INT_MAX],
  ['int 64-bit min', PHP_INT_MIN, 'bigint' => (string) PHP_INT_MIN],
  ['float 0.1', 0.1],
  ['float 1.5', 1.5],
  ['float negative', -2.25],
  ['float long', 0.30000000000000004],
  ['float 3.14159', 3.14159],
  ['float integral', 100.0, 'float' => true],
  ['float negative zero', -0.0, 'float' => true],
  ['float 1e-4', 0.0001],
  ['float 1.5e-5', 1.5e-5],
  ['float 1e-5', 1.0E-5],
  ['float 1e16 integral', 1.0E+16, 'float' => true],
  ['float 1e17 integral', 1.0E+17, 'float' => true],
  ['float 1e25', 1.0E+25, 'float' => true],
  ['float 1.2345678901234568e17', 1.2345678901234568E+17, 'float' => true],
  ['float 1.5e300', 1.5E+300],
  ['float 1e-300', 1.0E-300],
  ['float NAN', NAN, 'special' => 'NAN'],
  ['float INF', INF, 'special' => 'INF'],
  ['float -INF', -INF, 'special' => '-INF'],
  ['string empty', ''],
  ['string ascii', 'abc'],
  ['string accent', "caf\u{e9}"],
  ['string cjk', "\u{4e2d}\u{6587}"],
  ['string emoji', "x\u{1F600}y"],
  ['string quotes and syntax', 'a"b;s:1:"x";}'],
  ['string newline and tab', "line1\nline2\ttab"],
  ['string number-like', '12'],
  ['array empty', []],
  ['list ints', [1, 2, 3]],
  ['list mixed', [1, 'two', null, true, 4.5, ['x']]],
  ['assoc', ['task' => 'person', 'stepsLeft' => ['signup', 'agree', 'contact'], 'legalName' => "Zo\u{eb} \u{dc}nal"]],
  ['assoc nested', ['a' => ['b' => ['c' => ['d' => 1]]], 'e' => []]],
  ['assoc int-like string keys', ['5' => 'five', '12' => 'twelve']],
  ['assoc non-sequential int keys', [3 => 'a', 7 => 'b']],
  ['list starting at 1', [1 => 'a', 2 => 'b']],
  ['assoc key zero-padded stays string', ['007' => 'bond', '-0' => 'z']],
  ['assoc negative int key', [-3 => 'neg', -1 => 'one']],
  ['assoc mixed key order', ['a' => 1, 0 => 2], 'oneWay' => true],
  ['assoc empty-string key', ['' => 'blank']],
  ['assoc proto key', json_decode('{"__proto__":"p","x":1}', true)],
  ['secure-like', ['ssn' => '123-45-6789', 'dob' => 631152000, 'fid' => ['type' => 'ssn', 'last4' => '6789'], 'answer' => "caf\u{e9}", 'flags' => [true, false, null]]],
];

$out = [];
foreach ($cases as $c) {
  [$name, $v] = $c;
  $ser = serialize($v);
  $back = unserialize($ser);
  if (is_float($v) && is_nan($v) ? !is_nan($back) : $back !== $v) throw new Exception("PHP does not round trip: $name");
  $row = ['name' => $name, 'ser' => $ser, 'value' => (is_float($v) && !is_finite($v)) ? null : $v];
  foreach (['float', 'special', 'bigint', 'oneWay'] as $k) if (isset($c[$k])) $row[$k] = $c[$k];
  if (isset($row['bigint'])) $row['value'] = null;
  $out[] = $row;
}
echo json_encode(['note' => 'made by gen-phpser.php with PHP ' . PHP_VERSION . ': serialize() of the listed values', 'cases' => $out], JSON_PRESERVE_ZERO_FRACTION | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n";
