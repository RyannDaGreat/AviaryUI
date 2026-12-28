// ---------------------------------------------------------------- enemies
const RD = ['#ff9a6a', '#e8442e', '#a82424', '#6a1420'];

function crabDraw(f, squash) {
  const [c, g] = newCanvas(16, 16);
  if (squash) {
    ballc(g, 8, 13.4, 6.8, 2.7, [RD[0], RD[1], RD[2]]);
    ball(g, 2, 13, 2, 1.6, [RD[0], RD[1], RD[2]]); ball(g, 14, 13, 2, 1.6, [RD[0], RD[1], RD[2]]);
    px(g, 5, 12, '#ffffff'); px(g, 11, 12, '#ffffff');
    px(g, 6, 13, EYE_DK); px(g, 10, 13, EYE_DK); px(g, 5, 13, '#ffffff'); px(g, 11, 13, '#ffffff');
    for (const x of [3, 6, 9, 12]) px(g, x, 15, RD[3]);
    outline(c, 0.7);
    return c;
  }
  const lowClaw = f & 1;
  // legs
  const lg = f & 1 ? [3, 6, 9, 12] : [4, 7, 10, 13];
  for (const x of lg) { px(g, x, 14, RD[2]); px(g, x + (f & 1 ? -1 : 1), 15, RD[3]); }
  // arms + claws
  const cy = lowClaw ? 6.2 : 4.8;
  line(g, 3, 10, 2, cy + 2, RD[2]); line(g, 13, 10, 14, cy + 2, RD[2]);
  for (const [cx, dir] of [[2, -1], [14, 1]]) {
    ballc(g, cx, cy, 2.6, 2.3, [RD[0], RD[1], RD[2]]);
    // pincer notch
    px(g, cx + (dir > 0 ? 0 : 0), Math.round(cy) - 2, 0 ? '#000' : RD[3]);
    g.clearRect(cx, Math.round(cy) - 3, 1, 2);
    px(g, cx, Math.round(cy) - 1, RD[3]);
  }
  // eye stalks
  line(g, 6, 8, 5.5, 4, RD[2]); line(g, 10, 8, 10.5, 4, RD[2]);
  for (const ex of [5.5, 10.5]) { ball(g, ex, 3.6, 2, 2, ['#ffffff', '#f4f4ff', '#c8d0e8']); px(g, Math.round(ex) + 0, 3, EYE_DK); px(g, Math.round(ex), 4, EYE_DK); }
  // shell
  ballc(g, 8, 10.6, 6.2, 4.2, [RD[0], RD[1], RD[2]], { maxY: 15 });
  for (const [x, y] of [[5, 9], [8, 8], [11, 10], [7, 12], [10, 12]]) px(g, x, y, RD[0]);
  px(g, 6, 8, '#ffd0b0'); px(g, 5, 10, '#ffd0b0');
  rect(g, 3, 13, 10, 1, RD[2]);
  // mouth
  px(g, 8, 11, RD[3]); px(g, 9, 11, RD[3]);
  outline(c, 0.7);
  return c;
}

const UR = ['#b898f0', '#7a4cc8', '#47268c'];
const UT = ['#c8fff4', '#2ed6c0', '#168a8a'];
function urchinDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const cx = 8, cy = 8.4;
  const n = 12;
  const off = f * (Math.PI / n);
  for (let i = 0; i < n; i++) {
    const a = off + (i * Math.PI * 2) / n;
    const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
    const R = 7.2 - (i % 2 ? 0.8 : 0);
    poly(g, [[cx + dx * R, cy + dy * R], [cx + dx * 3 + nx * 1.4, cy + dy * 3 + ny * 1.4], [cx + dx * 3 - nx * 1.4, cy + dy * 3 - ny * 1.4]], UT[1]);
    line(g, cx + dx * 4, cy + dy * 4, cx + dx * (R - 0.6), cy + dy * (R - 0.6), UT[0]);
  }
  ball(g, cx, cy, 4.6, 4.6, UR);
  // angry face
  for (const ex of [6, 9]) { rect(g, ex, 7, 2, 2, '#ffffff'); px(g, ex + 1, 8, EYE_DK); }
  px(g, 5, 6, EYE_DK); px(g, 6, 6, EYE_DK); px(g, 9, 6, EYE_DK); px(g, 10, 6, EYE_DK); px(g, 7, 7, EYE_DK); px(g, 8, 7, UR[2]);
  px(g, 6, 7, EYE_DK); px(g, 9, 7, EYE_DK);
  rect(g, 7, 11, 3, 1, EYE_DK); px(g, 7, 10, '#ffffff'); px(g, 9, 10, '#ffffff');
  outline(c, 0.7);
  return c;
}

