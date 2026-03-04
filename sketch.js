function setup() {
  createCanvas(1000, 1000)
  frameRate(60)
  
  createLoop({
      duration: 3 
  })
  
  animLoop.noiseFrequency(0.4)
  background(255)
  strokeWeight(0);
}

const start = 180
const interval = 180
const interval2 = 100
const end = 

function draw() {
  translate(width / 2, height / 2)
  const x = cos(animLoop.theta) * width / 5 - width / 5
  const y = animLoop.noise() * height / 5
  const t = animLoop.progress
  let r, g, b
  
  if (t < 0.4) {
    let normT = t / 0.4
    r = lerp(start, interval, normT)
    g = lerp(start, end, normT)
    b = lerp(start, end, normT)
  } else if (t < 0.6) {
    let normT = (t - 0.4) / 0.2
    r = lerp(interval, end, normT)
    g = lerp(end, interval2, normT)
    b = lerp(end, start, normT)
  } else if (t < 0.8) {
    let normT = (t - 0.6) / 0.2
    r = end
    g = lerp(interval2, start, normT)
    b = lerp(start, interval2, normT)
  } else {
    let normT = (t - 0.8) / 0.2
    r = lerp(end, start, normT)
    g = start
    b = lerp(interval2, start, normT)
  }

  fill(r, g, b)
  ellipse(x, y, 40, 40)
}