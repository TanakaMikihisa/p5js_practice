const art = document.querySelector('#art');
const context = art.getContext('2d');
const frame = context.createImageData(art.width, art.height);
const graph = document.querySelector('#levels').getContext('2d');
const bins = new Uint32Array(56);
const playButton = document.querySelector('#play');
const presets = document.querySelector('#presets');
const storageKey = 'art-viewer:v1:' + viewerProject.id;
const statusLine = document.querySelector('#status');
const defaults = viewerProject.modes.map((_, i) => viewerProject.createSample(i));
const colorTone = document.querySelector('#color-tone');
viewerProject.modes.forEach((name, index) => colorTone.add(new Option(name, String(index))));
const customTone = new Option('カスタム', 'custom');
customTone.disabled = true;
colorTone.add(customTone);
function within(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}
function validParameters(object, parameters) {
  return object && parameters.every(p => within(object[p.key], p.min, p.max));
}
function readSaved() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data.version) {
      data.samples.forEach((sample, mode) => {
        const preset = defaults[mode];
        sample.algorithm = {...preset.algorithm, ...sample.algorithm};
        sample.palette = [...preset.palette];
        sample.pieces = (sample.pieces ?? sample.vortices).map(old => {
          const nearest = preset.pieces.reduce((a, b) =>
            Math.hypot(b.x-old.x, b.y-old.y) < Math.hypot(a.x-old.x, a.y-old.y) ? b : a);
          const base = preset.pieces[old.part] ?? nearest;
          const {x, y, rx, ry, turn} = old;
          return {...base, x, y, rx, ry, turn};
        });
        delete sample.vortices;
      });
      data.sources = data.sources.map(old => ({
        ...Object.fromEntries(viewerProject.parameters.map(p => [p.key, p.initial])),
        x: Math.round(old.x*720), y: Math.round(old.y*1280), rx: old.radius, ry: old.radius,
        strength: old.strength, spacing: old.spacing, excludedModes: old.excludedModes
      }));
    }
    if (Number.isInteger(data.selected) && within(data.selected, 0, data.samples.length - 1) &&
        Array.isArray(data.samples) && data.samples.length >= defaults.length &&
        data.samples.slice(defaults.length).every(work => typeof work.name === 'string' && work.name.trim()) &&
        data.samples.every(sample => validParameters(sample.algorithm, viewerProject.algorithm) &&
          Array.isArray(sample.palette) && sample.palette.length >= 2 &&
          sample.palette.every(color => /^#[0-9a-f]{6}$/i.test(color)) &&
          Array.isArray(sample.pieces) && sample.pieces.every(v => validParameters(v, viewerProject.parameters))) &&
        Array.isArray(data.sources) && data.sources.every(s => validParameters(s, viewerProject.parameters) &&
          (s.excludedModes === undefined || (Array.isArray(s.excludedModes) &&
            s.excludedModes.every(i => Number.isInteger(i) && within(i, 0, defaults.length - 1)))))) return data;
    throw Error('invalid settings');
  } catch {
    statusLine.textContent = '保存設定を読み込めませんでした';
    return null;
  }
}
const saved = readSaved();
const samples = saved?.samples ?? structuredClone(defaults);
const sources = saved?.sources ?? [];
const colorBank = new Set((Array.isArray(saved?.colorBank) ? saved.colorBank : [])
  .filter(color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)).map(color => color.toLowerCase()));
const usedColors = new Set();
let minusColor;
let removableColor;
function visibleSources() {
  if (selected >= defaults.length) return [];
  return sources.filter(source => !source.excludedModes?.includes(selected));
}
function markEdited() {
  statusLine.textContent = '未保存';
}
const drawProject = viewerProject.createRenderer(art.width, art.height);
const surface = document.querySelector('#surface');
const editor = document.querySelector('#editor');
const markers = document.querySelector('#markers');
const palette = surface.parentElement;
const dot = document.createElement('span');
dot.className = 'pointer-dot';
dot.hidden = true;
dot.setAttribute('aria-hidden', 'true');
document.body.append(dot);
const positions = new WeakMap();
let gesture;
let handledPointerClick = false;
let pointer;
const snapRadius = 16;
const snapDuration = 100;
let lockedMarker;
let dotTransition;
let drawnPosition;
let dotFrame = 0;
let activeSource;
let activeMarker;
let selected = saved?.selected ?? 0;
let elapsed = 0;
let started = performance.now();
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let nextFrame;

