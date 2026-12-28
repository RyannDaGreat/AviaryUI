// ---------------------------------------------------------------- items & mechanics
const GD = ['#fff6b8', '#ffd23c', '#e09a1e', '#8a5010'];

function coinDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const rx = [5.6, 3.8, 1.3, 3.8][f];
  const cx = 8, cy = 8.2, ry = 6;
  if (rx < 2) {
    rect(g, 7, 2, 2, 12, GD[2]); rect(g, 7, 2, 1, 12, GD[1]); px(g, 7, 3, GD[0]);
  } else {
    ell(g, cx, cy, rx, ry, GD[2]);
    ell(g, cx, cy, rx - 1, ry - 1, GD[1]);
    ballc(g, cx - 0.3, cy - 0.4, rx - 1.6, ry - 1.7, [GD[0], GD[1], GD[1]]);
    if (rx > 4) {
      rect(g, 7, 5, 2, 7, GD[2]); rect(g, 7, 5, 1, 6, GD[3]); px(g, 6, 7, GD[2]); px(g, 9, 8, GD[2]);
      rect(g, 7, 5, 2, 1, GD[2]);
      px(g, 4, 4, '#ffffff'); px(g, 5, 3, '#ffffff');
    } else { rect(g, 7, 5, 2, 7, GD[2]); px(g, 6, 4, '#ffffff'); }
  }
  if (f === 0) { px(g, 13, 3, '#ffffff'); px(g, 13, 2, GD[0]); px(g, 13, 4, GD[0]); px(g, 12, 3, GD[0]); px(g, 14, 3, GD[0]); }
  outline(c, 0.65, '#3a1c08');
  return c;
}

function gemDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const TL = ['#c8fff4', '#2ed6c0', '#168a8a'], MG = ['#ffd0f4', '#e04ac8', '#8a2090'];
  const outer = [[8, 1.5], [13.5, 5], [13.5, 9.5], [8, 14.8], [2.5, 9.5], [2.5, 5]];
  poly(g, outer, TL[1]);
  poly(g, [[8, 1.5], [2.5, 5], [2.5, 9.5], [8, 14.8], [8, 8]], TL[1]);
  poly(g, [[8, 1.5], [13.5, 5], [13.5, 9.5], [8, 14.8], [8, 8]], MG[1]);
  // top facets
  poly(g, [[8, 1.5], [2.5, 5], [8, 6.6]], TL[0]); poly(g, [[8, 1.5], [13.5, 5], [8, 6.6]], MG[0]);
  poly(g, [[2.5, 5], [8, 6.6], [2.5, 9.5]], TL[1]); poly(g, [[13.5, 5], [8, 6.6], [13.5, 9.5]], MG[1]);
  poly(g, [[2.5, 9.5], [8, 6.6], [8, 14.8]], TL[2]); poly(g, [[13.5, 9.5], [8, 6.6], [8, 14.8]], MG[2]);
  // facet lines
  line(g, 8, 7, 8, 14, mix(TL[2], MG[2], 0.5));
  // sparkle
  const sp = [[5, 4], [11, 4], [11, 11], [5, 10]][f];
  px(g, sp[0], sp[1], '#ffffff'); px(g, sp[0] - 1, sp[1], '#ffffff'); px(g, sp[0] + 1, sp[1], '#ffffff'); px(g, sp[0], sp[1] - 1, '#ffffff'); px(g, sp[0], sp[1] + 1, '#ffffff');
  px(g, 7, 3, '#ffffff');
  outline(c, 0.7);
  return c;
}

function fishDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const OR = ['#ffc080', '#ff8a2a', '#c8501a'], SV = ['#ffffff', '#cfdcec', '#8da2c0'];
  // heart glow
  const hy = f ? 0 : 1;
  const heart = [[1, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [2, 3]];
  for (const [x, y] of heart) px(g, 6 + x, 2 + hy + y - 1, '#ff5a8a');
  px(g, 7, 2 + hy - 1 + 1 - 0, '#ffb0c8'); px(g, 7, 2 + hy, '#ffb0c8');
  // tail
  const ty = f ? 1 : 0;
  poly(g, [[4.5, 10.4 + ty * 0.5], [0.8, 7 + ty * 2], [1.2, 14 - ty * 2], [4.5, 11.6]], OR[1]);
  line(g, 4, 11, 1.5, 8.3 + ty * 2, OR[0]); line(g, 4, 11, 1.8, 13 - ty * 2, OR[2]);
  // body
  ballc(g, 9.5, 11, 6, 3.6, [SV[0], SV[1], SV[2]]);
  // orange back
  for (let y = 7; y < 11; y++) for (let x = 4; x < 16; x++) {
    const nx = (x + 0.5 - 9.5) / 6, ny = (y + 0.5 - 11) / 3.6;
    if (nx * nx + ny * ny <= 1 && ny < -0.2 + 0.2 * Math.sin(x)) px(g, x, y, ny < -0.7 ? OR[0] : OR[1]);
  }
  // fin
  poly(g, [[8, 7.6], [10, 5.2], [12, 7.8]], OR[2]);
  // gill & eye
  line(g, 11, 9.5, 11, 12.5, SV[2]);
  px(g, 13, 10, '#ffffff'); px(g, 13, 10, EYE_DK); px(g, 14, 9, '#ffffff'); rect(g, 13, 10, 1, 1, EYE_DK);
  px(g, 8, 12, SV[2]); px(g, 6, 11, SV[2]); px(g, 6, 13, SV[2]);
  outline(c, 0.68);
  return c;
}

function featherDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const dy = f ? 1 : 0;
  const A = [3, 14 + dy], B = [13, 2 + dy];
  const nx = 0.6, ny = 0.8;
  const w = (t) => 3.3 * Math.sin(Math.PI * (0.15 + 0.85 * t)) * (1 - t * 0.2);
  for (let i = 0; i <= 30; i++) {
    const t = i / 30;
    const x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t;
    const ww = w(t);
    for (const s of [-1, 1]) line(g, x, y, x + s * nx * ww * 1.0 - s * 0, y + s * ny * ww * 0.0 - 0, '#ffffff');
  }
  // vane polygon (more reliable)
  const side = (s, cols) => {
    const pts = [A];
    for (let i = 1; i <= 8; i++) { const t = i / 8; const ww = w(t) * s; pts.push([A[0] + (B[0] - A[0]) * t + 0.7 * ww, A[1] + (B[1] - A[1]) * t + 0.7 * ww]); }
    pts.push(B);
    poly(g, pts, cols);
  };
  g.clearRect(0, 0, 16, 16);
  const pts1 = [A], pts2 = [A];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8, ww = w(t), bx = A[0] + (B[0] - A[0]) * t, by = A[1] + (B[1] - A[1]) * t;
    pts1.push([bx + 0.8 * ww, by + 0.6 * ww * 0.9 * -1 * -1 - 0.0]);
    pts2.push([bx - 0.8 * ww, by - 0.6 * ww]);
  }
  pts1.push(B); pts2.push(B);
  // perpendicular direction of the quill: quill dir (10,-12)/15.6 -> perp (0.77,0.64)
  const p1 = [A], p2 = [A];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8, ww = w(t), bx = A[0] + (B[0] - A[0]) * t, by = A[1] + (B[1] - A[1]) * t;
    p1.push([bx + 0.77 * ww, by + 0.64 * ww]); p2.push([bx - 0.77 * ww, by - 0.64 * ww]);
  }
  p1.push(B); p2.push(B);
  poly(g, p1, '#a8c8f0'); poly(g, p2, '#ffffff');
  // barbs
  for (let i = 2; i < 9; i += 2) { const t = i / 10; const bx = A[0] + (B[0] - A[0]) * t, by = A[1] + (B[1] - A[1]) * t; px(g, Math.round(bx + 0.77 * w(t) * 0.6), Math.round(by + 0.64 * w(t) * 0.6), '#7ea8e0'); }
  for (let i = 2; i < 9; i += 2) { const t = i / 10; const bx = A[0] + (B[0] - A[0]) * t, by = A[1] + (B[1] - A[1]) * t; px(g, Math.round(bx - 0.77 * w(t) * 0.6), Math.round(by - 0.64 * w(t) * 0.6), '#d8e8fa'); }
  line(g, A[0] - 1, A[1] + 1.5, B[0] - 1, B[1] + 1, '#7ea8e0');
  line(g, A[0] - 1.5, A[1] + 2, A[0] + 2, A[1] - 1.5, '#7ea8e0');
  if (f) { px(g, 14, 9, '#ffffff'); px(g, 3, 4, '#bfe0ff'); } else { px(g, 14, 5, '#bfe0ff'); px(g, 3, 8, '#ffffff'); }
  outline(c, 0.6, '#1c3a78');
  return c;
}

function orbDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const cx = 8, cy = 8;
  ball(g, cx, cy, 6.4, 6.4, ['#ffffff', '#9fe4ff', '#3f94d8'], { lx: -0.5, ly: -0.6 });
  // inner glow
  ballc(g, cx + 0.5, cy + 0.5, 4.2, 4.2, ['#e4fbff', '#bff0ff', '#8cd4f4']);
  // swirl
  const ph = f * Math.PI;
  for (let i = 0; i < 22; i++) {
    const t = i / 22, a = ph + t * Math.PI * 3.4, r = 0.8 + t * 3.4;
    px(g, Math.round(cx - 0.5 + Math.cos(a) * r), Math.round(cy - 0.5 + Math.sin(a) * r), t > 0.5 ? '#ffffff' : '#6cc0f0');
  }
  px(g, 5, 4, '#ffffff'); px(g, 4, 5, '#ffffff'); px(g, 5, 3, '#ffffff');
  const sp = f ? [[12, 12], [3, 11]] : [[12, 4], [4, 12]];
  for (const [x, y] of sp) { px(g, x, y, '#ffffff'); px(g, x - 1, y, '#bfeaff'); px(g, x + 1, y, '#bfeaff'); px(g, x, y - 1, '#bfeaff'); px(g, x, y + 1, '#bfeaff'); }
  outline(c, 0.65, '#0c2a6a');
  return c;
}

function starDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const cx = 8, cy = 8.6, R = 7.3, r = 3.2;
  const pts = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  const RB = ['#ff6a8a', '#ffa23c', '#fff04a', '#5ae88a', '#4ac8ff', '#b07aff'];
  g.fillStyle = '#ffd23c';
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!inPoly(pts, x + 0.5, y + 0.5)) continue;
    const nx = (x + 0.5 - cx), ny = (y + 0.5 - cy);
    let col = nx + ny < -1.5 ? '#fff7b0' : nx + ny > 3 ? '#e8961e' : '#ffd23c';
    const band = ((x + y + f * 3) % 12);
    if (band < 6) col = mix(col, RB[band], 0.5);
    px(g, x, y, col);
  }
  px(g, 7, 6, '#ffffff'); px(g, 6, 7, '#ffffff'); px(g, 7, 7, '#ffffff');
  const sp = f ? [3, 12] : [12, 3];
  px(g, sp[0], sp[1], '#ffffff'); px(g, sp[0] - 1, sp[1], '#fff7b0'); px(g, sp[0] + 1, sp[1], '#fff7b0'); px(g, sp[0], sp[1] - 1, '#fff7b0'); px(g, sp[0], sp[1] + 1, '#fff7b0');
  outline(c, 0.65, '#5a2a08');
  return c;
}

function hourglassDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const GL = '#d8f4ff', SD = '#ffd060', SD2 = '#e09a28';
  poly(g, [[4, 2.5], [12, 2.5], [8.6, 8], [12, 13.5], [4, 13.5], [7.4, 8]], GL);
  poly(g, [[4, 2.5], [6, 2.5], [8, 7.5], [4.5, 13.5], [4, 13.5], [7, 8]], '#ffffff');
  const top = f ? 2 : 4;
  // upper sand
  const upper = [[5, 12 - top + 3 - 3]];
  void upper;
  for (let y = 4 + (f ? 1 : 0); y <= 6; y++) { const hw = 3.3 - (y - 2.5) * 0.65; rect(g, Math.round(8 - hw), y, Math.round(hw * 2), 1, y % 2 ? SD : SD2); }
  // lower pile
  poly(g, [[4.4, 13.5], [11.6, 13.5], [8, 10.6 + (f ? 0.8 : 0)]], SD); poly(g, [[8, 13.5], [11.6, 13.5], [8, 10.6 + (f ? 0.8 : 0)]], SD2);
  if (f) { px(g, 8, 8, SD); px(g, 8, 9, SD); } else { px(g, 8, 8, SD); }
  // caps + posts
  rect(g, 2, 0, 12, 2, GD[1]); rect(g, 2, 0, 12, 1, GD[0]); rect(g, 2, 1, 12, 1, GD[2]);
  rect(g, 2, 14, 12, 2, GD[1]); rect(g, 2, 14, 12, 1, GD[0]); rect(g, 2, 15, 12, 1, GD[2]);
  rect(g, 3, 2, 1, 12, GD[2]); rect(g, 12, 2, 1, 12, GD[2]);
  px(g, 3, 2, GD[0]);
  outline(c, 0.65, '#3a1c08');
  return c;
}

