const inks = [
  ['b8cecf', 'ac9b9b', 'b8807e', 'cf7c7a', 'e97e7e', 'fc7f80', 'ff8281', 'ff8881', 'ff9883', 'ffb183', 'decf7f', 'a8f07a', '5fff7a', '20ff8f', '1cf4b3', '36d8d1', '49bcec', '54a6ff', '60a5ff', '6db2ff', '7dc5fd', '9ce4f5'],
  ['b6b6b1', '858586', '62626b', '5a5875', '635d9a', '7062cb', '7c66f4', '866cff', '8e79ff', '9493ff', '9eb5ff', 'acdbff', 'b4f7ff', 'a6ebff', '8cc8c0', '74a560', '6b952a', '88b15b', 'b3e1bd', 'd2fffe', 'e2ffff', 'eaf9ea', 'f0e6bb', 'f5cf84'],
  ['a29ab7', '969890', '909c72', '93aa63', '98bb5a', '9fca51', 'abd14e', 'bfcc53', 'dcc05a', 'f9b261', 'ffa669', 'ff9a71', 'ff8f7c', 'ff9198', 'ff9ac1', 'e79eeb', 'ba9bff', 'a19eff', 'a2b0ff', 'b2c9ff', 'c8e5ff', 'c3f3fa']
];