function render() {
  const seconds = (elapsed + (playing ? performance.now() - started : 0)) / 1000;
  drawProject(frame.data, seconds, visibleSources(), samples[selected], usedColors);
  syncColorUsage();
  context.putImageData(frame, 0, 0);
  updateDot();
  bins.fill(0);
  for (let i = 0; i < frame.data.length; i += 4 * 13) {
    const luma = .2126 * frame.data[i] + .7152 * frame.data[i+1] + .0722 * frame.data[i+2];
    bins[Math.floor(luma * bins.length / 256)]++;
  }
  const peak = Math.log1p(Math.max(...bins));
  graph.clearRect(0, 0, graph.canvas.width, graph.canvas.height);
  graph.fillStyle = '#888';
  bins.forEach((count, i) => {
    const height = 46 * Math.log1p(count) / peak;
    graph.fillRect(i * 4, 48 - height, 2, height);
  });
}

function refresh() {
  clearTimeout(nextFrame);
  if (document.hidden) return;
  render();
  if (playing) nextFrame = setTimeout(refresh, 1000 / 15);
}

const nameInput = document.querySelector('#work-name');
function newWork(name) {
  return {name, algorithm: initialValues(viewerProject.algorithm), palette: [...defaults[0].palette], pieces: []};
}

function addWorkButton(sample, index) {
  const name = viewerProject.modes[index] ?? sample.name;
  const button = document.createElement('button');
  button.setAttribute('aria-label', name);
  button.setAttribute('aria-pressed', String(index === selected));
  if (index < defaults.length) {
    const thumbnail = document.createElement('canvas');
    thumbnail.width = 90;
    thumbnail.height = 160;
    const ctx = thumbnail.getContext('2d');
    const preview = ctx.createImageData(thumbnail.width, thumbnail.height);
    viewerProject.createRenderer(preview.width, preview.height)(preview.data, 0, [], defaults[index]);
    ctx.putImageData(preview, 0, 0);
    button.append(thumbnail);
  } else {
    button.className = 'work-button';
    button.textContent = name;
  }
  presets.append(button);
  button.onclick = () => {
    if (index === selected) return;
    closeEditor();
    presets.children[selected].setAttribute('aria-pressed', 'false');
    selected = index;
    button.setAttribute('aria-pressed', 'true');
    showSample();
    markEdited();
    refresh();
  };
}
samples.forEach(addWorkButton);
document.querySelector('#create').onclick = () => {
  const work = newWork('無題 ' + (samples.length - defaults.length + 1));
  samples.push(work);
  addWorkButton(work, samples.length - 1);
  presets.lastElementChild.click();
  nameInput.focus();
  nameInput.select();
};
nameInput.onblur = () => {
  const work = samples[selected];
  if (selected < defaults.length) return;
  const name = nameInput.value.trim() || work.name;
  nameInput.value = name;
  if (name === work.name) return;
  work.name = name;
  const button = presets.children[selected];
  button.textContent = name;
  button.setAttribute('aria-label', name);
  art.setAttribute('aria-label', name);
  markEdited();
};
nameInput.onkeydown = event => {
  if (event.isComposing) return;
  if (event.key === 'Escape') nameInput.value = samples[selected].name;
  if (event.key === 'Enter' || event.key === 'Escape') nameInput.blur();
};

function updatePlayback() {
  playButton.classList.toggle('paused', !playing);
  playButton.setAttribute('aria-label', playing ? '一時停止' : '再生');
}

playButton.onclick = () => {
  const now = performance.now();
  if (playing) elapsed += now - started;
  started = now;
  playing = !playing;
  updatePlayback();
  refresh();
};

document.addEventListener('visibilitychange', refresh);
updatePlayback();

function positionEditor() {
  if (editor.hidden) return;
  const rect = activeMarker.getBoundingClientRect();
  const margin = 8;
  const width = editor.offsetWidth;
  const height = editor.offsetHeight;
  const left = rect.right + width + margin < innerWidth ? rect.right : rect.left - width;
  editor.style.left = Math.max(margin, Math.min(left, innerWidth - width - margin)) + 'px';
  editor.style.top = Math.max(margin, Math.min(rect.top - height / 2, innerHeight - height - margin)) + 'px';
}

function closeEditor(restoreFocus = false) {
  if (editor.hidden) return;
  editor.hidden = true;
  activeMarker.setAttribute('aria-expanded', 'false');
  if (restoreFocus) activeMarker.focus({preventScroll: true});
  activeSource = activeMarker = null;
}

