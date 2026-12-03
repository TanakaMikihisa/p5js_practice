function range(key, label, min, max, step, initial) {
  return {key, label, min, max, step, initial};
}
const workControls = [
  range('angle', '全体角度 °', -180, 180, 1, 0),
  range('speed', '時間倍率', 0, 3, .05, 1),
  range('exposure', '発色', .2, 2, .05, 1),
  range('grain', '粒子量', 0, 3, .05, 1),
  range('seed', '粒子シード', 0, 65535, 1, 241)
];
const pieceControls = [
  range('x', '横位置', 0, 720, 1, 360),
  range('y', '縦位置', 0, 1280, 1, 640),
  range('angle', '角度 °', -180, 180, 1, 0),
  range('rx', '横半径', 10, 1600, 1, 225),
  range('ry', '縦半径', 10, 1280, 1, 225),
  range('strength', '強さ', .05, 2, .05, .95),
  range('spacing', '波長', 10, 600, 1, 68),
  range('radial', '円形度', 0, 1, .01, 1),
  range('turn', '曲がり', -5, 5, .01, 0),
  range('phase', '位相 °', -180, 180, 1, 0),
  range('rate', '周波数 Hz', -2, 2, .01, .35),
  range('sharpness', '峰の鋭さ', .25, 6, .05, 2)
];
function initialValues(controls) {
  return Object.fromEntries(controls.map(p => [p.key, p.initial]));
}

function validPalette(palette) {
  return Array.isArray(palette) && palette.length >= 2 &&
    palette.every(color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color));
}

function validStops({palette, stops}) {
  return stops === undefined || (Array.isArray(stops) && stops.length === palette.length &&
    stops[0] === 0 && stops.at(-1) === 1 &&
    stops.every((stop, i) => Number.isFinite(stop) && (i === 0 || stop > stops[i - 1])));
}

function within(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

function validParameters(object, parameters) {
  return object && parameters.every(p => within(object[p.key], p.min, p.max));
}

function validArtwork(work) {
  return work?.version === 1 && typeof work.name === 'string' && work.name.trim() &&
    validParameters(work.algorithm, workControls) && validPalette(work.palette) && validStops(work) &&
    Array.isArray(work.pieces) && work.pieces.every(piece => validParameters(piece, pieceControls));
}

const artworkId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const projectRoot = new URL('.', document.currentScript.src);

async function loadArtwork(group, id) {
  if (typeof id !== 'string' || !artworkId.test(id)) throw new Error('Invalid artwork ID');
  const url = new URL(`${group}/${id}/work.json`, projectRoot);
  const response = await fetch(url, {cache: 'no-store'});
  if (!response.ok) throw new Error(`Failed to load ${url.pathname}`);
  const work = await response.json();
  if (!validArtwork(work)) throw new Error(`Invalid artwork at ${url.pathname}`);
  return work;
}

async function loadSamples() {
  const response = await fetch(new URL('samples/index.json', projectRoot), {cache: 'no-store'});
  if (!response.ok) throw new Error('Failed to load the sample index');
  const ids = await response.json();
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) {
    throw new Error('Invalid sample index');
  }
  return Promise.all(ids.map(id => loadArtwork('samples', id)));
}

const viewerProject = {
  id: 'iridescent-fields',
  algorithm: workControls,
  parameters: pieceControls,
  validArtwork,
  loadArtwork,
  loadSamples,
  createRenderer
};