const BT = ['#a98ac8', '#664a88', '#3a2858'];
function batDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const wingM = '#7a58a8', wingD = '#2e1e48', wingL = '#a888d4';
  const wing = (m) => {
    const X = (x) => (m ? 16 - x : x);
    let pts, bones;
    if (f & 1) { // down
      pts = [[5.5, 7.4], [0, 9.4], [0.4, 13.8], [2.4, 11.6], [3.4, 14.4], [5, 11.6], [6.4, 11]];
      bones = [[5, 8, 0.8, 11], [5, 8, 3, 13], [5.5, 8.5, 4.6, 12]];
    } else { // up
      pts = [[5.5, 8], [0.5, 2], [1.6, 6.5], [2.6, 4.6], [3.4, 8], [4.8, 6.8], [6, 10]];
      bones = [[5, 8, 1, 2.5], [5, 8.5, 2.5, 5.5], [5.5, 8.5, 3.6, 8]];
    }
    poly(g, pts.map(([x, y]) => [X(x), y]), wingM);
    for (const [x0, y0, x1, y1] of bones) line(g, X(x0), y0, X(x1), y1, wingD);
    const [tx, ty] = (f & 1) ? [1.5, 12.5] : [1.5, 3.5];
    px(g, X(Math.round(tx)), Math.round(ty), wingL);
  };
  wing(0); wing(1);
  // ears
  poly(g, [[5.2, 5.2], [6, 1.8], [7.6, 4.4]], BT[1]); poly(g, [[10.8, 5.2], [10, 1.8], [8.4, 4.4]], BT[1]);
  px(g, 6, 3, '#d8a0e0'); px(g, 10, 3, '#d8a0e0');
  ball(g, 8, 8.8, 3.8, 4.2, BT);
  // fur tufts
  px(g, 7, 12, BT[0]); px(g, 9, 12, BT[2]); px(g, 8, 13, BT[1]);
  // eyes
  for (const ex of [6, 9]) { rect(g, ex, 7, 2, 2, '#ffe45a'); px(g, ex + 1, 8, '#ff7a1a'); px(g, ex, 7, '#ffffff'); }
  px(g, 6, 6, wingD); px(g, 9, 6, wingD); px(g, 7, 6, BT[2]); px(g, 10, 6, BT[2]);
  px(g, 7, 10, '#ffffff'); px(g, 9, 10, '#ffffff'); rect(g, 8, 10, 1, 1, wingD);
  outline(c, 0.7);
  return c;
}

