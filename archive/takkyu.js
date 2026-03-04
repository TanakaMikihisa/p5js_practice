let x = 100; // 初期化
let isforward=true;

function setup() {
  createCanvas(500, 100);
  strokeWeight(2);
}

function draw() {
  if (x >= 400 || x <= 100) {
    if (isforward) {
      isforward=false;
    } else {
      isforward=true;
      x = 100;
    }
  }

  background(220);
  circle(x, height / 2, 50);

  if (isforward) {
    x += 5;
  } else {
    x -= 5;
  }
}