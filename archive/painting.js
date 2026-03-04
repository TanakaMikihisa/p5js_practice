function setup() {
    createCanvas(500, 500);
    background(220);
    stroke(255,127,0); 
  }
  
  function draw() {
    if (mouseIsPressed) {
      fill(255, 127, 0);
      circle(mouseX, mouseY, 10);
    }
  }
  