function makeControls(container, parameters, values, onChange) {
  container.replaceChildren();
  for (const p of parameters) {
    const label = document.createElement('label');
    const caption = document.createElement('span');
    caption.textContent = p.label;
    const input = document.createElement('input');
    Object.assign(input, {type: 'range', min: p.min, max: p.max, step: p.step, value: values[p.key]});
    input.setAttribute('aria-label', p.label);
    const output = document.createElement('output');
    output.value = input.value;
    input.oninput = () => {
      values[p.key] = input.valueAsNumber;
      output.value = input.value;
      onChange();
    };
    label.append(caption, input, output);
    container.append(label);
  }
}

function placeMarker(marker, point) {
  marker.style.left = (point.x / 720) * 100 + '%';
  marker.style.top = (point.y / 1280) * 100 + '%';
}

function addMarker(point, vortex) {
  const marker = document.createElement('button');
  positions.set(marker, point);
  marker.className = vortex ? 'marker vortex' : 'marker';
  marker.setAttribute('aria-label', vortex ? '構成物を調整' : '波紋の構成物を調整');
  marker.setAttribute('aria-haspopup', 'dialog');
  marker.setAttribute('aria-expanded', 'false');
  placeMarker(marker, point);
  marker.onclick = () => {
    closeEditor();
    activeSource = point;
    activeMarker = marker;
    const parameters = viewerProject.parameters.filter(({key}) => key !== 'x' && key !== 'y');
    makeControls(document.querySelector('#parameters'), parameters, point, () => {
      placeMarker(marker, point);
      markEdited();
      refresh();
    });
    marker.setAttribute('aria-expanded', 'true');
    editor.hidden = false;
    positionEditor();
    editor.querySelector('input').focus({preventScroll: true});
  };
  markers.append(marker);
  return marker;
}

function syncColorUsage() {
  if (!minusColor) return;
  const missing = [...usedColors].filter(color => !colorBank.has(color));
  if (missing.length) {
    for (const color of missing) colorBank.add(color);
    showColors(samples[selected].palette);
    return;
  }
  removableColor = [...colorBank].reverse().find(color => !usedColors.has(color));
  minusColor.disabled = !removableColor;
  minusColor.title = removableColor ? removableColor + ' を削除' : '表示中の色を使用しています';
}

const colorDialog = document.querySelector('#color-editor');
const hexInput = document.querySelector('#hex');
const rgbControls = ['R', 'G', 'B'].map(key => ({key, label: key, min: 0, max: 255, step: 1}));
function editColor(label, color, apply) {
  const values = {};
  const channels = document.querySelector('#channels');
  const preview = document.querySelector('#color-preview');
  function readHex() {
    preview.style.backgroundColor = hexInput.value;
    rgbControls.forEach(({key}, i) => {
      values[key] = parseInt(hexInput.value.slice(1 + 2*i, 3 + 2*i), 16);
      const row = channels.children[i];
      if (row) {
        row.querySelector('input').value = values[key];
        row.querySelector('output').value = values[key];
      }
    });
  }
  hexInput.value = color;
  readHex();
  makeControls(channels, rgbControls, values, () => {
    hexInput.value = '#' + rgbControls.map(({key}) => values[key].toString(16).padStart(2, '0')).join('');
    preview.style.backgroundColor = hexInput.value;
  });
  hexInput.oninput = () => { if (hexInput.validity.valid) readHex(); };
  document.querySelector('#color-heading').textContent = label;
  document.querySelector('#color-form').onsubmit = event => {
    event.preventDefault();
    colorDialog.close();
    apply(hexInput.value.toLowerCase());
  };
  colorDialog.showModal();
}
document.querySelector('#cancel-color').onclick = () => colorDialog.close();

colorTone.onchange = () => {
  const colors = [...defaults[Number(colorTone.value)].palette];
  samples[selected].palette = colors;
  for (const color of colors) colorBank.add(color.toLowerCase());
  usedColors.clear();
  showColors(colors);
  markEdited();
  refresh();
};

