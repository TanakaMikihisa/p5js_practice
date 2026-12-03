// One continuous scalar field, two shapes: radial waves and soft clouds.
// Coordinates are normalized to the canvas; sources may be outside it.
const presets = [
  { colors: ['#171519','#824346','#e16e70','#24d96a','#3565ed','#a2f1ff'],
    origins: [[-.18,-.18],[.85,-.30]], frequency: 13, warp: .18, speed: .42, cloud: 0, extent: .67, scale: [1.05,.65] },
  { colors: ['#171519','#45318d','#7370ee','#a7d9ff','#628b32','#fff2ba'],
    origins: [[.50,-.06],[.89,-.21]], frequency: 15, warp: .12, speed: .32, cloud: 0, extent: .39, scale: [1.0,.63] },
  { colors: ['#171519','#465422','#b1bd55','#ff686e','#8881ff','#c7faff'],
    origins: [[.12,.03],[.48,-.08],[.86,.02]], frequency: 9, warp: .26, speed: .28, cloud: 1, extent: .42, scale: [1.15,.72] }
];
const vertexSource = `
attribute vec3 aPosition;
attribute vec2 aTexCoord;
varying vec2 uv;
void main(){uv=aTexCoord;gl_Position=vec4(aPosition.xy*2.0-1.0,0.,1.);}
`;
const fragmentSource = `
precision mediump float;
varying vec2 uv;
uniform float time, aspect, frequency, warp, cloud, extent;
uniform vec2 scaleXY;
uniform int count;
uniform vec2 origins[8];
uniform vec3 colors[6];
vec3 palette(float x){
  x=clamp(x,0.,1.)*5.;
  vec3 c=colors[0];
  for(int i=0;i<5;i++){
    c=mix(c,colors[i+1],smoothstep(float(i),float(i+1),x));
  }
  return c;
}
void main(){
  vec2 p=vec2(uv.x,uv.y);
  vec2 q=p;
  q.x+=warp*(.55*sin(p.y*8.+time)+.25*sin(p.x*9.-time*.7));
  q.y+=warp*(.55*sin(p.x*7.-time*.8)+.25*cos(p.y*9.+time));
  float waves=0., density=0.;
  for(int i=0;i<8;i++){
    if(i<count){
      vec2 o=origins[i]+.025*vec2(sin(time+float(i)*2.),cos(time*.8+float(i)*1.7));
      vec2 d=(q-o)*vec2(aspect,1.)/scaleXY;
      float r=length(d);
      float crest=pow(.5+.5*cos(r*frequency-time*1.6),2.2);
      waves=max(waves,crest*exp(-r*r*1.8));
      density+=exp(-dot(d,d)*13.);
    }
  }
  float v=mix(waves,clamp(density*.85,0.,1.),cloud);
  float mask=1.-smoothstep(extent*.38,extent,p.y+.055*sin(p.x*9.+time));
  v=clamp(v*mask,0.,1.);
  gl_FragColor=vec4(palette(v),1.);
}
`;
let art, selected=0;
function setup(){
  createCanvas(windowWidth,windowHeight,WEBGL);
  pixelDensity(1); noStroke();
  art=createShader(vertexSource,fragmentSource);
  document.getElementById('preset').addEventListener('change',e=>selected=Number(e.target.value));
}
function renderField({colors,origins,frequency=12,warp=.15,speed=.4,cloud=0,extent=.6,scale=[1,1]}, seconds){
  if(!Array.isArray(origins)||origins.length<1||origins.length>8) throw new Error('Provide 1–8 origins');
  if(colors.length!==6) throw new Error('Provide six palette stops');
  shader(art);
  art.setUniform('time',seconds*speed);
  art.setUniform('aspect',width/height);
  art.setUniform('frequency',frequency);
  art.setUniform('warp',warp);
  art.setUniform('cloud',cloud);
  art.setUniform('extent',extent);
  art.setUniform('scaleXY',scale);
  art.setUniform('count',origins.length);
  art.setUniform('origins',Array.from({length:8},(_,i)=>origins[i]||[0,0]).flat());
  art.setUniform('colors',colors.flatMap(hex=>{const c=color(hex);return [red(c)/255,green(c)/255,blue(c)/255];}));
  rect(0,0,width,height);
}
function draw(){renderField(presets[selected],millis()/1000);}
function windowResized(){resizeCanvas(windowWidth,windowHeight);}
function keyPressed(){if(['1','2','3'].includes(key)){selected=Number(key)-1;document.getElementById('preset').value=String(selected);}}
