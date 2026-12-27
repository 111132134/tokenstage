'use strict';

const T = TokenStage;
const $ = (id) => document.getElementById(id);
const words = {
  undo: ['Undo', '撤销'],
  import: ['Import', '导入'],
  cssOut: ['Export CSS', '导出 CSS'],
  jsonOut: ['Export JSON', '导出 JSON'],
  add: ['+ Add color', '＋ 添加颜色'],
  palette: ['Palette', '色板'],
  fromImage: ['From image', '图片取色'],
  readingImage: ['Sampling…', '取色中…'],
  cancel: ['Cancel', '取消'],
  replace: ['Replace palette', '替换色板'],
  append: ['Add colors', '追加颜色'],
  sampleInfo: [
    'Approximate shares of visible color. Transparent pixels are skipped. The image stays on this device.',
    '占比按可见颜色估算，跳过全透明像素。图片仅在本机处理。',
  ],
  selected: ['Selected', '已选'],
  free: ['Free slots', '空位'],
  full: ['Remove a color to add one swatch.', '色板已满，追加单色前请先移除一个颜色。'],
  imageLimit: ['Choose a PNG or JPEG up to 16 MiB.', '请选择不超过 16 MiB 的 PNG 或 JPEG。'],
  imageRead: ['Could not decode this PNG or JPEG.', '无法解码这张图片，请选择有效的 PNG 或 JPEG。'],
  emptyImage: ['No visible pixels found. Try a different image.', '未取到可见像素，请换一张图片。'],
  changed: ['The palette changed. Pick the image again.', '色板已有更改，请重新选择图片。'],
  proof: ['Ticket proof', '门票样张'],
  accent: ['Artwork', '图案'],
  fg: ['Foreground', '前景'],
  bg: ['Background', '背景'],
  swap: ['Swap text and background', '互换前景和背景'],
  matrix: ['Contrast matrix', '对比度矩阵'],
  text: ['Body text', '正文'],
  large: ['Large text', '大字'],
  low: ['Fail', '未通过'],
  below: ['Below 3', '低于 3'],
  guide: [
    'Pick a cell to use its row as foreground and column as background. AA requires 4.5 for body text and 3 for large text. The artwork is decorative and excluded from this check.',
    '点击格子试色，行代表前景，列代表背景。正文达到 4.5、大字达到 3 即通过 AA。图案仅作装饰，不参与文字对比度判断。',
  ],
  hint: ['Changes stay in this tab. Export a file to keep them.', '改动仅保留在当前页面，关闭前请导出。'],
  limits: [
    '2–12 colors · CSS :root / DTCG 2025.10 · Opaque 8-bit sRGB',
    '2–12 色 · CSS :root / DTCG 2025.10 · 不透明 8 位 sRGB',
  ],
  remove: ['Remove', '移除'],
  pick: ['Pick color', '选色'],
  edit: ['Name', '名称'],
  name: [
    'Use 1–32 characters. Start with an English letter, then use letters, digits, - or _.',
    '名称以英文字母开头，仅限英文字母、数字、- 和 _，最多 32 位。',
  ],
  duplicate: [
    'Duplicate name or JSON key. Use each key only once.',
    '名称或 JSON 键有重复，请使用唯一的名称和键。',
  ],
  hex: ['Use a six-digit hex color such as #173c3c.', '请输入六位十六进制色值，例如 #173c3c。'],
  count: ['A palette needs 2–12 colors.', '色板需要 2 至 12 个颜色。'],
  size: ['Choose a file up to 64 KiB.', '文件不能超过 64 KiB。'],
  css: [
    'Use one :root block with --name: #rrggbb; declarations only.',
    'CSS 仅支持一个 :root 规则块，声明格式为 --name: #rrggbb;。',
  ],
  json: [
    'Use flat DTCG color tokens with three numeric sRGB components and no transparency or metadata.',
    '请使用单层 DTCG 颜色令牌，包含三个 sRGB 数值分量，不含透明度或额外元数据。',
  ],
  mismatch: ['The hex fallback and sRGB components disagree.', '备用 hex 色值与 sRGB 分量不一致。'],
  read: ['Could not read the file.', '文件读取失败。'],
  stale: ['Palette changed while reading. Import again to replace it.', '读取期间色板有更改，请重新导入。'],
  fix: ['Body AA with', '正文达标建议'],
  apply: ['Apply to', '应用到'],
  fgShort: ['FG', '前景'],
  bgShort: ['BG', '背景'],
  artShort: ['ART', '图案'],
  axis: ['FG / BG', '前 / 背'],
};