// All artistic inputs are declared here; preset identity never enters the renderer.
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
const sampleRecipes = [
  {name: 'Spectrum waves', angle: -18, pieces: [
    {x: 212, y: 0, rx: 577, ry: 10, angle: 10, spacing: 14, turn: -4.79, phase: -172, strength: 0.05, sharpness: 2.6},
    {x: 184, y: 156, rx: 569, ry: 138, angle: 1, spacing: 206, turn: -2.27, phase: 119, strength: 1.2, sharpness: 4.8},
    {x: 143, y: 94, rx: 344, ry: 395, angle: -3, spacing: 347, turn: -0.28, phase: -116, strength: 0.95, sharpness: 4.05},
    {x: 305, y: 355, rx: 619, ry: 273, angle: -11, spacing: 251, turn: -1.22, phase: 129, strength: 0.95, sharpness: 2.4},
    {x: 321, y: 533, rx: 544, ry: 218, angle: -7, spacing: 600, turn: -1.43, phase: 115, strength: 1.25, sharpness: 1.6},
    {x: 717, y: 193, rx: 334, ry: 562, angle: 75, spacing: 600, turn: -1.92, phase: -71, strength: 0.45, sharpness: 0.3},
    {x: 692, y: 216, rx: 262, ry: 58, angle: -41, spacing: 406, turn: -2.88, phase: -94, strength: 2, sharpness: 2.5},
    {x: 423, y: 494, rx: 321, ry: 41, angle: 0, spacing: 157, turn: 4.46, phase: -86, strength: 1, sharpness: 1.25, rate: 0.02},
    {x: 112, y: 0, rx: 140, ry: 62, angle: -3, spacing: 188, turn: -0.69, phase: -98, strength: 1.85, sharpness: 3.1, rate: 0.02},
    {x: 455, y: 20, rx: 103, ry: 218, angle: 54, spacing: 433, turn: -3.62, phase: -169, strength: 0.4, sharpness: 1.5},
    {x: 266, y: 26, rx: 199, ry: 259, angle: -25, spacing: 97, turn: -0.27, phase: 33, strength: 0.7, sharpness: 0.9},
    {x: 145, y: 582, rx: 235, ry: 53, angle: 9, spacing: 266, turn: -1.01, phase: -82, strength: 2, sharpness: 3.75},
    {x: 92, y: 377, rx: 137, ry: 32, angle: 13, spacing: 151, turn: -0.04, phase: -29, strength: 0.3, sharpness: 1.15, rate: 0.02},
    {x: 497, y: 514, rx: 1587, ry: 1280, angle: 33, spacing: 600, turn: 1.28, phase: 20, strength: 0.05, sharpness: 0.65},
    {x: 530, y: 573, rx: 1548, ry: 1280, angle: 35, spacing: 446, turn: 0.78, phase: 148, strength: 0.05, sharpness: 2.3}
  ]},
  {name: 'Violet waves', angle: 0, pieces: [
    {x: 338, y: 89, rx: 322, ry: 100, angle: -5, spacing: 337, turn: 1.97, phase: 68, strength: 0.7, sharpness: 5.9},
    {x: 354, y: 60, rx: 426, ry: 188, angle: -1, spacing: 242, turn: 1.35, phase: -127, strength: 1.25, sharpness: 2.75},
    {x: 365, y: 142, rx: 151, ry: 209, angle: 3, spacing: 180, turn: 0.21, phase: -120, strength: 0.6, sharpness: 4.8},
    {x: 89, y: 209, rx: 871, ry: 208, angle: -31, spacing: 540, turn: 4.05, phase: 133, strength: 0.9, sharpness: 3.5},
    {x: 611, y: 111, rx: 271, ry: 108, angle: 3, spacing: 151, turn: -1.16, phase: 22, strength: 0.55, sharpness: 0.25},
    {x: 318, y: 0, rx: 233, ry: 849, angle: 100, spacing: 219, turn: 0.29, phase: 158, strength: 0.05, sharpness: 1.4, rate: 0.02},
    {x: 39, y: 1271, rx: 246, ry: 184, angle: -5, spacing: 189, turn: -0.49, phase: -71, strength: 0.25, sharpness: 1.65},
    {x: 602, y: 1109, rx: 197, ry: 189, angle: -19, spacing: 392, turn: 0.98, phase: -49, strength: 0.15, sharpness: 1.5},
    {x: 605, y: 1279, rx: 232, ry: 86, angle: 1, spacing: 256, turn: 0.66, phase: -53, strength: 0.25, sharpness: 2.1},
    {x: 24, y: 5, rx: 139, ry: 82, angle: -35, spacing: 177, turn: 2.21, phase: 25, strength: 0.35, sharpness: 1.65},
    {x: 267, y: 27, rx: 135, ry: 38, angle: -11, spacing: 179, turn: 0.14, phase: -7, strength: 0.1, sharpness: 0.95, rate: 0.02},
    {x: 558, y: 94, rx: 98, ry: 95, angle: 2, spacing: 152, turn: -0.35, phase: -5, strength: 0.05, sharpness: 1.05, rate: 0.02},
    {x: 345, y: 696, rx: 1586, ry: 1280, angle: 0, spacing: 597, turn: 0.01, phase: 12, strength: 0.05, sharpness: 1.15},
    {x: 416, y: 669, rx: 1600, ry: 1271, angle: 0, spacing: 600, turn: -0.21, phase: 164, strength: 0.05, sharpness: 1.25}
  ]},
  {name: 'Liquid clouds', angle: 8, pieces: [
    {x: 13, y: 163, rx: 386, ry: 92, angle: -45, spacing: 193, turn: 5, phase: -36, strength: 0.45, sharpness: 1},
    {x: 339, y: 174, rx: 301, ry: 84, angle: -15, spacing: 572, turn: -4.4, phase: 148, strength: 1.85, sharpness: 2.35},
    {x: 646, y: 68, rx: 231, ry: 152, angle: -13, spacing: 600, turn: 1.12, phase: 11, strength: 0.9, sharpness: 3.9},
    {x: 52, y: 110, rx: 421, ry: 141, angle: -14, spacing: 321, turn: -4.98, phase: -78, strength: 0.6, sharpness: 1.85},
    {x: 8, y: 9, rx: 172, ry: 649, angle: 83, spacing: 311, turn: 0.22, phase: 167, strength: 0.85, sharpness: 3.75},
    {x: 32, y: 293, rx: 347, ry: 103, angle: -43, spacing: 403, turn: 4.62, phase: 131, strength: 1.5, sharpness: 1},
    {x: 394, y: 15, rx: 296, ry: 126, angle: 1, spacing: 508, turn: -1.4, phase: -37, strength: 1.1, sharpness: 6},
    {x: 283, y: 91, rx: 238, ry: 77, angle: -2, spacing: 458, turn: 5, phase: -26, strength: 0.85, sharpness: 0.7},
    {x: 578, y: 190, rx: 478, ry: 96, angle: 17, spacing: 587, turn: -4.88, phase: 124, strength: 2, sharpness: 1.95},
    {x: 682, y: 199, rx: 79, ry: 198, angle: 75, spacing: 316, turn: 0.58, phase: 153, strength: 0.45, sharpness: 1.2, rate: 0.02},
    {x: 0, y: 136, rx: 339, ry: 40, angle: -37, spacing: 322, turn: -4.99, phase: 120, strength: 1.4, sharpness: 0.65},
    {x: 720, y: 1280, rx: 1542, ry: 170, angle: -14, spacing: 207, turn: -2.51, phase: -64, strength: 0.3, sharpness: 1.75},
    {x: 53, y: 288, rx: 224, ry: 94, angle: -21, spacing: 190, turn: 0.35, phase: -1, strength: 0.2, sharpness: 1.45, rate: 0.02},
    {x: 381, y: 1, rx: 318, ry: 14, angle: -8, spacing: 166, turn: 0, phase: 2, strength: 0.15, sharpness: 1},
    {x: 101, y: 37, rx: 33, ry: 117, angle: 22, spacing: 152, turn: -0.63, phase: -5, strength: 0.35, sharpness: 1.1, rate: 0.02},
    {x: 285, y: 747, rx: 1590, ry: 1280, angle: 0, spacing: 541, turn: -1.09, phase: 21, strength: 0.05, sharpness: 2.4},
    {x: 407, y: 701, rx: 1600, ry: 1253, angle: -11, spacing: 600, turn: -0.47, phase: 167, strength: 0.05, sharpness: 0.7}
  ]}
];
const viewerProject = {
  id: 'iridescent-fields',
  modes: sampleRecipes.map(s => s.name),
  algorithm: workControls,
  parameters: pieceControls,
  createSample(index) {
    const recipe = sampleRecipes[index];
    return {
      algorithm: {...initialValues(workControls), angle: recipe.angle, speed: .1},
      palette: inks[index].map(hex => '#' + hex),
      pieces: recipe.pieces.map(piece => ({...initialValues(pieceControls), radial: 0, rate: 0, ...piece}))
    };
  },
  createRenderer
};
