// Geometry is expressed in pixels on a 720 × 1280 portrait.
const paper = [29, 28, 28];
const inks = [
  ['1d1c1c','312222','553035','884449','b15357','ae6954','859249','4bb951','19c868','25b89d','3787d7','537eec','6aaff0','87ddd9'],
  ['1d1c1c','23212b','332d4e','494079','594b9b','7667c4','7e8cd9','83b8e3','82bfb8','778837','637724','a5b96f','b8ddc6','dfdfaf','efc171'],
  ['1d1c1c','262922','3b412b','555f31','758238','9d8343','ed705c','fa706e','ec8493','b295da','8c88ec','919fe9','a0cdec','a1e0e6','84d8df','66c2c5']
];

function clampUnit(value) {
  return Math.min(1, Math.max(0, value));
}

// A cubic B-spline mixes neighbouring inks, including at the colour stops.
function makeRamp(stops) {
  const colors = stops.map(hex => hex.match(/../g).map(byte => parseInt(byte, 16)));
  const ramp = new Float32Array(2048 * 3);
  for (let i = 0; i < 2048; i++) {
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
  // Lift midtones with a shared RGB gain to preserve hue. Leave room
  // above the brightest channel for the grain added during rendering.
  for (let i = 0; i < ramp.length; i += 3) {
    const peak = Math.max(ramp[i], ramp[i+1], ramp[i+2]);
    const midtone = Math.sin(Math.PI * peak / 255);
    const gain = 1 + .17 * midtone**2 * clampUnit((peak - 32) / 80);
    const lifted = peak * gain;
    const excess = Math.max(0, lifted - 218);
    const outputPeak = lifted - excess + 24 * (1 - Math.exp(-excess / 24));
    for (let c = 0; c < 3; c++) ramp[i+c] *= outputPeak / Math.max(1, peak);
  }
  return ramp;
}
const ramps = inks.map(makeRamp);
const bell = distance => Math.exp(-distance * distance);

// Each fan opens toward the right. Its cyan core sits just inside the
// narrow lower rim, while its upper shoulder passes slowly through red.
const fans = [
  { rim: 55, radius: 660, width: 35, tip: 8, light: 144 },
  { rim: 137, radius: 620, width: 57, tip: -30, light: 208 },
  { rim: 259, radius: 690, width: 89, tip: -85, light: 298 },
  { rim: 395, radius: 770, width: 110, tip: -140, light: 364 },
  { rim: 632, radius: 1220, width: 158, tip: -115, light: 265 }
];
function fanColumn(x, time) {
  const bands = fans.map(({rim,radius,width,tip,light}, i) => {
    const offset = x - 35;
    const edge = rim - offset*offset/radius + 5*Math.sin(x/120+i+time);
    const opening = .36 + .84*clampUnit((x-tip)/275);
    const thickness = width*opening;
    return {
      center: edge - .19*thickness,
      above: thickness*.81, below: thickness*.19,
      gain: (.42 + .58*clampUnit((x-tip)/115)) *
        (.79 + .22*bell((x-light)/123) + .12*bell((x-648)/100))
    };
  });
  // A broad carmine shoulder trails the outermost ribbon at the right edge.
  bands.push({center: 388, above: 170, below: 106, gain: .22*bell((x-740)/188)});
  return bands;
}
function fanValue(y, bands) {
  let sum = 0;
  for (const band of bands) {
    const dy = y - band.center;
    sum += band.gain * bell(dy/(dy < 0 ? band.above : band.below));
  }
  return sum;
}

function archColumn(x, time) {
  const dx = (x-361)/200;
  const bend = 3*Math.sin(x/150+time);
  return [
    [32 + 47*dx*dx/(1+.27*dx*dx) + 19*Math.sin((x-360)/104) + bend,
      41 + 10*bell(dx), 1.01*bell((x-373)/301)],
    [131 + 30*dx*dx + bend, 32, .94*bell((x-362)/187)],
    [198 + 18*dx*dx + bend, 20, .57*bell((x-355)/90)]
  ];
}
function archValue(x, y, bands) {
  let value = .55 * bell((y+5)/109) *
    (.86 + .23*Math.cos((x-92)/91));
  for (const [center,width,gain] of bands) {
    const d = (y-center)/width;
    const core = bell(d*(d>0 ? 1.07 : .82));
    // A broad Lorentzian wing carries faint violet past the Gaussian core.
    const wing = 1/(1+(d/3.2)**2);
    const band = gain * (.77*core + .23*wing);
    // Relative smoothing lets two vanishing bands converge to zero.
    const strongest = Math.max(value,band);
    const blendWidth = .18*strongest;
    if (blendWidth > 0) {
      const overlap = Math.max(0, blendWidth-Math.abs(value-band));
      value = strongest + overlap*(overlap/blendWidth)*.25;
    }
  }
  return value;
}

function islandColumn(x,time) {
  const bend = 6*Math.sin(time+x/130);
  return [
    [94-41*Math.tanh((x-191)/99)+32*bell((x-328)/56)+bend, 53, 1.02],
    [200+bend, 53, 1.14*bell((x-128)/91)],
    [16+bend, 103, 1.14*bell((x-182)/73)],
    [-39+bend, 67, .69*bell((x-365)/215)],
    [40+bend, 62, .38*bell((x-568)/175)],
    [125+bend, 74, .52*bell((x-578)/77)],
    [111+bend, 101, .16*bell((x-762)/158)],
    [274+bend, 59, .72*bell((x+36)/102)]
  ];
}
function islandValue(y, lobes) {
  let field = 0;
  for (const [center,width,gain] of lobes) field += gain*bell((y-center)/width);
  return field / 1.39;
}

// Periodic grain tile with independent luminance and chroma components.
// Fixing the seed keeps grain stationary while the colour bands move.
const grainSize = 256;
const grainTile = new Float32Array(grainSize*grainSize*3);
let grainSeed = 324251;
function randomGrain() {
  grainSeed = (Math.imul(1664525,grainSeed)+1013904223) >>> 0;
  return grainSeed/4294967296 - .5;
}
for (let i=0; i<grainTile.length; i+=3) {
  const luma = 9*(randomGrain()+randomGrain()+randomGrain());
  for (let c=0; c<3; c++) grainTile[i+c] = luma + 5*randomGrain();
}

// Twist small elliptical regions of the existing colour field. Stretching
// the rotation along the ribbon draws its colours together into a curled tip.
const curls = [
  [
    {x:172, y:530, rx:155, ry:51, turn:-2.55},
    {x:470, y:469, rx:120, ry:43, turn:1.65},
    {x:109, y:325, rx:104, ry:44, turn:-2.6},
    {x:98, y:201, rx:76, ry:35, turn:-1.7}
  ],
  [
    {x:548, y:83, rx:105, ry:36, turn:2.36},
    {x:240, y:143, rx:77, ry:27, turn:-2.0},
    {x:400, y:200, rx:45, ry:16, turn:1.75}
  ],
  [
    {x:188, y:186, rx:95, ry:55, turn:-2.55},
    {x:368, y:105, rx:70, ry:42, turn:1.8},
    {x:608, y:113, rx:93, ry:52, turn:-2.35}
  ]
];

const columnBuilders = [fanColumn, archColumn, islandColumn];

function paint(out, width, height, mode, seconds) {
  const ramp = ramps[mode];
  const time = seconds*.24;
  // Cache columns for displaced lookups in reference coordinates.
  const columns = Array.from({length: 721}, (_,x) => columnBuilders[mode](x,time));
  const flow = curls[mode].map(curl => ({
    ...curl, angle: curl.turn*(1+.17*Math.sin(time*2.5+curl.x*.023))
  }));
  for (let col=0; col<width; col++) {
    const x = (col+.5)*720/width;
    for (let row=0; row<height; row++) {
      const y = (row+.5)*1280/height;
      // Subpixel-scale displacement breaks up an otherwise perfect contour.
      const grain = 3*((row%grainSize)*grainSize+col%grainSize);
      let sampleX = x;
      let sampleY = y + .11*grainTile[grain] +
        1.5*Math.sin(x/39+y/31)*Math.sin(y/54-x/79);
      for (const curl of flow) {
        const dy = (sampleY-curl.y)/curl.ry;
        // Shear the curl along the rising wave so the crest leans into a point.
        const lean = .60;
        const dx = (sampleX-curl.x)/curl.rx + lean*dy;
        const angle = curl.angle*Math.exp(-1.45*(dx*dx+dy*dy));
        if (Math.abs(angle) < Number.EPSILON) continue;
        const sine = Math.sin(angle), cosine = Math.cos(angle);
        const rotatedY = dx*sine+dy*cosine;
        sampleX = curl.x + curl.rx*(dx*cosine-dy*sine-lean*rotatedY);
        sampleY = curl.y + curl.ry*rotatedY;
      }
      const bands = columns[Math.max(0,Math.min(720,Math.round(sampleX)))];
      let value;
      if (mode===0) value = fanValue(sampleY,bands);
      else if (mode===1) value = archValue(sampleX,sampleY,bands);
      else value = islandValue(sampleY,bands);
      // Fade colour and grain together according to local wave strength.
      const fade = value/(value+.009);
      const index = 3*Math.round(clampUnit(value)*2047);
      const pixel = 4*(row*width+col);
      for(let c=0; c<3; c++) {
        const ink = ramp[index+c] + grainTile[grain+c]*(.60+.65*clampUnit(value));
        out[pixel+c] = paper[c] + fade*(ink-paper[c]);
      }
      out[pixel+3]=255;
    }
  }

}
let waveMode=0, frameBuffer;
function setup(){
  pixelDensity(1);
  createCanvas(windowWidth,windowHeight);
  frameRate(15);
  resizeField();
  const select=document.getElementById('preset');
  if(select)select.onchange=()=>waveMode=Number(select.value);
}
function resizeField(){
  const h=Math.min(height,width*16/9,640);
  frameBuffer=createImage(Math.max(1,Math.round(h*9/16)),Math.max(1,Math.round(h)));
}
function draw(){
  frameBuffer.loadPixels();
  paint(frameBuffer.pixels,frameBuffer.width,frameBuffer.height,waveMode,millis()/1000);
  frameBuffer.updatePixels();
  background(...paper);
  const h=Math.min(height,width*16/9), w=h*9/16;
  image(frameBuffer,(width-w)/2,(height-h)/2,w,h);
}
function keyPressed(){
  if(['1','2','3'].includes(key)){
    waveMode=Number(key)-1;
    const select=document.getElementById('preset');
    if(select)select.value=String(waveMode);
  }
}
function windowResized(){resizeCanvas(windowWidth,windowHeight);resizeField();}
