'use strict';

const TokenStage = (() => {
  const min = 2;
  const max = 12;
  const maxBytes = 64 * 1024;
  const validName = (name) => typeof name === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(name);
  const validHex = (hex) => typeof hex === 'string' && /^#[\da-f]{6}$/i.test(hex);
  const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const hexOf = (values) => '#' + values.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');

  function luminance(hex) {
    const [r, g, b] = channels(hex).map((n) => {
      const c = n / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrast(a, b) {
    const x = luminance(a),
      y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  const grade = (ratio) => (ratio >= 7 ? 'aaa' : ratio >= 4.5 ? 'aa' : ratio >= 3 ? 'large' : 'low');
  // Truncate display values so a failing pair never appears to reach the next threshold.
  const display = (ratio) => (Math.floor(ratio * 100) / 100).toFixed(2);

  function suggest(fg, bg) {
    if (contrast(fg, bg) >= 4.5) return null;
    const start = channels(fg);
    let best,
      distance = Infinity;
    for (const end of [0, 255]) {
      for (let step = 1; step <= 255; step++) {
        const rgb = start.map((n) => Math.round(n + ((end - n) * step) / 255));
        const hex = hexOf(rgb);
        if (contrast(hex, bg) < 4.5) continue;
        const d = rgb.reduce((sum, n, i) => sum + (n - start[i]) ** 2, 0);
        if (d < distance) {
          best = hex;
          distance = d;
        }
        break;
      }
    }
    return best;
  }

  // Keep exact weighted channel totals inside coarse bins, so a flat swatch
  // survives quantization unchanged even if its channels are not multiples of 8.
  function extractColors(pixels) {
    const bins = new Map();
    let total = 0;
    function accumulate(target, r, g, b, weight) {
      target.r += r * weight;
      target.g += g * weight;
      target.b += b * weight;
      target.weight += weight;
    }
    function mean({ r, g, b, weight }) {
      return { r: r / weight, g: g / weight, b: b / weight, weight };
    }
    const empty = () => ({ r: 0, g: 0, b: 0, weight: 0 });
    const distance = (a, b) => (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2;

    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i + 3];
      if (!alpha) continue;
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      if (!bins.has(key)) bins.set(key, empty());
      accumulate(bins.get(key), r, g, b, alpha);
      total += alpha;
    }
    if (!total) return [];
    const points = Array.from(bins.values(), mean).sort((a, b) => b.weight - a.weight);

    // Seed up to eight distinct centers, then run bounded, weighted k-means.
    const near = 32 ** 2;
    let centers = [points[0]];
    const nearest = new Float64Array(points.length).fill(Infinity);
    while (centers.length < 8) {
      let best, score = 0;
      const last = centers[centers.length - 1];
      points.forEach((p, i) => {
        nearest[i] = Math.min(nearest[i], distance(p, last));
        const candidate = p.weight * nearest[i];
        if (nearest[i] >= near && candidate > score) {
          best = p;
          score = candidate;
        }
      });
      if (!best) break;
      centers.push(best);
    }
    for (let round = 0; round < 8; round++) {
      const sums = centers.map(empty);
      for (const p of points) {
        let index = 0, closest = Infinity;
        centers.forEach((center, i) => {
          const d = distance(center, p);
          if (d < closest) {
            closest = d;
            index = i;
          }
        });
        accumulate(sums[index], p.r, p.g, p.b, p.weight);
      }
      centers = sums.filter((sum) => sum.weight).map(mean);
    }

    // A pair can converge during refinement, particularly around JPEG edges.
    for (let i = 0; i < centers.length; i++) {
      const a = centers[i];
      const j = centers.findIndex((b, k) => k > i && distance(a, b) < near);
      if (j === -1) continue;
      const [b] = centers.splice(j, 1);
      const sum = empty();
      accumulate(sum, a.r, a.g, a.b, a.weight);
      accumulate(sum, b.r, b.g, b.b, b.weight);
      centers[i] = mean(sum);
      i = -1;
    }
    // Antialiased edges can form their own tiny clusters on flat illustrations.
    // Keep percentages relative to all visible pixels even when a sliver is omitted.
    return centers
      .filter(({ weight }) => weight / total >= 0.005)
      .sort((a, b) => b.weight - a.weight)
      .map(({ r, g, b, weight }) => ({ hex: hexOf([r, g, b]), share: weight / total }));
  }

  function validate(palette) {
    if (palette.length < min || palette.length > max) throw Error('count');
    const seen = new Set();
    for (const { name, hex } of palette) {
      if (!validName(name)) throw Error('name');
      if (seen.has(name)) throw Error('duplicate');
      if (!validHex(hex)) throw Error('hex');
      seen.add(name);
    }
  }

  function serialize(palette, format) {
    validate(palette);
    if (format === 'css') {
      const lines = palette.map(({ name, hex }) => '  --' + name + ': ' + hex + ';');
      return [':root {', ...lines, '}', ''].join('\n');
    }
    if (format !== 'json') throw Error('format');
    const tokens = Object.fromEntries(
      palette.map(({ name, hex }) => [
        name,
        {
          $type: 'color',
          $value: { colorSpace: 'srgb', components: channels(hex).map((n) => n / 255), hex },
        },
      ])
    );
    return JSON.stringify(tokens, null, 2) + '\n';
  }

  function parseCSS(text) {
    const rule = /^:root\s*\{([^{}]*)\}$/.exec(text);
    if (!rule) throw Error('css');
    const declarations = rule[1].trim().replace(/;$/, '').split(';');
    return declarations.map((line) => {
      const match = /^\s*--([\w-]+)\s*:\s*(#[a-f\d]{6})\s*$/i.exec(line);
      if (!match) throw Error('css');
      return { name: match[1], hex: match[2].toLowerCase() };
    });
  }

  const record = (obj) => obj !== null && typeof obj === 'object' && !Array.isArray(obj);

  // JSON.parse drops earlier values for repeated keys. Count all syntactic keys
  // and compare with the surviving ones before accepting the document.
  function parseJSON(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw Error('json');
    }
    if (!record(data)) throw Error('json');
    let keys = 0;
    const pending = [data];
    while (pending.length) {
      const item = pending.pop();
      if (record(item)) keys += Object.keys(item).length;
      for (const child of Object.values(item)) {
        if (child && typeof child === 'object') pending.push(child);
      }
    }
    const strings = text.match(/"(?:[^"\\]|\\.)*"\s*:?/g);
    if ((strings?.filter((s) => s.endsWith(':')).length || 0) !== keys) throw Error('duplicate');

    const { $type, ...tokens } = data;
    if ($type !== undefined && $type !== 'color') throw Error('json');
    return Object.entries(tokens).map(([name, token]) => {
      if (
        !record(token) ||
        Object.keys(token).some((k) => !['$type', '$value'].includes(k)) ||
        (token.$type === undefined ? $type : token.$type) !== 'color'
      )
        throw Error('json');
      const value = token.$value;
      if (
        !record(value) ||
        Object.keys(value).some((k) => !['colorSpace', 'components', 'alpha', 'hex'].includes(k)) ||
        value.colorSpace !== 'srgb' ||
        (value.alpha !== undefined && value.alpha !== 1)
      )
        throw Error('json');
      const rgb = value.components;
      if (
        !Array.isArray(rgb) ||
        rgb.length !== 3 ||
        !rgb.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)
      )
        throw Error('json');
      const hex = hexOf(rgb.map((c) => c * 255));
      if (value.hex !== undefined && (!validHex(value.hex) || value.hex.toLowerCase() !== hex))
        throw Error('mismatch');
      return { name, hex };
    });
  }

  function parse(input) {
    if (new TextEncoder().encode(input).length > maxBytes) throw Error('size');
    const text = input.trim();
    const palette = text.startsWith(':') ? parseCSS(text) : parseJSON(text);
    validate(palette);
    return palette;
  }

  return {
    min,
    max,
    maxBytes,
    validName,
    validHex,
    luminance,
    contrast,
    grade,
    display,
    suggest,
    extractColors,
    serialize,
    parse,
  };
})();

if (typeof module !== 'undefined') module.exports = TokenStage;