const FG = ['#b8ff8a', '#5cc83a', '#2f8a3a', '#1c5a2a'];
function hopperDraw(jump) {
  const [c, g] = newCanvas(16, 16);
  if (!jump) {
    // hind legs
    ballc(g, 3.8, 12.8, 3.2, 2.8, [FG[1], FG[2], FG[3]]);
    ballc(g, 12.2, 12.8, 3.2, 2.8, [FG[1], FG[2], FG[3]]);
    ballc(g, 8, 11, 6, 4.2, [FG[0], FG[1], FG[2]], { maxY: 16 });
    rect(g, 4, 14, 9, 2, FG[2]);
    for (const [x, y] of [[5, 9], [9, 8], [11, 10]]) { px(g, x, y, FG[2]); px(g, x + 1, y, FG[2]); }
    // belly highlight / mouth
    line(g, 6, 12, 13, 12, FG[3]); px(g, 13, 11, FG[3]);
    // eyes
    for (const ex of [5.5, 11]) { ball(g, ex, 7.2, 2.4, 2.4, ['#ffffff', '#f2fff0', '#b8d8b0']); rect(g, Math.round(ex), 7, 2, 2, EYE_DK); px(g, Math.round(ex), 7, '#ffffff'); }
    // toes
    for (const x of [1, 3, 5, 10, 12, 14]) px(g, x, 15, FG[1]);
  } else {
    // stretched
    // hind legs extended down-left
    poly(g, [[4, 10], [6.5, 11], [3.5, 15.5], [1, 15.5]], FG[2]);
    line(g, 1, 15, 3, 15, FG[1]); px(g, 4, 15, FG[1]);
    // front leg
    poly(g, [[10, 10], [11, 11.4], [14.5, 13], [14.5, 11.5]], FG[2]); px(g, 15, 12, FG[1]);
    ballc(g, 8, 8.4, 4.6, 6, [FG[0], FG[1], FG[2]]);
    for (const ex of [5.5, 10.6]) { ball(g, ex, 3.4, 2.2, 2.2, ['#ffffff', '#f2fff0', '#b8d8b0']); rect(g, Math.round(ex), 3, 2, 2, EYE_DK); px(g, Math.round(ex), 3, '#ffffff'); }
    rect(g, 8, 8, 4, 1, FG[3]); px(g, 11, 9, '#ff7a8a');
    px(g, 6, 11, FG[2]); px(g, 9, 12, FG[2]);
  }
  outline(c, 0.7);
  return c;
}

function cannonDraw() {
  const [c, g] = newCanvas(16, 16);
  const I = ['#aab6cc', '#6a7690', '#3a4560', '#1c2236'];
  // wheel + carriage
  poly(g, [[1.5, 15.5], [3, 9], [12, 9], [13, 15.5]], '#8a6040'); // carriage
  line(g, 3, 10, 12, 10, '#b88858'); line(g, 2, 15, 13, 15, '#5a3a24');
  ball(g, 5.5, 12.6, 3, 3, ['#7a86a0', '#4a5470', '#2a3248']); px(g, 5, 12, '#c8d2e8'); px(g, 6, 13, '#10162a');
  // barrel
  rect(g, 3, 3, 10, 6, I[1]); rect(g, 3, 3, 10, 2, I[0]); rect(g, 3, 8, 10, 1, I[2]); rect(g, 3, 5, 10, 1, mix(I[0], I[1], 0.5));
  rect(g, 4, 3, 1, 6, I[2]); rect(g, 9, 3, 1, 6, I[2]);
  // breech
  ball(g, 2.8, 6, 2.4, 3.2, [I[0], I[1], I[2]]);
  // muzzle
  rect(g, 12, 2, 3, 8, I[0]); rect(g, 12, 2, 3, 1, '#d8e2f2'); rect(g, 14, 2, 1, 8, I[1]); rect(g, 12, 9, 3, 1, I[2]);
  rect(g, 13, 4, 2, 4, I[3]); px(g, 14, 5, '#000');
  // snow
  rect(g, 5, 2, 5, 1, '#ffffff'); rect(g, 6, 1, 3, 1, '#ffffff'); px(g, 10, 2, '#d4ecf6'); px(g, 4, 3, '#ffffff'); px(g, 7, 3, '#d4ecf6');
  rect(g, 6, 9, 3, 1, '#ffffff');
  outline(c, 0.7);
  return c;
}
function ballDraw(kind) {
  const [c, g] = newCanvas(8, 8);
  if (kind === 'cannonball') { ball(g, 4, 4, 3.1, 3.1, ['#9aa6bc', '#4a5468', '#1e2438']); px(g, 3, 2, '#e8f0ff'); px(g, 2, 3, '#c8d2e8'); }
  else { ball(g, 4, 4, 3.1, 3.1, ['#ffffff', '#e4f2ff', '#a8c4e4']); px(g, 3, 2, '#ffffff'); px(g, 5, 5, '#8fb0d8'); px(g, 5, 2, '#c8e0f4'); }
  outline(c, kind === 'snowball' ? 0.55 : 0.7);
  return c;
}

function droneDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const M = ['#dbe6f4', '#93a2bc', '#5a6682', '#343c58'];
  // tail fin
  poly(g, [[3.5, 9], [0.5, 6.5], [1.5, 11]], M[2]);
  // skids
  line(g, 4, 13.5, 12, 13.5, M[3]); line(g, 5, 12, 4.5, 14, M[3]); line(g, 11, 12, 11.5, 14, M[3]);
  // dome
  ballc(g, 8, 9.6, 6, 4.2, [M[0], M[1], M[2]], { maxY: 13 });
  rect(g, 3, 12, 10, 1, M[3]);
  // eye
  ball(g, 10.4, 9.4, 2.6, 2.6, ['#ffb0b0', '#ff3a3a', '#a01020']); px(g, 9, 8, '#ffffff'); px(g, 11, 10, '#ff8080');
  g.fillStyle = M[3]; px(g, 10, 6, M[3]); px(g, 11, 6, M[3]); px(g, 12, 7, M[3]);
  // mast + rotor
  rect(g, 7, 4, 2, 2, M[2]); px(g, 7, 4, M[0]);
  if (f & 1) { rect(g, 3, 2, 10, 1, '#f0f6ff'); rect(g, 4, 3, 8, 1, M[1]); }
  else { rect(g, 1, 3, 14, 1, '#f0f6ff'); rect(g, 2, 2, 3, 1, M[1]); rect(g, 11, 2, 3, 1, M[1]); }
  // antenna
  line(g, 5, 6, 4, 3.5, M[3]); px(g, 4, 3, '#ff5a5a');
  outline(c, 0.7);
  return c;
}