let zh = navigator.language.startsWith('zh');
const t = (key) => words[key][zh ? 1 : 0];
let state = {
  palette: [
    { name: 'ink', hex: '#173c3c' },
    { name: 'persimmon', hex: '#ee7043' },
    { name: 'paper', hex: '#f8f2de' },
    { name: 'sage', hex: '#a6bda5' },
    { name: 'lagoon', hex: '#386c80' },
    { name: 'plum', hex: '#562e43' },
  ],
  fg: 0,
  bg: 2,
  accent: 1,
};
const historyStack = [];
const roles = ['fg', 'bg', 'accent'];
let revision = 0;
let importError = '';

function checkpoint() {
  historyStack.push(JSON.stringify(state));
  if (historyStack.length > 80) historyStack.shift();
  $('undo').disabled = false;
}

function chip(hex, className = '') {
  const dot = document.createElement('i');
  dot.className = 'chip ' + className;
  dot.style.backgroundColor = hex;
  dot.setAttribute('aria-hidden', 'true');
  return dot;
}

function fieldError(input, i) {
  if (input.className === 'name') {
    if (!T.validName(input.value)) return 'name';
    if (state.palette.some((p, j) => j !== i && p.name === input.value)) return 'duplicate';
  }
  if (input.className === 'hex' && !T.validHex(input.value)) return 'hex';
  return '';
}

function checkFields() {
  let error = '';
  let synced = false;
  [...$('strip').children].forEach((el, i) => {
    for (const input of el.querySelectorAll('.edit input')) {
      const issue = fieldError(input, i);
      input.setAttribute('aria-invalid', String(!!issue));
      if (issue) error ||= issue;
      // A pending duplicate can become available when another token is renamed.
      else if (input.className === 'name' && input.value !== state.palette[i].name) {
        state.palette[i].name = input.value;
        synced = true;
      }
    }
  });
  if (synced) update();
  const code = error || importError;
  $('feedback').textContent = code ? t(code) : '';
  return !error;
}

function buildStrip() {
  const n = state.palette.length;
  $('strip').style.setProperty('--columns', n > 8 ? Math.ceil(n / 2) : n);
  $('strip').style.setProperty('--compact', n === 6 ? 3 : n);
  $('strip').replaceChildren();
  $('add').disabled = n >= T.max;
  state.palette.forEach((color, i) => {
    const el = $('swatch').content.firstElementChild.cloneNode(true);
    el.querySelector('.number').textContent = String(i + 1).padStart(2, '0');
    const picker = el.querySelector('input[type=color]');
    const hex = el.querySelector('.hex');
    const name = el.querySelector('.name');
    const remove = el.querySelector('button');
    name.value = color.name;
    hex.value = picker.value = color.hex;
    for (const input of [picker, hex, name]) {
      let editing = false;
      input.addEventListener('blur', () => {
        editing = false;
      });
      input.addEventListener('input', () => {
        importError = '';
        revision++;
        if (!fieldError(input, i)) {
          if (!editing) checkpoint();
          editing = true;
          if (input === name) color.name = input.value;
          else {
            color.hex = input.value.toLowerCase();
            if (input === picker) hex.value = color.hex;
            else picker.value = color.hex;
          }
          update();
        }
        checkFields();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && input !== picker) {
          input.value = input === name ? color.name : color.hex;
          checkFields();
        }
      });
    }
    remove.disabled = n <= T.min;
    remove.onclick = () => {
      if (!checkFields()) return;
      checkpoint();
      const removedBG = state.bg === i;
      state.palette.splice(i, 1);
      for (const role of roles) {
        if (state[role] > i) state[role]--;
        else if (state[role] === i) state[role] = 0;
      }
      if (state.fg === state.bg) state[removedBG ? 'bg' : 'fg'] = 1;
      refresh();
      $('strip').children[Math.min(i, n - 2)].querySelector('.name').focus();
    };
    $('strip').append(el);
  });
}