function showColors(paletteColors) {
  const preset = defaults.findIndex(({palette}) => palette.length === paletteColors.length &&
    palette.every((color, i) => color.toLowerCase() === paletteColors[i].toLowerCase()));
  colorTone.value = preset < 0 ? 'custom' : String(preset);
  const colors = document.querySelector('#colors');
  colors.replaceChildren();
  const active = new Set(paletteColors.map(color => color.toLowerCase()));
  function addSwatch(color, index) {
    const swatch = document.createElement('button');
    const label = index >= 0 ? 'パレット色 ' + (index + 1) : '予備色';
    swatch.style.backgroundColor = color;
    swatch.title = label + ' ' + color;
    swatch.setAttribute('aria-label', swatch.title);
    swatch.setAttribute('aria-haspopup', 'dialog');
    swatch.onclick = () => editColor(label, color, next => {
      if (index >= 0) paletteColors[index] = next;
      if (!paletteColors.some(c => c.toLowerCase() === color)) colorBank.delete(color);
      colorBank.add(next);
      markEdited();
      refresh();
      showColors(paletteColors);
      const buttons = [...colors.querySelectorAll('button')];
      buttons.find(button => button.title === label + ' ' + next)?.focus();
    });
    colors.append(swatch);
  }
  paletteColors.forEach((color, index) => {
    color = color.toLowerCase();
    if (colorBank.has(color)) addSwatch(color, index);
  });
  for (const color of colorBank) {
    if (!active.has(color)) addSwatch(color, -1);
  }

  minusColor = document.createElement('button');
  minusColor.textContent = '−';
  minusColor.setAttribute('aria-label', '未使用の色を削除');
  minusColor.onclick = () => {
    if (!removableColor || usedColors.has(removableColor)) return;
    colorBank.delete(removableColor);
    showColors(paletteColors);
    markEdited();
  };
  const plus = document.createElement('button');
  plus.textContent = '＋';
  plus.setAttribute('aria-label', '末尾に色を追加');
  plus.onclick = () => {
    const color = paletteColors.at(-1);
    paletteColors.push(color);
    colorBank.add(color.toLowerCase());
    showColors(paletteColors);
    markEdited();
    refresh();
  };
  colors.append(minusColor, plus);
  syncColorUsage();
}

function showSample(refill = true) {
  markers.replaceChildren();
  const sample = samples[selected];
  for (const vortex of sample.pieces) addMarker(vortex, true);
  for (const source of visibleSources()) addMarker(source, false);
  const presetName = document.querySelector('#sample-name');
  presetName.textContent = viewerProject.modes[selected] ?? '';
  nameInput.hidden = selected < defaults.length;
  nameInput.value = sample.name ?? '';
  art.setAttribute('aria-label', viewerProject.modes[selected] ?? sample.name);
  usedColors.clear();
  if (refill) {
    for (const color of sample.palette) colorBank.add(color.toLowerCase());
  }
  showColors(sample.palette);
  makeControls(document.querySelector('#work-controls'), viewerProject.algorithm, sample.algorithm, () => { markEdited(); refresh(); });
}

surface.onclick = event => {
  const rect = art.getBoundingClientRect();
  const source = Object.fromEntries(viewerProject.parameters.map(p => [p.key, p.initial]));
  Object.assign(source, {
    x: event.detail ? Math.round(720 * (event.clientX - rect.left) / rect.width) : 360,
    y: event.detail ? Math.round(1280 * (event.clientY - rect.top) / rect.height) : 640
  });
  const custom = selected >= defaults.length;
  const list = custom ? samples[selected].pieces : sources;
  list.push(source);
  addMarker(source, custom).click();
  markEdited();
  refresh();
};

document.querySelector('#remove').onclick = () => {
  const list = activeMarker.classList.contains('vortex') ? samples[selected].pieces : sources;
  list.splice(list.indexOf(activeSource), 1);
  activeMarker.remove();
  closeEditor();
  surface.focus({preventScroll: true});
  markEdited();
  refresh();
};

document.querySelector('#reset').onclick = () => {
  closeEditor();
  samples[selected] = selected < defaults.length ? structuredClone(defaults[selected]) : newWork(samples[selected].name);
  // New ripples are shared across modes. Reset their visibility only here.
  for (const source of visibleSources()) {
    source.excludedModes ??= [];
    source.excludedModes.push(selected);
    if (source.excludedModes.length === defaults.length) sources.splice(sources.indexOf(source), 1);
  }
  showSample();
  markEdited();
  refresh();
};

document.querySelector('#save').onclick = () => {
  try {
    localStorage.setItem(storageKey, JSON.stringify({version: 3, selected, samples, sources, colorBank: [...colorBank]}));
    statusLine.textContent = '保存しました';
  } catch {
    statusLine.textContent = 'このブラウザに保存できませんでした';
  }
};
showSample(!Array.isArray(saved?.colorBank));
refresh();
document.querySelector('#done').onclick = () => closeEditor(true);
document.addEventListener('pointerdown', event => {
  if (!editor.contains(event.target)) closeEditor();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeEditor(true);
});
window.addEventListener('resize', positionEditor);
window.addEventListener('scroll', positionEditor, {passive: true});