const IC = ['#f4fdff', '#bdeeff', '#7fd0f0', '#4aa0d8', '#2a6aa8'];
function slammerDraw(angry) {
  const [c, g] = newCanvas(32, 32);
  const spike = (pts, col) => poly(g, pts, col);
  // spikes
  for (let i = 0; i < 4; i++) {
    const p = 7 + i * 6;
    spike([[p - 3, 27.5], [p, 31.6], [p + 3, 27.5]], IC[2]); spike([[p - 3, 27.5], [p, 31.6], [p, 27.5]], IC[1]);
    spike([[p - 3, 4.5], [p, 0.6], [p + 3, 4.5]], IC[2]); spike([[p - 3, 4.5], [p, 0.6], [p, 4.5]], IC[1]);
    spike([[4.5, p - 3], [0.6, p], [4.5, p + 3]], IC[2]); spike([[4.5, p - 3], [0.6, p], [4.5, p]], IC[1]);
    spike([[27.5, p - 3], [31.6, p], [27.5, p + 3]], IC[3]); spike([[27.5, p - 3], [31.6, p], [27.5, p]], IC[2]);
  }
  // block
  rect(g, 4, 4, 24, 24, IC[1]);
  for (let y = 4; y < 28; y++) for (let x = 4; x < 28; x++) {
    const d = (x + y) & 15; const n = hash(x, y, 3);
    let col = IC[1];
    if (d === 4 || d === 5) col = IC[0]; else if (d === 11 && n > 0.4) col = IC[2]; else if (n < 0.07) col = IC[2]; else if (n > 0.95) col = IC[0];
    px(g, x, y, col);
  }
  rect(g, 4, 4, 24, 2, IC[0]); rect(g, 4, 4, 2, 24, IC[0]);
  rect(g, 4, 26, 24, 2, IC[3]); rect(g, 26, 4, 2, 24, IC[3]);
  rect(g, 6, 24, 20, 2, IC[2]); rect(g, 24, 6, 2, 20, IC[2]);
  px(g, 4, 4, IC[0]); px(g, 27, 27, IC[4]);
  for (const [x, y] of [[6, 6], [25, 6], [6, 25], [25, 25]]) { px(g, x, y, IC[4]); }
  // cracks
  line(g, 20, 6, 22, 10, IC[2]); line(g, 8, 24, 11, 21, IC[2]);
  // face
  const eyeY = 12;
  if (!angry) {
    for (const ex of [8, 18]) {
      rect(g, ex, eyeY, 6, 5, '#ffffff'); rect(g, ex, eyeY + 4, 6, 1, '#cfe4f6');
      rect(g, ex + 2, eyeY + 1, 3, 3, '#2a5aa8'); px(g, ex + 2, eyeY + 1, '#ffffff'); rect(g, ex + 3, eyeY + 2, 2, 2, '#0e2a5a');
      rect(g, ex, eyeY - 1, 6, 2, IC[3]); // lid
      rect(g, ex, eyeY, 6, 1, IC[2]);
    }
    rect(g, 12, 21, 8, 1, IC[4]); px(g, 11, 20, IC[4]); px(g, 20, 20, IC[4]);
  } else {
    for (const [ex, flip] of [[7, 0], [19, 1]]) {
      rect(g, ex, eyeY, 6, 5, '#ff4a3a'); rect(g, ex + 1, eyeY + 1, 4, 3, '#ffd23c'); rect(g, ex + 2, eyeY + 1, 2, 3, '#fff6c0');
      rect(g, ex + (flip ? 2 : 3), eyeY + 2, 1, 2, '#400808');
      // slanted brow
      for (let i = 0; i < 7; i++) { const yy = eyeY - 2 + (flip ? Math.floor(i * 0.5) : Math.floor((6 - i) * 0.5)); rect(g, ex - 1 + i, yy, 1, 2, '#1c2a5a'); }
    }
    rect(g, 11, 20, 10, 5, '#2a1030');
    for (let i = 0; i < 5; i++) { poly(g, [[11 + i * 2, 20], [12 + i * 2, 22.6], [13 + i * 2, 20]], '#ffffff'); }
    for (let i = 0; i < 4; i++) { poly(g, [[12 + i * 2, 25], [13 + i * 2, 22.6], [14 + i * 2, 25]], '#ffffff'); }
    // red glow flecks
    px(g, 5, 11, '#ff8a7a'); px(g, 26, 11, '#ff8a7a');
  }
  outline(c, 0.65);
  return c;
}