const KEYP = {
  gold: ['#fff6b8', '#ffd23c', '#c8861e'], ruby: ['#ffc0c8', '#ee3a4e', '#8a1428'], azure: ['#c0ecff', '#3aa6f2', '#1c58b0'],
};
function keyDraw(col, f) {
  const [c, g] = newCanvas(16, 16);
  const K = KEYP[col];
  // shaft
  line(g, 6.5, 6.5, 13, 13, K[2]); line(g, 6.5, 5.5, 12.8, 11.8, K[1]); line(g, 5.5, 6.5, 11.8, 12.8, K[1]);
  line(g, 5.6, 5.8, 11.6, 11.8, K[0]);
  // teeth
  rect(g, 11, 12, 2, 2, K[1]); px(g, 10, 13, K[2]); px(g, 14, 12, K[2]); px(g, 13, 14, K[2]);
  rect(g, 9, 10, 2, 2, K[1]); px(g, 8, 11, K[2]); px(g, 12, 10, K[2]); px(g, 11, 9, K[2]);
  px(g, 12, 13, K[2]); px(g, 10, 10, K[1]);
  // bow
  ell(g, 5, 5, 4, 4, K[2]); ell(g, 5, 5, 3.4, 3.4, K[1]); ell(g, 4.7, 4.7, 2.6, 2.6, K[0]);
  ell(g, 5, 5, 1.6, 1.6, '#000'); g.clearRect(4, 4, 2, 2);
  px(g, 3, 2, '#ffffff'); px(g, 2, 3, '#ffffff');
  const sp = f ? [2, 2] : [14, 14];
  px(g, sp[0], sp[1], '#ffffff'); px(g, sp[0] - 1, sp[1], K[0]); px(g, sp[0] + 1, sp[1], K[0]); px(g, sp[0], sp[1] - 1, K[0]); px(g, sp[0], sp[1] + 1, K[0]);
  outline(c, 0.68, '#2a1408');
  return c;
}

function doorDraw(col) {
  const [c, g] = newCanvas(16, 32);
  const K = KEYP[col];
  const W = ['#c89258', '#a06c3c', '#76492a', '#4a2c18'];
  const ST = ['#aab4c8', '#7e8aa4', '#58627c', '#323a52'];
  // stone arch frame
  rect(g, 0, 0, 16, 32, ST[1]);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) if (hash(x, y, 6) > 0.9) px(g, x, y, ST[2]);
  rect(g, 0, 0, 16, 1, ST[0]); rect(g, 0, 0, 1, 32, ST[0]); rect(g, 15, 0, 1, 32, ST[2]);
  // door recess with arched top
  for (let y = 2; y < 32; y++) for (let x = 2; x < 14; x++) {
    if (y < 6) { const dx = x + 0.5 - 8, dy = y + 0.5 - 8; if (dx * dx + dy * dy > 36) continue; }
    const bx = (x - 2) % 4;
    let cc = bx === 0 ? W[2] : bx === 3 ? W[0] : W[1];
    if (hash(x, y, 8) > 0.9) cc = W[2];
    px(g, x, y, cc);
  }
  // arch outline
  for (let y = 1; y < 8; y++) for (let x = 1; x < 15; x++) {
    const dx = x + 0.5 - 8, dy = y + 0.5 - 8; const d = dx * dx + dy * dy;
    if (d > 36 && d <= 49 && y < 8) px(g, x, y, ST[3]);
  }
  rect(g, 1, 8, 1, 24, ST[3]); rect(g, 14, 8, 1, 24, ST[3]);
  // iron bands
  for (const by of [9, 26]) { rect(g, 2, by, 12, 2, '#3a4258'); rect(g, 2, by, 12, 1, '#6a7694'); for (const x of [3, 12]) px(g, x, by, K[1]); }
  // lock plate
  rect(g, 4, 14, 8, 9, K[2]); rect(g, 4, 14, 8, 1, K[0]); rect(g, 4, 14, 1, 9, K[0]); rect(g, 5, 15, 6, 7, K[1]); rect(g, 5, 15, 6, 1, K[0]);
  rect(g, 10, 15, 1, 7, K[2]); rect(g, 5, 21, 6, 1, K[2]);
  ell(g, 8, 17.6, 1.6, 1.6, '#2a1408'); rect(g, 7, 18, 2, 3, '#2a1408');
  px(g, 5, 15, '#ffffff');
  for (const [x, y] of [[4, 14], [11, 14], [4, 22], [11, 22]]) px(g, x, y, K[2]);
  // bottom sill
  rect(g, 0, 31, 16, 1, ST[3]); rect(g, 1, 30, 14, 1, ST[2]);
  // clear outer arch corners
  for (let y = 0; y < 6; y++) for (let x = 0; x < 16; x++) {
    const dx = x + 0.5 - 8, dy = y + 0.5 - 8; if (dx * dx + dy * dy > 56) g.clearRect(x, y, 1, 1);
  }
  outline(c, 0.7);
  return c;
}

