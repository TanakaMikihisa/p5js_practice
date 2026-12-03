const project = viewerProject.id;
const worksEndpoint = `/api/projects/${project}/works`;
const legacyKey = `art-viewer:v1:${project}`;

export async function saveArtwork(id, work, importOnly = false) {
  if (!viewerProject.validArtwork(work)) throw new Error('Invalid artwork');
  const headers = {'Content-Type': 'application/json'};
  if (importOnly) headers['If-None-Match'] = '*';
  const response = await fetch(`${worksEndpoint}/${id}`, {
    method: 'PUT', headers, body: JSON.stringify(work)
  });
  if (!response.ok && !(importOnly && response.status === 412)) {
    throw new Error(`Save failed (${response.status})`);
  }
}

export async function loadWorks(defaults) {
  const response = await fetch(worksEndpoint, {cache: 'no-store'});
  if (response.status === 404) return {works: [], writable: false, notice: '作品を読み込んで保存するには ./deploy.sh で開いてください'};
  if (!response.ok) throw new Error(`Failed to list works (${response.status})`);
  let notice = '';
  let ids = await response.json();
  try {
    const imported = await importBrowserWorks(defaults);
    ids = [...new Set([...ids, ...imported])];
    if (imported.length) notice = 'ブラウザに保存していた作品を移行しました';
  } catch (error) {
    console.warn(error);
    notice = 'ブラウザの保存データを移行できませんでした。再読み込みすると再試行します';
    // A failed import may already have written some works.
    const updated = await fetch(worksEndpoint, {cache: 'no-store'});
    if (updated.ok) ids = await updated.json();
  }

  const loaded = await Promise.allSettled(ids.map(async id => ({id, work: await viewerProject.loadArtwork('works', id)})));
  const works = [];
  const failed = [];
  loaded.forEach((result, index) => {
    if (result.status === 'fulfilled') works.push(result.value);
    else {
      failed.push(ids[index]);
      console.warn(result.reason);
    }
  });
  if (failed.length) notice = `読み込めない作品があります (${failed.join(', ')})`;
  return {works, writable: true, notice};
}

async function importBrowserWorks(defaults) {
  const migratedKey = `${legacyKey}:files`;
  const raw = localStorage.getItem(legacyKey);
  if (!raw || localStorage.getItem(migratedKey)) return [];
  const data = JSON.parse(raw);
  const ids = [];
  if (!Array.isArray(data.samples) || data.samples.length < defaults.length || !Array.isArray(data.sources)) {
    throw new Error('Invalid browser artwork collection');
  }
  for (const [index, sample] of data.samples.entries()) {
    const base = defaults[index];
    const shared = base ? data.sources.filter(source => !source.excludedModes?.includes(index)) : [];
    const work = legacyArtwork(sample, shared, base, data.version);
    if (!viewerProject.validArtwork(work)) throw new Error(`Invalid browser artwork ${index + 1}`);
    if (base && JSON.stringify(work) === JSON.stringify(base)) continue;
    const bytes = new TextEncoder().encode(JSON.stringify([index, work]));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const id = 'legacy-' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    await saveArtwork(id, work, true);
    ids.push(id);
  }
  localStorage.setItem(migratedKey, '1');
  return ids;
}

function legacyArtwork(sample, shared, base, version) {
  const algorithm = Object.fromEntries(viewerProject.algorithm.map(({key}) =>
    [key, sample.algorithm?.[key] ?? base?.algorithm[key]]));
  const sourceDefaults = initialValues(viewerProject.parameters);
  const pieces = (sample.pieces ?? sample.vortices).map(old => {
    if (version) return old;
    const nearest = base.pieces.reduce((a, b) =>
      Math.hypot(b.x - old.x, b.y - old.y) < Math.hypot(a.x - old.x, a.y - old.y) ? b : a);
    const {x, y, rx, ry, turn} = old;
    return {...(base.pieces[old.part] ?? nearest), x, y, rx, ry, turn};
  });
  for (const source of shared) {
    const {excludedModes, ...piece} = source;
    pieces.push(version ? piece : {
      ...sourceDefaults, x: Math.round(piece.x * 720), y: Math.round(piece.y * 1280),
      rx: piece.radius, ry: piece.radius, strength: piece.strength, spacing: piece.spacing
    });
  }
  return {
    version: 1, name: base ? base.name : sample.name, algorithm,
    palette: version ? sample.palette : base.palette, pieces,
    ...(sample.stops && {stops: sample.stops}),
    ...(sample.toneName && {toneName: sample.toneName})
  };
}
