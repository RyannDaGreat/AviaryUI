// ---------------------------------------------------------------- hero (penguin)
const HN = ['#7088c8', '#4a5c9e', '#2c3a72'];
const HW = ['#ffffff', '#e9f1fb', '#b2c5e2'];
const HO = ['#ffd868', '#ff9a2a', '#d4601a'];
const HS = ['#8ff6f4', '#2bb4dc', '#1b78b4'];
const EYE_DK = '#0f1530';

function flipperShape(g, bx, by, ang, len, w0, w1, cols) {
  const a = (ang * Math.PI) / 180;
  const dx = -Math.sin(a), dy = Math.cos(a);
  const nx = -dy, ny = dx;
  const tx = bx + dx * len, ty = by + dy * len;
  poly(g, [[bx + nx * w0, by + ny * w0], [tx + nx * w1, ty + ny * w1], [tx - nx * w1, ty - ny * w1], [bx - nx * w0, by - ny * w0]], cols[0]);
  // light edge
  const lx0 = bx + nx * (w0 - 0.6), ly0 = by + ny * (w0 - 0.6);
  line(g, lx0, ly0, tx + nx * (w1 - 0.4), ty + ny * (w1 - 0.4), cols[1]);
}

function foot(g, x, y) {
  // 4 wide x 2 tall wedge pointing right, y = top row
  rect(g, x, y, 3, 1, HO[0]); rect(g, x, y + 1, 4, 1, HO[1]);
  px(g, x, y + 1, HO[2]); px(g, x + 3, y + 1, HO[0]);
}

