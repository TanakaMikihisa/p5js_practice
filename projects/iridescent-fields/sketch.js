// Coordinates cover the reference's 9:16 portrait. Phase and visibility
// are independent, so a receding band can keep its blue and cyan interior.
const paper = [29, 28, 28];
const stops = [
  [[0,'302123'],[.14,'632f33'],[.29,'ab5157'],[.45,'99914f'],[.54,'42c860'],[.64,'21bf8b'],[.76,'5284ea'],[.87,'668efb'],[.96,'a1f0f4'],[1,'cdfafb']],
  [[0,'27212f'],[.17,'493687'],[.35,'756acc'],[.51,'93c5fc'],[.62,'b8edee'],[.72,'687837'],[.79,'5a7029'],[.90,'ddf9eb'],[.96,'ebfbf1'],[1,'f8d38b']],
  [[0,'272823'],[.16,'596131'],[.28,'859345'],[.39,'f66b68'],[.51,'e57d99'],[.63,'9185ee'],[.73,'9fa8ff'],[.87,'bef7fc'],[.95,'a4e7e8'],[1,'7bc1c8']]
];
function smoothStep(a,b,x){
  const u=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return u*u*(3-2*u);
}
const palettes=stops.map(list=>{
  const colors=list.map(([pos,hex])=>[pos,hex.match(/../g).map(c=>parseInt(c,16))]);
  return Array.from({length:1024},(_,k)=>{
    const p=k/1023;
    const i=Math.max(1,colors.findIndex(s=>s[0]>=p));
    const [a,v]=colors[i-1], [b,w]=colors[i];
    const f=smoothStep(a,b,p);
    return v.map((c,j)=>c+(w[j]-c)*f);
  });
});
function paint(out,width,height,mode,seconds){
  const {sin,cos,exp,hypot,pow}=Math;
  const palette=palettes[mode];
  const rows=Math.min(height,Math.ceil(height*[.54,.21,.29][mode]));
  for(let col=0;col<width;col++){
    const x=(col+.5)/width;
    const bow=.068*exp(-((x-.50)**2)/.068);
    const archEdge=.103+.072*exp(-((x-.5)**2)/.14)+.014*sin(8*x+.3);
    const center=.110-.124*x+.023*sin(6.5*x+.4)+.018*sin(15*x+.2*seconds);
    for(let row=0;row<rows;row++){
      const y=(row+.5)/height;
      let color=0, opacity=0;
      if(mode===0 && y<.54){
        const u=(x+.11)/1.49;
        const v=(y+.095+.023*sin(5*x+6*y+.18*seconds))/.615;
        const r=hypot(u,v);
        const phase=5.7*pow(r+.018,.62)+.19*sin(5*x-9*y+.17*seconds)+.22*sin(3*x+12*y)-.082*seconds;
        const crest=.5+.5*cos(2*Math.PI*phase);
        color=pow(crest,.76)*(.78+.22*(.5+.5*sin(9*x+12*y+phase)));
        opacity=1-smoothStep(.944,.995,r);
      }else if(mode===1 && y<.21){
        const localY=y+bow+.013*sin(8*x+15*y+.18*seconds);
        const phase=localY/.077+.12*sin(6*x+17*y)-.067*seconds;
        const crest=.5+.5*cos(2*Math.PI*phase);
        const core=exp(-((x-.50)**2)/.12);
        color=pow(crest,.72)*(.43+.57*core)*(.95+.05*cos(24*y));
        opacity=(1-smoothStep(archEdge-.020,archEdge+.014,y))*
          (1-smoothStep(.60,1.07, Math.abs(x-.5)*1.18+y*3.5)) *
          (1-smoothStep(.49,.64,Math.abs(x-.50)+.18*y));
      }else if(mode===2 && y<.29){
        const bend=.018*sin(10*x+22*y+.21*seconds);
        const dy=y-center-bend;
        const bridge=.86*exp(-((dy/.057)**2));
        const island=(cx,cy,rx,ry,amp)=>amp*exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2));
        const field=bridge*(.87+.13*cos(13*x-20*y))+island(.17,.167,.13,.054,.95)+island(.34,.018,.115,.096,1.15)+
          island(.80,.046,.31,.055,.76)+island(-.06,.217,.12,.064,.63);
        color=smoothStep(.055,1.52,field);
        opacity=smoothStep(.032,.19,field);
      }
      const c=palette[Math.round(Math.min(1,color)*1023)];
      let h=Math.imul(col+1,374761393)+Math.imul(row+1,668265263);
      h=Math.imul(h^(h>>>13),1274126177);
      const grain=(((h>>>0)/4294967296)-.5)*12*opacity;
      const offset=4*(row*width+col);
      for(let j=0;j<3;j++)out[offset+j]=paper[j]+opacity*(c[j]-paper[j])+grain;
      out[offset+3]=255;
    }
  }
  for(let i=rows*width*4;i<out.length;i+=4){
    out[i]=paper[0];out[i+1]=paper[1];out[i+2]=paper[2];out[i+3]=255;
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