function signDraw() {
  const [c, g] = newCanvas(16, 16);
  const W = ['#e6b878', '#c08a50', '#8f5f36', '#5a3a20'];
  rect(g, 7, 9, 2, 7, W[2]); rect(g, 7, 9, 1, 7, W[1]);
  rect(g, 1, 1, 14, 9, W[1]); rect(g, 1, 1, 14, 1, W[0]); rect(g, 1, 9, 14, 1, W[2]); rect(g, 1, 1, 1, 9, W[0]); rect(g, 14, 1, 1, 9, W[2]);
  for (const y of [3, 5, 7]) { rect(g, 3, y, y === 7 ? 6 : 10, 1, W[3]); }
  px(g, 2, 2, W[3]); px(g, 13, 2, W[3]); px(g, 2, 8, W[3]); px(g, 13, 8, W[3]);
  px(g, 11, 7, W[3]); px(g, 12, 7, W[3]);
  rect(g, 4, 15, 8, 1, '#5fc252'); px(g, 5, 14, '#5fc252'); px(g, 10, 14, '#44a043');
  outline(c, 0.7);
  return c;
}

function springDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const M = ['#f4f8ff', '#b4c2d8', '#6a7a98', '#343e5a'];
  const PD = ['#ff9a8a', '#ee3a3a', '#a01828'];
  rect(g, 2, 14, 12, 2, M[2]); rect(g, 2, 14, 12, 1, M[0]); rect(g, 2, 15, 12, 1, M[3]);
  const top = f ? 5 : 9;   // pad bottom
  // coil
  const y0 = top + 3, y1 = 13;
  for (let y = y0; y <= y1; y++) {
    const k = (y - y0);
    const w = k % 4;
    if (w === 0 || w === 1) { rect(g, 4, y, 8, 1, w === 0 ? M[0] : M[1]); px(g, 3 + (w === 0 ? 1 : 0), y, M[3]); }
    else { rect(g, 4 + 1, y, 6, 1, M[2]); px(g, 4, y, M[3]); px(g, 11, y, M[3]); }
  }
  // pad
  rect(g, 1, top, 14, 3, PD[1]); rect(g, 1, top, 14, 1, PD[0]); rect(g, 1, top + 2, 14, 1, PD[2]);
  px(g, 1, top, PD[2]); px(g, 14, top, PD[2]); px(g, 1, top + 2, PD[2]); px(g, 14, top + 2, PD[2]);
  rect(g, 3, top + 1, 3, 1, '#ffffff');
  if (f) { px(g, 3, 3, '#ffffff'); px(g, 12, 2, '#ffffff'); }
  outline(c, 0.7);
  return c;
}