function heroDraw(o = {}) {
  const [c, g] = newCanvas(16, 16);
  const rx = o.rx ?? 6, ry = o.ry ?? 6.4;
  const cx = o.cx ?? 7.5;
  const cy = o.cy ?? (14.4 - ry);
  const sh = o.shear || 0;
  const at = (ny) => cx + sh * ny * ry * 0.5;
  const FL = ['#2a3570', '#9db0ec'];
  if (o.fl2 !== undefined) flipperShape(g, o.fl2Bx ?? cx + 1.2, cy + 0.1 * ry, o.fl2, 5, 1.5, 0.7, ['#1f2858', '#5a6cb0']);
  // body
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const ny = (y + 0.5 - cy) / ry, sx = at(ny);
    const nx = (x + 0.5 - sx) / rx, d2 = nx * nx + ny * ny;
    if (d2 > 1) continue;
    const l = nx * -0.55 + ny * -0.65;
    let col = HN[1];
    if (l > 0.45 || (d2 > 0.93 && l > 0.05)) col = HN[2];
    else if (l < -0.5 && d2 < 0.85) col = HN[0];
    const bnx = (nx - 0.32) / 0.68, bny = (ny - 0.45) / 0.62;
    if (bnx * bnx + bny * bny <= 1 && !o.noBelly) col = bnx > 0.5 ? HW[2] : (bnx < -0.45 && bny < -0.1) ? HW[0] : HW[1];
    px(g, x, y, col);
  }
  const ey = Math.round(cy - 0.62 * ry) + (o.eyeDy || 0);
  const ex = Math.round(at(-0.62) + 0.42 * rx - 1.5);
  const sy = Math.round(cy + 0.15 * ry);
  // scarf
  const rowSpan = (y) => {
    const ny = (y + 0.5 - cy) / ry; const w = Math.sqrt(Math.max(0, 1 - ny * ny)) * rx; const s = at(ny);
    return [Math.round(s - w + 0.01), Math.round(s + w - 0.01)];
  };
  const [xl] = rowSpan(sy);
  const t = o.tail ?? 0;
  if (!o.noTail) {
    poly(g, [[xl + 2, sy], [xl - 2.5, sy + 0.5 + t], [xl - 3.5, sy + 2.5 + t], [xl - 3, sy + 3.5 + t], [xl + 1.5, sy + 2.5]], HS[1]);
    line(g, xl - 2, sy + 2 + t, xl + 1, sy + 1.5, HS[2]);
  }
  for (let r = 0; r < 2; r++) {
    const [a, b] = rowSpan(sy + r);
    for (let x = a; x <= b; x++) px(g, x, sy + r, r === 0 ? (((x >> 1) & 1) ? HS[0] : HS[1]) : (((x >> 1) & 1) ? HS[1] : HS[2]));
    px(g, b, sy + r, HS[2]);
  }
  const [, xr] = rowSpan(sy + 1);
  rect(g, xr - 3, sy + 2, 2, 2, HS[1]); px(g, xr - 3, sy + 3, HS[2]); px(g, xr - 2, sy + 3, HS[2]); px(g, xr - 3, sy + 2, HS[0]);
  // eye
  const mode = o.noFace ? 'none' : (o.eye || 'open');
  if (mode === 'open' || mode === 'up' || mode === 'wide') {
    const big = mode === 'wide';
    rect(g, ex, ey, 3, 4, '#ffffff');
    const py0 = mode === 'up' ? ey : ey + 1;
    rect(g, ex + 1, py0, 2, 3, EYE_DK);
    px(g, ex + 1, py0, '#ffffff');
    if (big) { px(g, ex, ey - 1, '#ffffff'); px(g, ex + 1, ey - 1, '#ffffff'); px(g, ex + 2, ey - 1, '#ffffff'); }
  } else if (mode === 'blink') {
    rect(g, ex, ey + 2, 3, 1, EYE_DK); px(g, ex + 2, ey + 1, EYE_DK);
  } else if (mode === 'hurt') {
    px(g, ex, ey, EYE_DK); px(g, ex + 1, ey + 1, EYE_DK); px(g, ex + 2, ey + 2, EYE_DK); px(g, ex + 1, ey + 3, EYE_DK); px(g, ex, ey + 4, EYE_DK);
    px(g, ex + 2, ey + 1, '#ffffff'); px(g, ex, ey + 2, '#ffffff'); px(g, ex, ey + 3, '#ffffff');
  } else if (mode === 'x') {
    rect(g, ex, ey, 3, 4, '#ffffff');
    px(g, ex, ey, EYE_DK); px(g, ex + 2, ey, EYE_DK); px(g, ex + 1, ey + 1, EYE_DK); px(g, ex, ey + 2, EYE_DK); px(g, ex + 2, ey + 2, EYE_DK); px(g, ex + 1, ey + 3, '#ffffff');
    px(g, ex + 1, ey + 2, EYE_DK);
  } else if (mode === 'happy') {
    px(g, ex, ey + 3, EYE_DK); px(g, ex + 1, ey + 2, EYE_DK); px(g, ex + 2, ey + 3, EYE_DK); px(g, ex + 1, ey + 1, '#ffffff');
    rect(g, ex, ey + 4 > 15 ? 15 : ey + 4, 1, 0, EYE_DK);
  }
  // beak
  const bx = ex + 3;
  if (!o.noFace) {
  const open = o.beakOpen;
  rect(g, bx, ey + 2, 3, 1, HO[0]); px(g, bx + 1, ey + 2, HO[1]); px(g, bx + 2, ey + 2, HO[1]);
  if (open) { rect(g, bx, ey + 3, 2, 1, '#7a2418'); rect(g, bx, ey + 4, 3, 1, HO[2]); px(g, bx + 2, ey + 4, HO[1]); }
  else { rect(g, bx, ey + 3, 2, 1, HO[1]); px(g, bx, ey + 3, HO[2]); px(g, bx + 1, ey + 3, HO[2]); }
  }
  // feet
  const feet = o.feet || [[3, 0], [8, 0]];
  for (const [fx, lift] of feet) foot(g, fx, 14 - lift + (o.dy || 0) * 0);
  // near flipper
  if (o.fl !== undefined) {
    flipperShape(g, o.flAbs ?? (at(0.0) - 1.2 + (o.flBx || 0)), cy + 0.12 * ry, o.fl, o.flLen ?? 5.2, 2.0, 0.9, FL);
  }
  if (o.sweat) { px(g, 2, 2, '#bfe9ff'); px(g, 2, 3, '#7fd0ff'); px(g, 1, 3, '#7fd0ff'); px(g, 3, 3, '#7fd0ff'); }
  if (!o.noOutline) outline(c, 0.72);
  return c;
}

