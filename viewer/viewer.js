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
const toneStrip = document.querySelector('#color-tones');
const toneStorageKey = storageKey + ':tones';
const tones = defaults.map((sample, i) => ({name: viewerProject.modes[i], palette: sample.palette}));

function validPalette(palette) {
  return Array.isArray(palette) && palette.length >= 2 &&
    palette.every(color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color));
}
function validStops({palette, stops}) {
  return stops === undefined || (Array.isArray(stops) && stops.length === palette.length &&
    stops[0] === 0 && stops.at(-1) === 1 &&
    stops.every((stop, i) => Number.isFinite(stop) && (i === 0 || stop > stops[i - 1])));
}
function stopPositions({palette, stops}) {
  return stops ?? palette.map((_, i) => i / (palette.length - 1));
}
try {
  const stored = JSON.parse(localStorage.getItem(toneStorageKey) ?? '[]');
  for (const tone of stored) {
    if (typeof tone?.name === 'string' && tone.name.trim() && validPalette(tone.palette) && validStops(tone)) tones.push(tone);
  }
} catch {
  console.warn('保存した色調を読み込めませんでした');
}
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
          validPalette(sample.palette) && validStops(sample) &&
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
function visibleSources() {
  if (selected >= defaults.length) return [];
  return sources.filter(source => !source.excludedModes?.includes(selected));
}
function markEdited() {
  statusLine.textContent = '未保存';
  if (selected >= defaults.length) drawThumbnail(selected);
}
const drawProject = viewerProject.createRenderer(art.width, art.height);
const surface = document.querySelector('#surface');
const editor = document.querySelector('#editor');
const markers = document.querySelector('#markers');
const artSurface = surface.parentElement;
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
let editorDrag;
let editorPosition;
let pendingCopy;
let selected = saved?.selected ?? 0;
let elapsed = 0;
let started = performance.now();
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let nextFrame;