function checkpointDraw(on, f) {
  const [c, g] = newCanvas(16, 32);
  const M = ['#e8eef6', '#aab6c8', '#6a7690', '#343e5a'];
  // base
  rect(g, 3, 28, 10, 4, '#7c8aa4'); rect(g, 3, 28, 10, 1, '#b4c2d8'); rect(g, 3, 31, 10, 1, '#3a4660'); rect(g, 12, 28, 1, 4, '#58647e');
  // pole
  rect(g, 6, 4, 2, 24, M[1]); rect(g, 6, 4, 1, 24, M[0]); rect(g, 7, 4, 1, 24, M[2]);
  if (!on) {
    ball(g, 7, 3.5, 2.6, 2.6, ['#e4e8ee', '#a0a8b8', '#6a7284']);
    // limp grey flag
    poly(g, [[8, 6], [13, 9], [14, 13], [8, 16]], '#8a94a4');
    poly(g, [[8, 6], [12, 8.3], [8, 11]], '#b4bccb');
    line(g, 8, 15.5, 13.6, 12.5, '#5a6478');
  } else {
    ball(g, 7, 3.5, 2.6, 2.6, ['#fffbd0', '#ffd23c', '#e09a1e']);
    px(g, 5, 2, '#ffffff'); if (f) { px(g, 10, 1, '#ffffff'); px(g, 4, 5, '#fff7b0'); } else { px(g, 3, 3, '#ffffff'); px(g, 10, 4, '#fff7b0'); }
    const w = f ? 1 : -1;
    const top = [[8, 6], [10, 5.6 - w * 0.4], [12, 6.2 + w * 0.4], [15, 5.8 - w * 0.2]];
    const bot = [[15, 12.4 - w * 0.4], [12, 13.6 + w * 0.4], [10, 12.8 - w * 0.4], [8, 14]];
    poly(g, [...top, ...bot], '#2fd8c4');
    poly(g, [[8, 6], [10, 5.6 - w * 0.4], [12, 6.2 + w * 0.4], [15, 5.8 - w * 0.2], [15, 8], [12, 8.4], [10, 8], [8, 8.4]], '#8affea');
    poly(g, [[8, 11], [10, 10.8], [12, 11.2], [15, 10.6], [15, 12.4 - w * 0.4], [12, 13.6 + w * 0.4], [10, 12.8 - w * 0.4], [8, 14]], '#1a98b0');
    // star emblem
    px(g, 11, 9, '#ffffff'); px(g, 10, 9, '#fff7b0'); px(g, 12, 9, '#fff7b0'); px(g, 11, 8, '#fff7b0'); px(g, 11, 10, '#fff7b0');
  }
  outline(c, 0.7);
  return c;
}

function gooalDummy() {}
function goalDraw(f) {
  const [c, g] = newCanvas(32, 32);
  const SN = ['#ffffff', '#eaf4ff', '#bcd6f0', '#8fb2d8'];
  // dome
  const cx = 16, cy = 31;
  for (let y = 12; y < 32; y++) for (let x = 0; x < 32; x++) {
    const dx = (x + 0.5 - cx) / 15.6, dy = (y + 0.5 - cy) / 18.4;
    if (dx * dx + dy * dy > 1) continue;
    const row = Math.floor((y - 12) / 5), off = (row & 1) * 4;
    const lx = (x + off) % 8, ly = (y - 12) % 5;
    let col = SN[1];
    const l = dx * -0.5 + dy * -0.7;
    if (l > 0.35) col = SN[2]; else if (l < -0.55) col = SN[0];
    if (ly === 4) col = SN[3]; else if (lx === 7) col = mix(col, SN[3], 0.8);
    px(g, x, y, col);
  }
  // tunnel entrance
  rect(g, 8, 22, 16, 10, SN[1]); ballc(g, 16, 23, 8, 6, [SN[0], SN[1], SN[2]], { maxY: 24 });
  for (let y = 22; y < 32; y++) for (let x = 8; x < 24; x++) { const ly = (y - 22) % 5; if (ly === 4 && y > 23) px(g, x, y, SN[3]); }
  rect(g, 8, 24, 1, 8, SN[2]); rect(g, 23, 24, 1, 8, SN[3]); rect(g, 8, 23, 16, 1, SN[0]);
  // doorway
  const gl = f ? ['#fff6c0', '#ffe27a', '#ffb23c'] : ['#fff0a0', '#ffd24a', '#ff9a2a'];
  for (let y = 24; y < 32; y++) for (let x = 11; x < 21; x++) {
    const dx = x + 0.5 - 16, dy = y + 0.5 - 25;
    if (y < 27 && dx * dx / 25 + (dy * dy) / 12 > 1) continue;
    const t = (y - 24) / 8;
    px(g, x, y, t < 0.3 ? gl[0] : t < 0.7 ? gl[1] : gl[2]);
  }
  rect(g, 11, 27, 1, 5, '#3a2a28'); rect(g, 20, 27, 1, 5, '#3a2a28');
  for (const x of [13, 18]) px(g, x, f ? 28 : 29, '#ffffff');
  // flag
  rect(g, 16, 1, 1, 11, '#7a5a3a'); px(g, 16, 1, '#ffd23c');
  const w = f ? 1 : 0;
  poly(g, [[17, 2], [21, 2 + w * 0.5], [25, 2.8 - w * 0.5], [25, 6.6 - w * 0.5], [21, 6 + w * 0.5], [17, 7]], '#ff5a6a');
  poly(g, [[17, 2], [21, 2 + w * 0.5], [25, 2.8 - w * 0.5], [25, 4], [21, 3.6 + w * 0.5], [17, 4]], '#ff9aa4');
  px(g, 21, 4, '#ffffff');
  outline(c, 0.7);
  return c;
}