const WB = ['#c89870', '#97694a', '#6a4430', '#432a1e'];
const WG = ['#fff4b0', '#ffc83c', '#c8861e'];
function walrusDraw(o = {}) {
  const [c, g] = newCanvas(32, 32);
  const dy = o.dy || 0, hx = o.hx || 0, hy = o.hy || 0;
  // back flipper / tail
  poly(g, [[3, 24 + dy], [0.5, 29 + dy], [7, 28 + dy], [8, 24 + dy]], WB[2]);
  // body
  ballc(g, 13, 21 + dy, 12.8, 9.4, [WB[0], WB[1], WB[2]], { maxY: 30 });
  // belly
  ballc(g, 16, 25 + dy, 9, 5, ['#e6c8a0', '#cfa880', '#a8805c'], { maxY: 30 });
  for (const [x, y] of [[8, 17], [12, 15], [6, 22], [18, 18]]) { line(g, x, y + dy, x + 2, y + 1 + dy, WB[2]); }
  // front flippers (feet)
  const fa = o.flip || 0;
  ballc(g, 10 + fa, 28.4, 5.2, 3.5, [WB[1], WB[2], WB[3]], { maxY: 32 });
  ballc(g, 22 - fa, 28.4, 4.6, 3.3, [WB[1], WB[2], WB[3]], { maxY: 32 });
  for (const x of [7 + fa, 9 + fa, 11 + fa]) px(g, x, 30, WB[3]);
  // head
  const H = [18 + hx, 12 + hy + dy];
  ballc(g, H[0], H[1], 8.6, 8, [WB[0], WB[1], WB[2]]);
  // muzzle pad
  ballc(g, H[0] + 6, H[1] + 4.2, 6, 4.4, ['#ecd0a8', '#d6aa84', '#a8805c']);
  // whisker dots
  for (const [x, y] of [[0, 0], [2, 0], [4, 0], [1, 2], [3, 2], [5, 2]]) px(g, H[0] + 4 + x - 1, Math.round(H[1] + 4 + y), WB[3]);
  // nose
  ballc(g, H[0] + 11.2, H[1] + 1.5, 1.8, 1.3, ['#5a4a58', '#2a2030', '#100c14']);
  // mouth
  line(g, H[0] + 2, H[1] + 8.5, H[0] + 11, H[1] + 7.5, WB[3]);
  // tusks
  const tusk = (x, len) => {
    poly(g, [[x - 1.3, H[1] + 7.6], [x + 1.3, H[1] + 7.6], [x + 0.6, H[1] + 7.6 + len], [x - 0.2, H[1] + 7.6 + len + 1]], '#f8f0e0');
    line(g, x - 1, H[1] + 8, x - 0.2, H[1] + 7.6 + len, '#ffffff'); line(g, x + 1, H[1] + 8, x + 0.6, H[1] + 7.2 + len, '#c8b898');
  };
  tusk(H[0] + 5, 6); tusk(H[0] + 10, 5.2);
  // eye
  const ex = Math.round(H[0] + 2.5), ey = Math.round(H[1] - 3);
  if (o.eye === 'x') { for (let i = 0; i < 4; i++) { px(g, ex + i, ey + i, EYE_DK); px(g, ex + 3 - i, ey + i, EYE_DK); } }
  else if (o.eye === 'squeeze') { line(g, ex, ey, ex + 3, ey + 1.5, EYE_DK); line(g, ex, ey + 3, ex + 3, ey + 1.5, EYE_DK); }
  else {
    rect(g, ex, ey, 4, 4, o.angry ? '#ffd0c0' : '#ffffff');
    rect(g, ex + 1, ey + 1, 3, 3, o.angry ? '#e02a1a' : EYE_DK); px(g, ex + 1, ey + 1, '#ffffff');
    // brow
    const by = ey - 2;
    for (let i = 0; i < 6; i++) rect(g, ex - 1 + i, by + (o.angry ? Math.floor((5 - i) * 0.5) : 0), 1, 2, WB[3]);
  }
  // crown / helmet
  const cr = o.crown === 'off' ? null : H;
  if (cr) {
    const ctx0 = cr[0] - 3, cty = cr[1] - 8.4 + (o.crownDy || 0);
    rect(g, ctx0, cty + 2, 12, 3, WG[1]); rect(g, ctx0, cty + 2, 12, 1, WG[0]); rect(g, ctx0, cty + 4, 12, 1, WG[2]);
    for (let i = 0; i < 4; i++) { const x0 = ctx0 + i * 3 + (i === 3 ? 0 : 0); poly(g, [[x0, cty + 2], [x0 + 1.5, cty - 1.5], [x0 + 3, cty + 2]], WG[1]); px(g, Math.round(x0 + 1), Math.round(cty), WG[0]); px(g, Math.round(x0 + 1), Math.round(cty - 1), '#ff4a5a'); }
    px(g, ctx0 + 5, cty + 3, '#ff4a5a'); px(g, ctx0 + 2, cty + 3, '#4ac8ff'); px(g, ctx0 + 9, cty + 3, '#4ac8ff');
  }
  if (o.steam) {
    for (const [x, y, r] of [[30, H[1] - 2, 1.6], [28, H[1] - 5, 1.2], [31, H[1] + 3, 1]]) ballc(g, x, y, r, r, ['#ffffff', '#f0f6ff', '#c8d8ec']);
  }
  if (o.lines) { for (const [x, y, l] of [[0, 14, 5], [1, 19, 4], [0, 10, 3]]) { rect(g, x, y, l, 1, '#e8f2ff'); } }
  outline(c, 0.7);
  return c;
}