function render() {
  const seconds = (elapsed + (playing ? performance.now() - started : 0)) / 1000;
  drawProject(frame.data, seconds, visibleSources(), samples[selected]);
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

const cards = [];
const thumbnailFrame = new ImageData(90, 160);
const renderThumbnail = viewerProject.createRenderer(thumbnailFrame.width, thumbnailFrame.height);

function drawThumbnail(index) {
  const canvas = cards[index].querySelector('canvas');
  renderThumbnail(thumbnailFrame.data, 0, [], samples[index]);
  canvas.getContext('2d').putImageData(thumbnailFrame, 0, 0);
}

function addWorkButton(sample, index) {
  const name = viewerProject.modes[index] ?? sample.name;
  const card = document.createElement('div');
  card.className = 'preset-card';
  if (index === 0 || index === defaults.length) {
    const label = document.createElement('span');
    label.className = 'group-label';
    label.textContent = index === 0 ? 'Sample' : 'Works';
    card.append(label);
  }
  if (index === 0) card.classList.add('first-sample');
  const button = document.createElement('button');
  button.className = 'card-button';
  button.setAttribute('aria-label', name);
  button.setAttribute('aria-pressed', String(index === selected));
  const canvas = document.createElement('canvas');
  canvas.width = thumbnailFrame.width;
  canvas.height = thumbnailFrame.height;
  const caption = document.createElement('span');
  caption.className = 'card-name';
  caption.textContent = name;
  button.append(canvas, caption);
  card.append(button);
  cards[index] = button;
  drawThumbnail(index);
  presets.insertBefore(card, index >= defaults.length ? cards[0].parentElement : null);
  button.onclick = () => {
    if (index === selected) return;
    closeEditor();
    cards[selected].setAttribute('aria-pressed', 'false');
    selected = index;
    button.setAttribute('aria-pressed', 'true');
    showSample();
    markEdited();
    refresh();
  };
}
samples.forEach(addWorkButton);
presets.addEventListener('wheel', event => {
  const {deltaMode, deltaX, deltaY} = event;
  if (!event.cancelable || event.ctrlKey || event.shiftKey || deltaX || !deltaY) return;

  const maxScrollLeft = presets.scrollWidth - presets.clientWidth;
  const scrollLeft = presets.scrollLeft;
  if (maxScrollLeft <= 0 ||
      (deltaY < 0 && scrollLeft <= 0) ||
      (deltaY > 0 && scrollLeft >= maxScrollLeft - 1)) return;

  let distance = deltaY;
  if (deltaMode === WheelEvent.DOM_DELTA_LINE) {
    distance *= parseFloat(getComputedStyle(presets).lineHeight);
  } else if (deltaMode === WheelEvent.DOM_DELTA_PAGE) {
    distance *= presets.clientWidth;
  }
  event.preventDefault();
  presets.scrollLeft += distance;
}, {passive: false});
document.querySelector('#create').onclick = () => {
  const work = newWork('無題 ' + (samples.length - defaults.length + 1));
  samples.push(work);
  addWorkButton(work, samples.length - 1);
  const button = cards[samples.length - 1];
  button.click();
  button.scrollIntoView({block: 'nearest', inline: 'nearest'});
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
  const button = cards[selected];
  button.querySelector('.card-name').textContent = name;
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
  const margin = 8;
  const width = editor.offsetWidth;
  const height = editor.offsetHeight;
  let position = editorPosition;
  if (!position) {
    const rect = activeMarker.getBoundingClientRect();
    const left = rect.right + width + margin < innerWidth ? rect.right : rect.left - width;
    position = {left, top: rect.top - height / 2};
  }
  const {left, top} = position;
  editor.style.left = Math.max(margin, Math.min(left, innerWidth - width - margin)) + 'px';
  editor.style.top = Math.max(margin, Math.min(top, innerHeight - height - margin)) + 'px';
}

function closeEditor(restoreFocus = false) {
  if (editor.hidden) return;
  if (editorDrag && editor.hasPointerCapture(editorDrag.id)) editor.releasePointerCapture(editorDrag.id);
  editorDrag = editorPosition = null;
  editor.hidden = true;
  activeMarker.setAttribute('aria-expanded', 'false');
  if (restoreFocus) activeMarker.focus({preventScroll: true});
  activeSource = activeMarker = null;
}

function cancelCopyPlacement() {
  if (!pendingCopy) return;
  pendingCopy = null;
  artSurface.classList.remove('placing-copy');
  surface.setAttribute('aria-label', '作品に構成物を置く');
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
    cancelCopyPlacement();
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

const tonesPerPage = 4;

function makeToneCard(name, index) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'card-button';
  button.title = name;
  button.setAttribute('aria-pressed', 'false');
  const line = document.createElement('span');
  line.className = 'tone-line';
  line.setAttribute('aria-hidden', 'true');
  const caption = document.createElement('span');
  caption.className = 'card-name';
  caption.textContent = name;
  button.append(caption, line);
  if (index % tonesPerPage === 0) {
    const page = document.createElement('div');
    page.className = 'tone-page';
    toneStrip.append(page);
  }
  toneStrip.lastElementChild.append(button);
  return {button, line};
}

function showToneLine(line, tone) {
  const stops = stopPositions(tone);
  const colors = tone.palette.map((color, i) => color + ' ' + stops[i] * 100 + '%').join(', ');
  line.style.backgroundImage = 'linear-gradient(to right, ' + colors + ')';
  line.style.backgroundImage = 'linear-gradient(to right in srgb, ' + colors + ')';
}

const toneCards = tones.map((tone, index) => {
  const {button, line} = makeToneCard(tone.name, index);
  showToneLine(line, tone);
  button.onclick = () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    const sample = samples[selected];
    sample.toneName = tone.name;
    sample.palette = [...tone.palette];
    sample.stops = tone.stops && [...tone.stops];
    selectTone(button);
    markEdited();
    refresh();
  };
  return button;
});
const customTone = makeToneCard('カスタム', tones.length);
customTone.button.disabled = true;

function selectTone(button) {
  const previous = toneStrip.querySelector('[aria-pressed="true"]');
  previous?.setAttribute('aria-pressed', 'false');
  customTone.button.hidden = button !== customTone.button;
  button.setAttribute('aria-pressed', 'true');

  const page = button.parentElement.getBoundingClientRect();
  toneStrip.scrollLeft += page.left - toneStrip.getBoundingClientRect().left;
}

function showSampleTone(sample) {
  const {palette, stops} = sample;
  const matches = tone => tone.palette.length === palette.length &&
    Boolean(tone.stops) === Boolean(stops) &&
    tone.palette.every((color, i) => color.toLowerCase() === palette[i].toLowerCase() &&
      (!tone.stops || tone.stops[i] === stops[i]));
  const preferred = tones.findIndex(tone => tone.name === sample.toneName && matches(tone));
  const index = preferred >= 0 ? preferred : tones.findIndex(matches);
  if (index < 0) showToneLine(customTone.line, sample);
  selectTone(toneCards[index] ?? customTone.button);
}

function showSample() {
  cancelCopyPlacement();
  markers.replaceChildren();
  const sample = samples[selected];
  for (const vortex of sample.pieces) addMarker(vortex, true);
  for (const source of visibleSources()) addMarker(source, false);
  const presetName = document.querySelector('#sample-name');
  presetName.textContent = viewerProject.modes[selected] ?? '';
  nameInput.hidden = selected < defaults.length;
  nameInput.value = sample.name ?? '';
  art.setAttribute('aria-label', viewerProject.modes[selected] ?? sample.name);
  showSampleTone(sample);
  makeControls(document.querySelector('#work-controls'), viewerProject.algorithm, sample.algorithm, () => { markEdited(); refresh(); });
}

