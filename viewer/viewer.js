import {loadWorks, saveArtwork} from './storage.js';
import {bindCapture} from './capture.js';

const art = document.querySelector('#art');
const context = art.getContext('2d');
const frame = context.createImageData(art.width, art.height);
const graph = document.querySelector('#levels').getContext('2d');
const bins = new Uint32Array(56);
const playButton = document.querySelector('#play');
const presets = document.querySelector('#presets');
const statusLine = document.querySelector('#status');
const saveButton = document.querySelector('#save');
const defaults = await viewerProject.loadSamples().catch(error => {
  statusLine.textContent = 'サンプルを読み込めませんでした';
  throw error;
});
const {works, writable, notice} = await loadWorks(defaults).catch(error => {
  console.error(error);
  return {works: [], writable: false, notice: '作品一覧を読み込めませんでした。再読み込みしてください'};
});
const samples = [...structuredClone(defaults), ...works.map(({work}) => structuredClone(work))];
const workIds = [...defaults.map(() => null), ...works.map(({id}) => id)];
const savedWorks = new Map(works.map(({id, work}) => [id, work]));
const draftIds = new WeakMap();
const toneStrip = document.querySelector('#color-tones');
const tones = defaults.map(({name, palette, stops}) => ({name, palette, stops}));
try {
  const stored = JSON.parse(localStorage.getItem(`art-viewer:v1:${viewerProject.id}:tones`) ?? '[]');
  for (const tone of stored) {
    if (typeof tone?.name === 'string' && tone.name.trim() && validPalette(tone.palette) && validStops(tone)) tones.push(tone);
  }
} catch {
  console.warn('保存した色調を読み込めませんでした');
}
function stopPositions({palette, stops}) {
  return stops ?? palette.map((_, i) => i / (palette.length - 1));
}

function markEdited() {
  if (writable) statusLine.textContent = '未保存';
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
let selected = 0;
let elapsed = 0;
let started = performance.now();
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let nextFrame;

function currentSeconds() {
  return (elapsed + (playing ? performance.now() - started : 0)) / 1000;
}

function render() {
  drawProject(frame.data, currentSeconds(), [], samples[selected]);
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
  const {palette, stops} = defaults[0];
  return {version: 1, name, algorithm: initialValues(viewerProject.algorithm), palette: [...palette], pieces: [],
    ...(stops && {stops: [...stops]})};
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
  const {name} = sample;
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
    if (selected < defaults.length) samples[selected] = structuredClone(defaults[selected]);
    selected = index;
    button.setAttribute('aria-pressed', 'true');
    showSample();
    updateSaveStatus();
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
  art.setAttribute('aria-label', name);
  updateWorkCard(selected);
  if (writable) statusLine.textContent = '未保存';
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

function addMarker(point, ripple = false) {
  const marker = document.createElement('button');
  positions.set(marker, point);
  marker.className = ripple ? 'marker' : 'marker vortex';
  marker.setAttribute('aria-label', '構成物を調整');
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
  for (const piece of sample.pieces) addMarker(piece);
  const presetName = document.querySelector('#sample-name');
  const isSample = selected < defaults.length;
  presetName.textContent = isSample ? sample.name : '';
  nameInput.hidden = isSample;
  nameInput.value = sample.name;
  art.setAttribute('aria-label', sample.name);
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
  samples[selected].pieces.push(source);
  const marker = addMarker(source, copy?.ripple ?? (selected < defaults.length));
  cancelCopyPlacement();
  if (!copy) marker.click();
  markEdited();
  refresh();
};

document.querySelector('#duplicate').onclick = () => {
  pendingCopy = {source: structuredClone(activeSource), ripple: !activeMarker.classList.contains('vortex')};
  closeEditor();
  resetSnap();
  artSurface.classList.add('placing-copy');
  surface.setAttribute('aria-label', '複製先を選ぶ');
  surface.focus({preventScroll: true});
};

document.querySelector('#remove').onclick = () => {
  const list = samples[selected].pieces;
  list.splice(list.indexOf(activeSource), 1);
  activeMarker.remove();
  closeEditor();
  surface.focus({preventScroll: true});
  markEdited();
  refresh();
};

function baseline(index) {
  return defaults[index] ?? savedWorks.get(workIds[index]);
}

function updateSaveStatus() {
  if (!writable) {
    statusLine.textContent = notice;
    return;
  }
  const current = samples[selected];
  statusLine.textContent = JSON.stringify(current) === JSON.stringify(baseline(selected)) ? '' : '未保存';
}

function updateWorkCard(index) {
  const {name} = samples[index];
  const button = cards[index];
  button.querySelector('.card-name').textContent = name;
  button.setAttribute('aria-label', name);
  drawThumbnail(index);
}

document.querySelector('#reset').onclick = () => {
  closeEditor();
  const original = baseline(selected);
  samples[selected] = original ? structuredClone(original) : newWork(samples[selected].name);
  if (selected >= defaults.length) updateWorkCard(selected);
  showSample();
  updateSaveStatus();
  refresh();
};

saveButton.onclick = async () => {
  if (document.activeElement === nameInput) nameInput.blur();
  const index = selected;
  const draft = samples[index];
  const snapshot = structuredClone(draft);
  const id = workIds[index] ?? draftIds.get(draft) ?? crypto.randomUUID();
  draftIds.set(draft, id);
  saveButton.disabled = true;
  statusLine.textContent = '保存中';
  try {
    await saveArtwork(id, snapshot);
    savedWorks.set(id, snapshot);
    if (index < defaults.length) {
      const stillEditing = selected === index && samples[index] === draft;
      const work = stillEditing ? structuredClone(draft) : structuredClone(snapshot);
      const workIndex = samples.push(work) - 1;
      workIds[workIndex] = id;
      addWorkButton(work, workIndex);
      if (!stillEditing) return;
      cards[workIndex].click();
      cards[workIndex].scrollIntoView({block: 'nearest', inline: 'nearest'});
      if (selected === workIndex) nameInput.focus({preventScroll: true});
    } else {
      workIds[index] = id;
      if (selected !== index) return;
    }
    statusLine.textContent = JSON.stringify(samples[selected]) === JSON.stringify(snapshot) ? '保存しました' : '保存後の変更があります';
  } catch (error) {
    console.error(error);
    statusLine.textContent = '作品を保存できませんでした。再度お試しください';
  } finally {
    saveButton.disabled = false;
  }
};
showSample();
saveButton.disabled = !writable;
statusLine.textContent = notice;
refresh();
bindCapture(art, () => samples[selected], currentSeconds, viewerProject.createRenderer);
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
