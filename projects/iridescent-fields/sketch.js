function makeRamp(stops, positions) {
  const colors = stops.map(hex => hex.slice(1).match(/../g).map(byte => parseInt(byte, 16)));
  const ramp = new Float32Array(2048 * 3);
  let segment = 0;
  for (let i = 0; i < 2048; i++) {
    if (positions) {
      const position = i / 2047;
      while (segment < positions.length - 2 && position > positions[segment + 1]) segment++;
      const weight = (position - positions[segment]) / (positions[segment + 1] - positions[segment]);
      for (let channel = 0; channel < 3; channel++) {
        const a = colors[segment][channel];
        ramp[i*3+channel] = a + (colors[segment + 1][channel] - a) * weight;
      }
      continue;
    }
    const position = i / 2047 * (colors.length - 1);
    const index = Math.floor(position);
    const t = position - index;
    const weights = [(1-t)**3, 4-6*t*t+3*t**3, 1+3*t+3*t*t-3*t**3, t**3];
    for (let k = 0; k < 4; k++) {
      const color = colors[Math.max(0, Math.min(colors.length-1, index+k-1))];
      for (let channel = 0; channel < 3; channel++) {
        ramp[i*3+channel] += weights[k] * color[channel] / 6;
      }
    }
  }
  return ramp;
}

// Each component contributes the same curved wave under an elliptical envelope.
function createRenderer(width, height) {
  const field = new Float32Array(width * height);
  const noise = new Float32Array(field.length);
  const usedRampEntries = new Uint8Array(2048);
  let lastSeed, lastPalette, ramp;
  return (pixels, seconds, sources, sample, usedColors) => {
    const settings = sample.algorithm;
    const paletteKey = sample.palette.join('') + ':' + (sample.stops?.join(',') ?? '');
    if (paletteKey !== lastPalette) {
      lastPalette = paletteKey;
      ramp = makeRamp(sample.palette, sample.stops);
    }
    if (lastSeed !== settings.seed) {
      lastSeed = settings.seed;
      let state = settings.seed;
      for (let i = 0; i < noise.length; i++) {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        noise[i] = state / 4294967296 - .5;
      }
    }
    if (usedColors) usedRampEntries.fill(0);
    field.fill(0);
    for (const piece of [...sample.pieces, ...sources]) {
      const radians = (piece.angle + settings.angle) * Math.PI / 180;
      const c = Math.cos(radians), s = Math.sin(radians);
      const extentX = Math.hypot(piece.rx*c, piece.ry*s);
      const extentY = Math.hypot(piece.rx*s, piece.ry*c);
      const left = Math.max(0, Math.floor((piece.x-extentX)*width/720));
      const right = Math.min(width, Math.ceil((piece.x+extentX)*width/720));
      const top = Math.max(0, Math.floor((piece.y-extentY)*height/1280));
      const bottom = Math.min(height, Math.ceil((piece.y+extentY)*height/1280));
      const phase = piece.phase / 360 - seconds * settings.speed * piece.rate;
      for (let row = top; row < bottom; row++) {
        const dy = (row+.5)*1280/height - piece.y;
        for (let col = left; col < right; col++) {
          const dx = (col+.5)*720/width - piece.x;
          const u = (dx*c + dy*s) / piece.rx;
          const v = (-dx*s + dy*c) / piece.ry;
          const r2 = u*u + v*v;
          if (r2 >= 1) continue;
          const distance = piece.ry * ((1-piece.radial)*v + piece.radial*Math.sqrt(r2) - piece.turn*u*u);
          const crest = .5 + .5*Math.cos(2*Math.PI*(distance/piece.spacing + phase));
          field[row*width+col] += piece.strength * (1-r2)**2 * crest**piece.sharpness;
        }
      }
    }
    for (let i = 0; i < field.length; i++) {
      const value = Math.min(1, field[i]*settings.exposure);
      const stop = 3*Math.round(value*2047);
      if (usedColors && value > 0) usedRampEntries[stop / 3] = 1;
      const grain = 16*noise[i]*settings.grain;
      for (let k = 0; k < 3; k++) pixels[4*i+k] = (ramp[stop+k]+grain)*Math.sqrt(value);
      pixels[4*i+3] = 255;
    }
    if (usedColors) {
      usedColors.clear();
      const last = sample.palette.length - 1;
      for (let slot = 0; slot < usedRampEntries.length; slot++) {
        if (!usedRampEntries[slot]) continue;
        const position = slot / 2047 * last;
        // Positive weights of the same cubic interpolation used by makeRamp.
        const first = Math.max(0, Math.floor(position) - 1);
        const end = Math.min(last, Math.ceil(position) + 1);
        for (let i = first; i <= end; i++) usedColors.add(sample.palette[i].toLowerCase());
      }
    }
  };
}
let waveMode=0, frameBuffer, drawField, presetsForSketch;
function setup(){
  pixelDensity(1);
  createCanvas(windowWidth,windowHeight);
  frameRate(15);
  resizeField();
  noLoop();
  const select = document.getElementById('preset');
  viewerProject.loadSamples().then(samples => {
    presetsForSketch = samples;
    select.replaceChildren(...samples.map(({name}, i) => new Option(`${String(i + 1).padStart(2, '0')} — ${name}`, i)));
    select.disabled = false;
    select.onchange = () => waveMode = Number(select.value);
    loop();
  }).catch(error => {
    select.replaceChildren(new Option('サンプルを読み込めませんでした'));
    console.error(error);
  });
}
function resizeField(){
  const h=Math.min(height,width*16/9,640);
  frameBuffer=createImage(Math.max(1,Math.round(h*9/16)),Math.max(1,Math.round(h)));
  drawField = createRenderer(frameBuffer.width, frameBuffer.height);
}
function draw(){
  if (!presetsForSketch) return;
  frameBuffer.loadPixels();
  drawField(frameBuffer.pixels, millis()/1000, [], presetsForSketch[waveMode]);
  frameBuffer.updatePixels();
  background(0);
  const h=Math.min(height,width*16/9), w=h*9/16;
  image(frameBuffer,(width-w)/2,(height-h)/2,w,h);
}
function keyPressed(){
  if(/^[1-9]$/.test(key) && Number(key) <= presetsForSketch?.length){
    waveMode=Number(key)-1;
    const select=document.getElementById('preset');
    if(select)select.value=String(waveMode);
  }
}
function windowResized(){resizeCanvas(windowWidth,windowHeight);resizeField();}