surface.onclick = event => {
  if (!editor.hidden) {
    closeEditor();
    return;
  }
  const rect = art.getBoundingClientRect();
  const copy = pendingCopy;
  const source = copy?.source ?? initialValues(viewerProject.parameters);
  Object.assign(source, {
    x: event.detail ? Math.round(720 * (event.clientX - rect.left) / rect.width) : 360,
    y: event.detail ? Math.round(1280 * (event.clientY - rect.top) / rect.height) : 640
  });
  const local = copy?.local ?? (selected >= defaults.length);
  const list = local ? samples[selected].pieces : sources;
  list.push(source);
  const marker = addMarker(source, local);
  cancelCopyPlacement();
  if (!copy) marker.click();
  markEdited();
  refresh();
};

document.querySelector('#duplicate').onclick = () => {
  pendingCopy = {source: structuredClone(activeSource), local: activeMarker.classList.contains('vortex')};
  closeEditor();
  resetSnap();
  artSurface.classList.add('placing-copy');
  surface.setAttribute('aria-label', '複製先を選ぶ');
  surface.focus({preventScroll: true});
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
    localStorage.setItem(storageKey, JSON.stringify({version: 3, selected, samples, sources}));
    statusLine.textContent = '保存しました';
  } catch {
    statusLine.textContent = 'このブラウザに保存できませんでした';
  }
};
showSample();
refresh();
document.querySelector('#done').onclick = () => closeEditor(true);
document.addEventListener('pointerdown', event => {
  if (!editor.contains(event.target) && !surface.contains(event.target)) closeEditor();
});
editor.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || editorDrag || event.target.closest('label, button')) return;
  const {left, top} = editor.getBoundingClientRect();
  editorDrag = {id: event.pointerId, offsetX: event.clientX - left, offsetY: event.clientY - top};
  editor.setPointerCapture(event.pointerId);
  event.preventDefault();
});
editor.addEventListener('pointermove', event => {
  if (editorDrag?.id !== event.pointerId) return;
  editorPosition = {left: event.clientX - editorDrag.offsetX, top: event.clientY - editorDrag.offsetY};
  positionEditor();
});
editor.addEventListener('lostpointercapture', event => {
  if (editorDrag?.id === event.pointerId) editorDrag = null;
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  cancelCopyPlacement();
  closeEditor(true);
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
  } else if (!pendingCopy) {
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
  document.documentElement.classList.add('tracking');
}

function resetSnap() {
  pointer = null;
  cancelAnimationFrame(dotFrame);
  dotFrame = 0;
  lockedMarker = undefined;
  dotTransition = null;
  drawnPosition = null;
}

function hideDot() {
  resetSnap();
  dot.hidden = true;
  document.documentElement.classList.remove('tracking');
}

artSurface.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || gesture) return;
  handledPointerClick = false;
  if (pendingCopy || (!editor.hidden && surface.contains(event.target))) return;
  const mouse = event.pointerType === 'mouse';
  const target = nearestMarker(event.clientX, event.clientY, mouse ? snapRadius : 20, mouse ? lockedMarker : null);
  if (!target) return;
  const {marker} = target;
  gesture = {marker, id: event.pointerId, startX: event.clientX, startY: event.clientY,
    offsetX: target.dx, offsetY: target.dy, moved: false};
  artSurface.setPointerCapture(event.pointerId);
});

artSurface.addEventListener('pointermove', event => {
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

artSurface.addEventListener('pointerup', event => {
  if (gesture?.id !== event.pointerId) return;
  const {marker, moved} = gesture;
  gesture = null;
  handledPointerClick = true;
  if (!moved) marker.click();
  if (!artSurface.matches(':hover') || !editor.hidden) {
    resetSnap();
    if (event.pointerType === 'mouse') showDot(event.clientX, event.clientY);
  }
  else updateDot();
});
// Some browsers target the original surface for the click after capture ends.
artSurface.addEventListener('click', event => {
  if (handledPointerClick && event.detail > 0) {
    handledPointerClick = false;
    event.stopImmediatePropagation();
  }
}, true);
artSurface.addEventListener('lostpointercapture', event => {
  if (gesture?.id === event.pointerId) gesture = null;
});
artSurface.addEventListener('pointerleave', resetSnap);
document.addEventListener('pointermove', event => {
  if (!event.isPrimary || artSurface.contains(event.target)) return;
  if (event.pointerType === 'mouse') showDot(event.clientX, event.clientY);
  else hideDot();
}, true);
document.documentElement.addEventListener('pointerleave', hideDot);
window.addEventListener('blur', hideDot);
