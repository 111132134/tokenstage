'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { extractColors } = require('../core.js');

function samples(...blocks) {
  const pixels = [];
  for (const [count, r, g, b, a = 255] of blocks) {
    for (let i = 0; i < count; i++) pixels.push(r, g, b, a);
  }
  return new Uint8ClampedArray(pixels);
}

test('ignore transparent pixels and keep exact flat colors', () => {
  assert.deepEqual(extractColors(samples([100, 20, 46, 2, 0])), []);
  assert.deepEqual(extractColors(samples([13, 230, 255, 12, 0], [1, 23, 60, 60])), [
    { hex: '#173c3c', share: 1 },
  ]);
});

test('weight partially transparent colors by opacity without blending against white', () => {
  const pixels = samples([4, 220, 80, 40, 64], [3, 0, 0, 190, 128]);
  assert.deepEqual(extractColors(pixels), [
    { hex: '#0000be', share: 0.6 },
    { hex: '#dc5028', share: 0.4 },
  ]);
});

test('merge nearly identical swatches across quantization boundaries', () => {
  const pixels = samples([3, 23, 60, 60], [1, 27, 64, 60], [1, 255, 192, 10]);
  assert.deepEqual(extractColors(pixels), [
    { hex: '#183d3c', share: 0.8 },
    { hex: '#ffc00a', share: 0.2 },
  ]);
});

test('bounded deterministic palette with all sampled weight accounted for', () => {
  const pixels = [];
  for (let r = 0; r < 256; r += 8) {
    for (let g = 0; g < 256; g += 8) {
      for (let b = 0; b < 256; b += 8) pixels.push(r, g, b, 255);
    }
  }
  const colors = extractColors(pixels);
  assert.equal(colors.length, 8);
  assert.deepEqual(colors, extractColors(pixels));
  assert.ok(Math.abs(colors.reduce((sum, c) => sum + c.share, 0) - 1) < 1e-10);
  assert.equal(new Set(colors.map((c) => c.hex)).size, colors.length);
});

test('omit isolated edge tints below 0.5% without inflating the dominant share', () => {
  const pixels = samples([199, 8, 33, 68], [1, 65, 135, 160], [1, 177, 229, 12]);
  assert.deepEqual(extractColors(pixels), [{ hex: '#082144', share: 199 / 201 }]);
});