function sawDraw(f) {
  const [c, g] = newCanvas(16, 16);
  const cx = 8, cy = 8;
  const off = f * (Math.PI / 8);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = off + (i * Math.PI * 2) / n;
    const a1 = a - 0.38, a2 = a + 0.2;
    poly(g, [[cx + Math.cos(a1) * 5, cy + Math.sin(a1) * 5], [cx + Math.cos(a + 0.18) * 7.4, cy + Math.sin(a + 0.18) * 7.4], [cx + Math.cos(a2) * 5.4, cy + Math.sin(a2) * 5.4]], '#e4f0ff');
    line(g, cx + Math.cos(a1) * 5, cy + Math.sin(a1) * 5, cx + Math.cos(a + 0.18) * 7.2, cy + Math.sin(a + 0.18) * 7.2, '#ffffff');
  }
  ball(g, cx, cy, 5.6, 5.6, ['#f4faff', '#b8c8dc', '#6e82a4']);
  // holes
  for (let i = 0; i < 4; i++) { const a = off * 2 + (i * Math.PI) / 2 + Math.PI / 4; const hx = Math.round(cx - 0.5 + Math.cos(a) * 3.2), hy = Math.round(cy - 0.5 + Math.sin(a) * 3.2); px(g, hx, hy, '#3a4a6c'); }
  ell(g, cx, cy, 1.8, 1.8, '#3a4a6c'); px(g, 7, 7, '#8fa8d0'); px(g, 8, 8, '#1c2848');
  outline(c, 0.7);
  return c;
}

function heartDraw(full) {
  const [c, g] = newCanvas(8, 8);
  const rows = ['.#.#.', '#####', '#####', '.###.', '..#..'];
  if (full) {
    const P = { '#': '#ff3a52' };
    art(g, rows, P, 2, 1);
    px(g, 2, 2, '#ffa0b0'); px(g, 3, 2, '#ff6a80'); px(g, 3, 3, '#ff6a80');
    px(g, 6, 3, '#b01830'); px(g, 5, 4, '#b01830'); px(g, 4, 5, '#b01830');
  } else {
    art(g, rows, { '#': '#4c4058' }, 2, 1);
    px(g, 2, 2, '#6a5c78'); px(g, 6, 3, '#34283e');
  }
  outline(c, 0.75);
  return c;
}