function update() {
  const { palette, fg, bg, accent } = state;
  palette.forEach(({ name, hex }, i) => {
    const el = $('strip').children[i];
    const paint = el.querySelector('.paint');
    paint.style.backgroundColor = hex;
    paint.style.color = T.contrast(hex, '#ffffff') >= 4.5 ? 'white' : 'black';
    el.querySelector('.usage').textContent =
      i === fg ? t('fgShort') : i === bg ? t('bgShort') : i === accent ? t('artShort') : '';
    for (const [selector, label] of [
      ['.paint input', t('pick')],
      ['.name', t('edit')],
      ['.hex', 'HEX'],
      ['button', t('remove')],
    ]) {
      const item = el.querySelector(selector);
      item.title = label + ' · ' + name;
      item.setAttribute('aria-label', item.title);
    }
  });
  $('count').textContent = palette.length + ' / ' + T.max;
  for (const role of roles) {
    $(role).replaceChildren(...palette.map(({ name }, i) => new Option(name, i)));
    $(role).value = state[role];
    $(role).previousElementSibling.style.backgroundColor = palette[state[role]].hex;
  }
  const style = $('ticket').style;
  style.setProperty('--ink', palette[fg].hex);
  style.setProperty('--stock', palette[bg].hex);
  style.setProperty('--spot', palette[accent].hex);
  const ratio = T.contrast(palette[fg].hex, palette[bg].hex);
  $('ratio').innerHTML = T.display(ratio) + ' <small>: 1</small>';
  $('ratings').replaceChildren();
  for (const [key, aa, aaa] of [
    ['text', 4.5, 7],
    ['large', 3, 4.5],
  ]) {
    const row = document.createElement('div');
    const result = document.createElement('b');
    result.textContent = ratio >= aaa ? 'AAA' : ratio >= aa ? 'AA' : t('low');
    if (ratio < aa) result.className = 'fail';
    row.append(t(key), result);
    $('ratings').append(row);
  }
  const proposal = T.suggest(palette[fg].hex, palette[bg].hex);
  $('repair').hidden = !proposal;
  if (proposal) {
    $('proposal').textContent =
      t('fix') + ' ' + proposal + ' · ' + T.display(T.contrast(proposal, palette[bg].hex)) + ' : 1';
    $('apply').replaceChildren(chip(proposal), t('apply') + ' ' + palette[fg].name);
    $('apply').onclick = () => {
      if (!checkFields()) return;
      checkpoint();
      palette[fg].hex = proposal;
      refresh();
      $('fg').focus({ preventScroll: true });
    };
  }
  renderMatrix();
}

function renderMatrix() {
  const { palette, fg, bg } = state;
  const table = $('matrix');
  const focus = table.contains(document.activeElement);
  table.replaceChildren();
  table.style.minWidth = 66 + palette.length * 40 + 'px';
  const header = table.createTHead().insertRow();
  for (const color of [null, ...palette]) {
    const th = document.createElement('th');
    th.scope = 'col';
    if (color) {
      th.append(chip(color.hex));
      th.title = color.name;
      th.setAttribute('aria-label', color.name);
    } else th.textContent = t('axis');
    header.append(th);
  }
  const body = table.createTBody();
  palette.forEach((a, i) => {
    const row = body.insertRow();
    const label = document.createElement('th');
    label.scope = 'row';
    const title = document.createElement('span');
    title.title = a.name;
    title.append(chip(a.hex), a.name);
    label.append(title);
    row.append(label);
    palette.forEach((b, j) => {
      const cell = row.insertCell();
      if (j === i) {
        cell.textContent = '·';
        return;
      }
      const ratio = T.contrast(a.hex, b.hex);
      const button = document.createElement('button');
      button.className = 'grade ' + T.grade(ratio);
      button.textContent = T.display(ratio);
      button.title = t('fg') + ' ' + a.name + ' / ' + t('bg') + ' ' + b.name + ' · ' + button.textContent;
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(fg === i && bg === j));
      button.tabIndex = fg === i && bg === j ? 0 : -1;
      button.onkeydown = (event) => {
        const step = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[
          event.key
        ];
        if (!step) return;
        event.preventDefault();
        let r = i + step[0],
          c = j + step[1];
        if (r === c) {
          r += step[0];
          c += step[1];
        }
        const target = body.rows[r]?.cells[c + 1]?.querySelector('button');
        if (target) {
          button.tabIndex = -1;
          target.tabIndex = 0;
          target.focus();
        }
      };
      button.onclick = () => {
        choose(i, j, state.accent);
        table.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
      };
      cell.append(button);
    });
  });
  if (focus) table.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
}

