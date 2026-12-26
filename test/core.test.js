'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../core.js');

const sample = [
  { name: 'ink', hex: '#173c3c' },
  { name: 'Paper_2', hex: '#f8f2de' },
  { name: 'spot-50', hex: '#ee7043' },
];

test('relative luminance includes the low-intensity linear branch', () => {
  assert.equal(T.luminance('#000000'), 0);
  assert.equal(T.luminance('#ffffff'), 1);
  assert.equal(T.luminance('#ff0000'), 0.2126);
  assert.ok(Math.abs(T.luminance('#0a0a0a') - 10 / 255 / 12.92) < 1e-14);
  assert.ok(Math.abs(T.luminance('#0b0b0b') - 0.003346535763899161) < 1e-14);
  assert.equal(T.contrast('#000000', '#ffffff'), 21);
  assert.equal(T.contrast('#999999', '#999999'), 1);
  assert.equal(T.contrast('#ff0000', '#345678'), T.contrast('#345678', '#ff0000'));
});

test('pass/fail uses the full ratio; labels never round up to passing', () => {
  assert.equal(T.display(4.4999), '4.49');
  assert.deepEqual([2.999, 3, 4.4999, 4.5, 6.999, 7].map(T.grade), [
    'low',
    'large',
    'large',
    'aa',
    'aa',
    'aaa',
  ]);
  assert.equal(T.grade(T.contrast('#777777', '#ffffff')), 'large');
  assert.equal(T.grade(T.contrast('#767676', '#ffffff')), 'aa');
});

test('repairs meet body AA on both light and dark backgrounds', () => {
  assert.equal(T.suggest('#173c3c', '#f8f2de'), null);
  assert.equal(T.suggest('#ee7043', '#f8f2de'), '#b15332');
  for (let i = 0; i < 256; i++) {
    const gray = '#' + i.toString(16).padStart(2, '0').repeat(3);
    for (const fg of [gray, '#0068ba', '#eeeecc', '#af0057']) {
      const result = T.suggest(fg, gray);
      if (T.contrast(fg, gray) >= 4.5) assert.equal(result, null);
      else assert.ok(T.contrast(result, gray) >= 4.5);
    }
  }
});

test('CSS and DTCG exports round-trip all byte values and case-sensitive names', () => {
  for (let n = 0; n < 256; n++) {
    const colors = [...sample, { name: 'Ink', hex: '#00' + n.toString(16).padStart(2, '0') + 'ff' }];
    for (const format of ['css', 'json']) {
      assert.deepEqual(T.parse(T.serialize(colors, format)), colors);
    }
  }
  const data = JSON.parse(T.serialize(sample, 'json'));
  assert.deepEqual(data.ink, {
    $type: 'color',
    $value: { colorSpace: 'srgb', components: [23 / 255, 60 / 255, 60 / 255], hex: '#173c3c' },
  });
});

test('CSS accepts uppercase hex, whitespace, and an optional last semicolon', () => {
  assert.deepEqual(T.parse('\uFEFF :root{ --ink:#173C3C;\n --Paper_2 : #F8F2DE }'), sample.slice(0, 2));
  for (const text of [
    ':root{--a:#123456;--b:#000}',
    ':root{--a:#123456;--b:#abcdef} body{}',
    ':root{--a:#123456;--b:var(--a)}',
    ':root{--a:#123456;--b:#FFFFFF99}',
  ]) {
    assert.throws(() => T.parse(text), /css/);
  }
});

test('DTCG root type, explicit opacity, and 8-bit quantization', () => {
  const token = { $value: { colorSpace: 'srgb', components: [1, 0.5, 0], alpha: 1 } };
  assert.deepEqual(T.parse(JSON.stringify({ $type: 'color', a: token, b: token })), [
    { name: 'a', hex: '#ff8000' },
    { name: 'b', hex: '#ff8000' },
  ]);
});

test('no silent loss of aliases, unsupported spaces, metadata or conflicting values', () => {
  const data = JSON.parse(T.serialize(sample, 'json'));
  for (const value of [
    { alpha: 0.5 },
    { components: [1, 2, 3] },
    { components: [0, 0] },
    { components: [0, null, 0] },
    { colorSpace: 'display-p3' },
    { hex: '#fff000' },
    { tag: 'flag' },
  ]) {
    assert.throws(() =>
      T.parse(JSON.stringify({ ...data, ink: { $type: 'color', $value: { ...data.ink.$value, ...value } } }))
    );
  }
  for (const ink of [null, { $value: '{Paper_2}' }, { group: data }, { ...data.ink, $description: 'body' }]) {
    assert.throws(() => T.parse(JSON.stringify({ ...data, ink })), /json/);
  }
  assert.throws(() => T.parse('{"a":1,"\\u0061":2}'), /duplicate/);
  assert.throws(() => T.parse('{"b":{"a":1,"a":2}}'), /duplicate/);
  assert.throws(() => T.parse('{'), /json/);
});

test('names, duplicates, counts and file size are bounded', () => {
  for (const name of ['', '1', '-bad', 'a.b', 'a'.repeat(33), '__proto__', 'a\n']) {
    assert.throws(() => T.serialize([...sample, { name, hex: '#000000' }], 'css'), /name/);
  }
  assert.throws(() => T.parse(':root{--a:#ffffff;--a:#123456}'), /duplicate/);
  assert.throws(() => T.parse(':root{--a:#ffffff}'), /count/);
  assert.throws(() => T.serialize(Array(13).fill(sample[0]), 'json'), /count/);
  assert.throws(() => T.parse('色'.repeat(23000)), /size/);
});

test('both example files describe the same palette', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const example = (suffix) =>
    T.parse(fs.readFileSync(path.join(__dirname, '../examples/letterpress.' + suffix), 'utf8'));
  assert.deepEqual(example('css'), example('tokens.json'));
});