function heroBack(frame) { // climbing, seen from behind
  const [c, g] = newCanvas(16, 16);
  const cx = 8, cy = 8.6, rx = 4.9, ry = 6;
  const up = frame & 1;
  const L = !up, R = up;
  flipperShape(g, 4.4, 8, L ? 152 : 20, 5.6, 1.9, 0.8, ['#3f509a', '#a8bbf2']);
  flipperShape(g, 11.6, 8, R ? -152 : -20, 5.6, 1.9, 0.8, ['#3f509a', '#a8bbf2']);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d2 = nx * nx + ny * ny;
    if (d2 > 1) continue;
    const l = nx * -0.5 + ny * -0.65;
    let col = HN[1];
    if (l > 0.5 || (d2 > 0.92 && l > 0)) col = HN[2]; else if (l < -0.4 && d2 < 0.8) col = HN[0];
    if (x === 8 && y > 4 && y < 13) col = mix(col, HN[2], 0.3);
    px(g, x, y, col);
  }
  // scarf
  for (let x = 4; x <= 11; x++) { px(g, x, 6, ((x >> 1) & 1) ? HS[0] : HS[1]); px(g, x, 7, ((x >> 1) & 1) ? HS[1] : HS[2]); }
  rect(g, 6, 8, 2, 3, HS[1]); px(g, 7, 10, HS[2]); px(g, 6, 8, HS[0]); rect(g, 8, 8, 1, 2, HS[2]);
  // head tuft
  px(g, 7, 2, HN[0]); px(g, 8, 2, HN[0]);
  // heels
  rect(g, 4, 14, 3, 2, HO[1]); rect(g, 9, 14, 3, 2, HO[1]);
  if (up) { rect(g, 4, 14, 3, 1, HO[0]); rect(g, 9, 13, 3, 1, HO[0]); rect(g, 9, 14, 3, 1, HO[1]); } else { rect(g, 9, 14, 3, 1, HO[0]); rect(g, 4, 13, 3, 1, HO[0]); }
  outline(c, 0.72);
  return c;
}

function heroSlide() {
  const [c, g] = newCanvas(16, 16);
  const cx = 8.2, cy = 11.6, rx = 6.9, ry = 3.7;
  rect(g, 0, 10, 2, 2, HO[1]); px(g, 0, 10, HO[0]); px(g, 1, 12, HO[2]);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d2 = nx * nx + ny * ny;
    if (d2 > 1) continue;
    let col = ny < -0.45 ? HN[0] : ny < 0.1 ? HN[1] : HN[2];
    if (ny >= 0.1 && nx > -0.8) col = ny > 0.62 ? HW[2] : HW[1];
    px(g, x, y, col);
  }
  // scarf at the neck + streaming tail
  for (let y = 8; y <= 14; y++) { const ny = (y + 0.5 - cy) / ry; if (Math.abs(ny) < 0.98) { px(g, 10, y, HS[0]); px(g, 11, y, HS[1]); } }
  poly(g, [[10, 8], [5, 5.8], [3, 6.4], [5.5, 7.6], [10, 9.4]], HS[1]); line(g, 4, 6.8, 9.5, 8.7, HS[2]); line(g, 5.5, 6.4, 9, 7.6, HS[0]);
  // flipper along the side
  flipperShape(g, 9, 11, 72, 5.6, 1.4, 0.6, ['#2a3570', '#9db0ec']);
  // eye + beak
  rect(g, 12, 9, 2, 3, '#ffffff'); rect(g, 13, 10, 1, 2, EYE_DK); px(g, 13, 10, '#ffffff'); px(g, 13, 11, EYE_DK);
  rect(g, 14, 12, 2, 1, HO[0]); rect(g, 14, 13, 2, 1, HO[1]);
  outline(c, 0.72);
  return c;
}