function choose(fg, bg, accent) {
  if (state.fg === fg && state.bg === bg && state.accent === accent) return;
  checkpoint();
  Object.assign(state, { fg, bg, accent });
  revision++;
  update();
}

function refresh() {
  revision++;
  importError = '';
  $('undo').disabled = !historyStack.length;
  buildStrip();
  update();
  checkFields();
}

function localize() {
  document.documentElement.lang = zh ? 'zh-Hans' : 'en';
  $('lang').textContent = zh ? 'English' : '中文';
  $('lang').lang = zh ? 'en' : 'zh-Hans';
  document.querySelectorAll('[data-t]').forEach((el) => {
    el.textContent = t(el.dataset.t);
  });
  $('swap').title = t('swap');
  $('swap').setAttribute('aria-label', t('swap'));
  $('grid-region').setAttribute('aria-label', t('matrix'));
  $('key').replaceChildren();
  for (const [grade, text] of [
    ['aaa', 'AAA ≥ 7'],
    ['aa', 'AA ≥ 4.5'],
    ['large', 'AA ' + t('large') + ' ≥ 3'],
    ['low', t('below')],
  ]) {
    const item = document.createElement('span');
    item.append(chip('', 'grade ' + grade), text);
    $('key').append(item);
  }
  update();
  checkFields();
}

$('lang').onclick = () => {
  zh = !zh;
  localize();
};
$('undo').onclick = () => {
  if (!checkFields()) return;
  state = JSON.parse(historyStack.pop());
  refresh();
};
$('swap').onclick = () => choose(state.bg, state.fg, state.accent);
$('fg').onchange = () => {
  const i = Number($('fg').value);
  choose(i, i === state.bg ? state.fg : state.bg, state.accent);
};
$('bg').onchange = () => {
  const i = Number($('bg').value);
  choose(i === state.fg ? state.bg : state.fg, i, state.accent);
};
$('accent').onchange = () => choose(state.fg, state.bg, Number($('accent').value));
$('add').onclick = () => {
  if (!checkFields()) return;
  checkpoint();
  let n = state.palette.length + 1;
  while (state.palette.some((p) => p.name === 'color-' + n)) n++;
  state.palette.push({ name: 'color-' + n, hex: '#888888' });
  refresh();
  $('strip').lastElementChild.querySelector('.name').select();
};

$('import').onclick = () => {
  if (checkFields()) $('file').click();
};
$('file').onchange = async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file || !checkFields()) return;
  const start = revision;
  let palette;
  try {
    if (file.size > T.maxBytes) throw Error('size');
    palette = T.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
    if (revision !== start) throw Error('stale');
  } catch (error) {
    importError = Object.hasOwn(words, error.message) ? error.message : 'read';
    checkFields();
    return;
  }
  const [fg, bg, accent] = roles.map((role) =>
    palette.findIndex((p) => p.name === state.palette[state[role]].name)
  );
  checkpoint();
  state =
    fg >= 0 && bg >= 0 && accent >= 0
      ? { palette, fg, bg, accent }
      : { palette, fg: 0, bg: 1, accent: palette.length > 2 ? 2 : 0 };
  refresh();
};

const preview = $('extract');
const canvas = $('sample');
const imageFile = $('image-file');

async function sampleImage(file) {
  if (file.size > 16 * 1024 * 1024) throw Error('imageLimit');
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n);
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (!png && !jpeg) throw Error('imageRead');
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 384 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    // Sample original pixels without blending separate print colors at edges.
    context.imageSmoothingEnabled = false;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const colors = T.extractColors(context.getImageData(0, 0, canvas.width, canvas.height).data);
    if (!colors.length) throw Error('emptyImage');
    return colors;
  } finally {
    bitmap.close();
  }
}

function selection() {
  return Array.from($('samples').querySelectorAll('input:checked'), (input) => input.value);
}