// ---------------------------------------------------------------- platform pieces
function platDraw(kind, part, th) {
  const [c, g] = newCanvas(16, 8);
  const P = pal(th);
  const L = part === 'l', R = part === 'r';
  if (kind === 'plat') {
    let B, top, bot;
    if (th === 'ice') { B = ['#d4eaf8', '#9ab6d8', '#6c88b4', '#445a88']; top = '#ffffff'; }
    else if (th === 'forest') { B = P.wood; top = '#68c852'; }
    else if (th === 'cave') { B = ['#9a92d0', '#6f66ac', '#4c4580', '#2e2a58']; top = '#c8bcff'; }
    else { B = ['#8a8494', '#5e5868', '#403a4a', '#241f2c']; top = '#ff9a3a'; }
    rect(g, 0, 1, 16, 6, B[1]);
    rect(g, 0, 1, 16, 1, B[0]); rect(g, 0, 5, 16, 1, B[2]); rect(g, 0, 6, 16, 1, B[3]);
    for (let x = 0; x < 16; x++) if (hash(x, 3, 14) > 0.7) px(g, x, 3, B[2]), px(g, x, 2, B[0]);
    // top layer
    rect(g, 0, 0, 16, 1, top);
    if (th === 'ice') { rect(g, 0, 1, 16, 1, '#e4f2fc'); for (const x of [2, 3, 8, 12]) px(g, x, 2, '#bcd8ee'); for (const x of [4, 11]) { px(g, x, 7, '#bcd8ee'); } px(g, 4, 7, '#d4ecf8'); px(g, 11, 7, '#d4ecf8'); px(g, 11, 6, '#d4ecf8'); }
    if (th === 'forest') { for (const x of [1, 5, 9, 13]) { px(g, x, 0, '#9fea62'); } for (const x of [3, 7, 11]) px(g, x, 1, '#44a043'); px(g, 6, 7, '#44a043'); px(g, 6, 6, '#63c34c'); px(g, 12, 7, '#44a043'); }
    if (th === 'cave') { for (const x of [3, 11]) { px(g, x, 3, '#7ff7e6'); px(g, x, 4, '#25b8a8'); } px(g, 7, 7, '#7ff7e6'); px(g, 7, 6, '#35b09a'); }
    if (th === 'volcano') { for (const x of [3, 7, 11]) { px(g, x, 3, '#ff7a2a'); px(g, x, 4, '#e8581e'); } px(g, 7, 7, '#ff7a2a'); }
    // rivets
    for (const x of [7, 8]) px(g, x, 4, B[3]);
    px(g, 7, 3, B[0]);
    if (L) { for (let y = 0; y < 8; y++) px(g, 0, y, y === 0 || y === 7 ? 0 : B[3]); g.clearRect(0, 0, 1, 1); g.clearRect(0, 7, 1, 1); px(g, 1, 0, top); px(g, 1, 1, B[0]); px(g, 1, 3, B[0]); px(g, 2, 4, B[3]); px(g, 3, 4, B[0]); g.clearRect(0, 0, 2, 0); px(g, 1, 7, B[3]); }
    if (R) { for (let y = 0; y < 8; y++) px(g, 15, y, B[3]); g.clearRect(15, 0, 1, 1); g.clearRect(15, 7, 1, 1); px(g, 14, 1, B[1]); px(g, 14, 2, B[2]); px(g, 12, 4, B[3]); px(g, 13, 4, B[0]); }
    if (!L && !R) { px(g, 0, 0, top); }
  } else {
    // drop platform: crumbly slab with cracks
    const S0 = P.stone;
    const D = [mix(S0[0], '#f0d8a0', 0.55), mix(S0[1], '#d8b878', 0.6), mix(S0[2], '#a88858', 0.6), mix(S0[3], '#5a4430', 0.6)];
    rect(g, 0, 0, 16, 7, D[1]);
    for (let y = 0; y < 7; y++) for (let x = 0; x < 16; x++) { const n = hash(x + (part === 'm' ? 0 : part === 'l' ? 1 : 2) * 0, y, 17); if (n < 0.15) px(g, x, y, D[2]); else if (n > 0.9) px(g, x, y, D[0]); }
    rect(g, 0, 0, 16, 1, D[0]); rect(g, 0, 1, 16, 1, mix(D[0], D[1], 0.5)); rect(g, 0, 5, 16, 1, D[2]); rect(g, 0, 6, 16, 1, D[3]);
    // cracks
    line(g, 5, 1, 6, 3, D[3]); line(g, 6, 3, 5, 5, D[3]); line(g, 6, 3, 8, 4, D[3]);
    line(g, 12, 2, 11, 4, D[3]); line(g, 11, 4, 12, 6, D[3]);
    // hanging chips
    px(g, 3, 7, D[2]); px(g, 9, 7, D[2]); px(g, 10, 7, D[3]); px(g, 14, 7, D[2]);
    // warning chevrons on the face
    px(g, 8, 2, '#ffb02a'); px(g, 9, 3, '#ffb02a'); px(g, 8, 4, '#ffb02a');
    if (L) { for (let y = 0; y < 7; y++) px(g, 0, y, D[3]); g.clearRect(0, 0, 1, 1); px(g, 1, 6, D[3]); }
    if (R) { for (let y = 0; y < 7; y++) px(g, 15, y, D[3]); g.clearRect(15, 0, 1, 1); px(g, 14, 6, D[3]); }
  }
  // seamless outline: only along top edge / ends: do an outline inside the 8px box (bottom row reserved)
  outline(c, 0.7);
  return c;
}