function heroWings(frame) {
  const [c, g] = newCanvas(16, 16);
  const sx = 6.5, sy = 8.2;
  const up = frame & 1;
  const feathers = up ? [[-78, 7.4], [-104, 7.8], [-130, 7.6], [-156, 6.6]] : [[102, 6.2], [126, 7], [150, 7.2], [172, 6.4]];
  feathers.forEach(([deg, len], i) => {
    const a = (deg * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
    const tx = sx + dx * len, ty = sy + dy * len;
    poly(g, [[sx + nx * 1.5, sy + ny * 1.5], [tx + nx * 1.4, ty + ny * 1.4], [tx - nx * 1.4, ty - ny * 1.4], [sx - nx * 1.5, sy - ny * 1.5]], i % 2 ? '#e8f0fc' : '#ffffff');
    line(g, sx + nx * 1.5, sy + ny * 1.5, tx + nx * 1.3, ty + ny * 1.3, '#a8c0e8');
    line(g, sx, sy, tx - dx * 0.5, ty - dy * 0.5, '#d4e2f8');
  });
  ell(g, sx, sy, 1.9, 1.9, '#ffffff'); px(g, sx - 1, sy - 1, '#d4e2f8');
  outline(c, 0.5, '#4a68a8');
  return c;
}

const HERO_FRAMES = {
  hero_idle: (f) => {
    const ry = [6.4, 6.8, 6.8, 6.4][f];
    return heroDraw({ ry, eye: f === 2 ? 'blink' : 'open', fl: [8, 12, 12, 8][f], tail: [0, 1, 1, 0][f], feet: [[3, 0], [8, 0]] });
  },
  hero_run: (f) => {
    const p = (f * Math.PI) / 3;
    const bob = (f % 3 === 1) ? 1 : 0;
    const f1 = Math.round(5 + 3 * Math.sin(p)), f2 = Math.round(5 - 3 * Math.sin(p));
    return heroDraw({
      ry: 6.2, cy: 8.2 - bob, shear: 0.9 * Math.cos(p), eye: 'open',
      fl: -38 * Math.sin(p) + 10, fl2: 38 * Math.sin(p) + 5, tail: [1, 0, -1, 1, 0, -1][f],
      feet: [[f1, Math.cos(p) > 0.4 ? 1 : 0], [f2, -Math.cos(p) > 0.4 ? 1 : 0]],
    });
  },
  hero_jump: () => heroDraw({ ry: 6.9, rx: 5.7, fl: 148, flAbs: 2.4, fl2: -148, fl2Bx: 12.6, eye: 'wide', feet: [[3, 1], [8, 1]], tail: -1, beakOpen: false }),
  hero_fall: () => heroDraw({ ry: 6.5, fl: 112, flAbs: 2.4, fl2: -112, fl2Bx: 12.6, flLen: 5.6, eye: 'up', feet: [[2, 0], [9, 1]], tail: -2, beakOpen: true, shear: -0.3 }),
  hero_duck: () => heroDraw({ ry: 4.5, rx: 6.9, fl: 28, eye: 'open', feet: [[2, 0], [9, 0]], tail: 0, eyeDy: -0 }),
  hero_slide: () => heroSlide(),
  hero_hurt: () => heroDraw({ ry: 6.2, rx: 6.3, fl: 100, flAbs: 2.4, fl2: -100, fl2Bx: 12.6, eye: 'hurt', beakOpen: true, feet: [[2, 0], [9, 0]], tail: 1, sweat: true, shear: -0.5 }),
  hero_climb: (f) => heroBack(f),
  hero_wall: () => heroDraw({ ry: 6.5, cx: 7.6, rx: 5.7, fl: -172, flAbs: 12.5, flLen: 6.4, eye: 'up', feet: [[7, 0], [9, 3]], tail: -1, shear: -0.2 }),
  hero_dead: () => heroDraw({ ry: 6.3, cy: 8.2, fl: 155, flAbs: 2.4, fl2: -155, fl2Bx: 12.6, eye: 'x', beakOpen: true, feet: [[3, 1], [8, 0]], tail: -2, shear: 0.6 }),
  hero_win: (f) => {
    const hop = [0, 2, 0, 2][f];
    return heroDraw({ ry: [5.8, 6.8, 5.8, 6.8][f], cy: (f % 2 ? 14.4 - 6.8 : 14.4 - 5.8) - hop, shear: [0.8, 0, -0.8, 0][f], fl: 148, flAbs: 2.4, fl2: -148, fl2Bx: 12.6, eye: 'happy', feet: [[3, hop ? 1 : 0], [8, hop ? 1 : 0]], tail: [1, -1, 1, -1][f] });
  },
  fx_wings: (f) => heroWings(f),
};