function updateSelection() {
  const count = selection().length;
  const free = T.max - state.palette.length;
  $('selection').textContent = count === 1 && !free
    ? t('full')
    : t('selected') + ' ' + count + ' · ' + t('free') + ' ' + free;
  $('append').disabled = !count || count > free;
  $('replace').disabled = count < T.min;
}

function clearPreview() {
  canvas.width = canvas.height = 0;
  $('samples').replaceChildren();
}

function showPreview(colors) {
  const free = T.max - state.palette.length;
  colors.forEach(({ hex, share }, i) => {
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.value = hex;
    check.checked = i < (free || T.max);
    const percent = document.createElement('small');
    percent.textContent = share < 0.01 ? '<1%' : Math.round(share * 100) + '%';
    label.append(check, chip(hex), hex, percent);
    $('samples').append(label);
  });
  updateSelection();
  preview.showModal();
}

$('from-image').onclick = () => {
  if (checkFields()) imageFile.click();
};
imageFile.onchange = async () => {
  const file = imageFile.files[0];
  imageFile.value = '';
  if (!file || !checkFields()) return;
  // Invalidate a pending token-file import before showing a palette preview.
  const start = ++revision;
  $('from-image').disabled = true;
  $('from-image').textContent = t('readingImage');
  importError = '';
  try {
    const colors = await sampleImage(file);
    if (revision !== start) throw Error('changed');
    showPreview(colors);
  } catch (error) {
    clearPreview();
    importError = Object.hasOwn(words, error.message) ? error.message : 'imageRead';
  } finally {
    $('from-image').disabled = false;
    $('from-image').textContent = t('fromImage');
    checkFields();
  }
};
preview.onclose = clearPreview;
$('cancel-image').onclick = () => preview.close();
$('samples').onchange = updateSelection;

function useColors(replace) {
  const selected = selection();
  if (!checkFields() || selected.length < (replace ? T.min : 1)) return;
  const palette = replace ? [] : [...state.palette];
  if (palette.length + selected.length > T.max) return;
  let n = 1;
  for (const hex of selected) {
    while (palette.some((color) => color.name === 'sample-' + n)) n++;
    palette.push({ name: 'sample-' + n++, hex });
  }
  checkpoint();
  if (replace) {
    const byLight = palette.map((_, i) => i)
      .sort((a, b) => T.luminance(palette[a].hex) - T.luminance(palette[b].hex));
    const fg = byLight[0], bg = byLight[byLight.length - 1];
    const accent = palette.findIndex((_, i) => i !== fg && i !== bg);
    state = { palette, fg, bg, accent: accent < 0 ? fg : accent };
  } else {
    state.palette = palette;
  }
  preview.close();
  refresh();
  $('from-image').focus({ preventScroll: true });
}
$('append').onclick = () => useColors(false);
$('replace').onclick = () => useColors(true);

document.querySelectorAll('[data-save]').forEach((button) => {
  button.onclick = () => {
    if (!checkFields()) return;
    const format = button.dataset.save;
    const blob = new Blob([T.serialize(state.palette, format)], {
      type: format === 'css' ? 'text/css' : 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = format === 'css' ? 'palette.css' : 'palette.tokens.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
});

function printArtwork() {
  const svg = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < 19; i++) {
    const p = document.createElementNS(svg, 'path');
    p.setAttribute(
      'd',
      'M269 ' +
        (276 + 6 * i) +
        ' C349 ' +
        (268 + 4 * i) +
        ' ' +
        (319 + 6 * i) +
        ' ' +
        (84 + 4 * i) +
        ' 437 ' +
        (112 + 6 * i) +
        ' S551 ' +
        (146 + 8 * i) +
        ' 596 ' +
        (39 + 7 * i)
    );
    $('waves').append(p);
  }
  let x = 0;
  for (const width of [2, 1, 1, 4, 1, 3, 1, 1, 2, 4, 2, 1, 2, 1, 3, 1, 2, 3, 2, 1, 4, 2, 1, 1, 4]) {
    const bar = document.createElementNS(svg, 'rect');
    bar.setAttribute('width', width);
    bar.setAttribute('height', '89');
    bar.setAttribute('x', x);
    $('barcode').append(bar);
    x += width + (x % 3 === 0 ? 1 : 2);
  }
}
printArtwork();
buildStrip();
localize();
