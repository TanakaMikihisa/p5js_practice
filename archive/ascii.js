// https://www.tetoki.eu/asciiart/
// グローバルモード。setup/draw 内の this がスケッチになるので AsciiArt(this) で渡す

let img
let asciiArt
let asciiArray
let colorGrid
let asciiCols
let asciiRows
const fontSize = 12
// 画像より暗く見えるので色を明るくする（1.0 = そのまま、1.3〜1.5 程度で明るめに）
const brightnessBoost = 1.4

function preload() {
  img = loadImage('assets/DSC_2170.jpeg')
}

// 縦1 : 横4 の比率
const canvasW = 1200
const canvasH = canvasW / 4  // 300

function setup() {
  createCanvas(canvasW, canvasH)
  background(0)
  asciiArt = new this.AsciiArt(this, 'monospace', fontSize, NORMAL)
  asciiCols = 120
  asciiRows = asciiCols / 4  // 30（縦横比 1:4 に合わせる）
  asciiArray = asciiArt.convert(img, asciiCols, asciiRows)
  // 各 ASCII セルに対応する画像の色をサンプリング
  const buf = createGraphics(asciiCols, asciiRows)
  buf.pixelDensity(1)
  buf.image(img, 0, 0, asciiCols, asciiRows)
  buf.loadPixels()
  colorGrid = []
  for (let g = 0; g < asciiCols; g++) {
    colorGrid[g] = []
    for (let c = 0; c < asciiRows; c++) {
      const i = (c * asciiCols + g) * 4
        const clamp = (v) => Math.min(255, Math.round(v * brightnessBoost))
        colorGrid[g][c] = [
          clamp(buf.pixels[i]),
          clamp(buf.pixels[i + 1]),
          clamp(buf.pixels[i + 2])
        ]
    }
  }
}

function draw() {
  background(0)
  textFont('monospace')
  textSize(fontSize)
  textAlign(CENTER, CENTER)
  if (asciiArray && colorGrid) {
    const cellW = width / asciiCols
    const cellH = height / asciiRows
    for (let c = 0; c < asciiRows; c++) {
      for (let g = 0; g < asciiCols; g++) {
        const [r, grn, b] = colorGrid[g][c]
        fill(r, grn, b)
        noStroke()
        const x = 0.5 * cellW + g * cellW
        const y = 0.5 * cellH + c * cellH
        text(asciiArray[g][c], x, y)
      }
    }
  }
}