function nearestMarker(x, y, radius, lockedMarker) {
  let closest;
  for (const marker of markers.children) {
    const rect = marker.getBoundingClientRect();
    const dx = rect.left + rect.width / 2 - x;
    const dy = rect.top + rect.height / 2 - y;
    const gap = Math.hypot(dx, dy);
    if (gap >= radius) continue;
    const candidate = {marker, dx, dy, gap};
    if (marker === lockedMarker) return candidate;
    if (!closest || gap < closest.gap) closest = candidate;
  }
  return closest;
}

function updateDot() {
  if (pointer && !dotFrame) dotFrame = requestAnimationFrame(animateDot);
}

function animateDot(time) {
  dotFrame = 0;
  if (!pointer) return;
  const rect = art.getBoundingClientRect();
  let x = pointer.x - rect.left;
  let y = pointer.y - rect.top;
  if (gesture) {
    const markerRect = gesture.marker.getBoundingClientRect();
    x = markerRect.left + markerRect.width / 2 - rect.left;
    y = markerRect.top + markerRect.height / 2 - rect.top;
    lockedMarker = gesture.marker;
    dotTransition = null;
  } else {
    const target = nearestMarker(pointer.x, pointer.y, snapRadius, lockedMarker);
    if (target?.marker !== lockedMarker) {
      lockedMarker = target?.marker;
      dotTransition = {from: drawnPosition ?? {x, y}, start: time};
    }
    if (target) {
      x += target.dx;
      y += target.dy;
    }
    if (dotTransition) {
      const progress = Math.min(1, (time - dotTransition.start) / snapDuration);
      const blend = progress * progress * (3 - 2 * progress);
      x = dotTransition.from.x + (x - dotTransition.from.x) * blend;
      y = dotTransition.from.y + (y - dotTransition.from.y) * blend;
      if (progress < 1) updateDot();
      else dotTransition = null;
    }
  }
  drawnPosition = {x, y};
  showDot(rect.left + x, rect.top + y);
}

function showDot(x, y) {
  dot.style.left = x + 'px';
  dot.style.top = y + 'px';
  dot.hidden = false;
  document.body.classList.add('tracking');
}

function hideDot() {
  pointer = null;
  cancelAnimationFrame(dotFrame);
  dotFrame = 0;
  lockedMarker = undefined;
  dotTransition = null;
  drawnPosition = null;
  dot.hidden = true;
  document.body.classList.remove('tracking');
}

palette.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || gesture) return;
  handledPointerClick = false;
  const mouse = event.pointerType === 'mouse';
  const target = nearestMarker(event.clientX, event.clientY, mouse ? snapRadius : 20, mouse ? lockedMarker : null);
  if (!target) return;
  const {marker} = target;
  gesture = {marker, id: event.pointerId, startX: event.clientX, startY: event.clientY,
    offsetX: target.dx, offsetY: target.dy, moved: false};
  palette.setPointerCapture(event.pointerId);
});

palette.addEventListener('pointermove', event => {
  if (!event.isPrimary) return;
  if (event.pointerType === 'mouse') pointer = {x: event.clientX, y: event.clientY};
  else hideDot();
  if (gesture && gesture.id === event.pointerId) {
    const distance = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);
    if (gesture.moved || distance >= 4) {
      gesture.moved = true;
      const point = positions.get(gesture.marker);
      const rect = art.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (event.clientX + gesture.offsetX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (event.clientY + gesture.offsetY - rect.top) / rect.height));
      point.x = Math.round(x * 720);
      point.y = Math.round(y * 1280);
      placeMarker(gesture.marker, point);
      markEdited();
      refresh();
      return;
    }
  }
  updateDot();
});

palette.addEventListener('pointerup', event => {
  if (gesture?.id !== event.pointerId) return;
  const {marker, moved} = gesture;
  gesture = null;
  handledPointerClick = true;
  if (!moved) marker.click();
  if (!palette.matches(':hover') || !editor.hidden) hideDot();
  else updateDot();
});
// Some browsers target the original surface for the click after capture ends.
palette.addEventListener('click', event => {
  if (handledPointerClick && event.detail > 0) {
    handledPointerClick = false;
    event.stopImmediatePropagation();
  }
}, true);
palette.addEventListener('lostpointercapture', event => {
  if (gesture?.id === event.pointerId) gesture = null;
});
palette.addEventListener('pointerleave', hideDot);
document.addEventListener('pointermove', event => {
  if (!event.isPrimary || palette.contains(event.target)) return;
  if (event.pointerType === 'mouse') showDot(event.clientX, event.clientY);
  else hideDot();
});
document.documentElement.addEventListener('pointerleave', hideDot);
window.addEventListener('blur', hideDot);
