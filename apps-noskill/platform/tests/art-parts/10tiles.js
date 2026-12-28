// ---------------------------------------------------------------- solid tiles
function ballc(g, cx, cy, rx, ry, cols, opt = {}) {
  // like ball() but supports vertical clipping
  const maxY = opt.maxY ?? 1e9, minY = opt.minY ?? -1e9;
  const lx = opt.lx ?? -0.55, ly = opt.ly ?? -0.65;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    if (y >= maxY || y < minY) continue;
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const l = dx * lx + dy * ly;
      let c = cols[1];
      if (l < -0.5 && d2 < 0.85) c = cols[0];
      else if (l > 0.4 || (d2 > 0.9 && l > 0.05)) c = cols[2];
      px(g, x, y, c);
    }
  }
}

const CAP_PROFILE = {
  ice: [5, 5, 6, 6, 5, 5, 4, 5, 6, 6, 5, 4, 5, 5, 6, 5],
  forest: [5, 6, 5, 7, 5, 5, 6, 7, 5, 6, 5, 5, 7, 6, 5, 5],
  cave: [5, 5, 6, 5, 5, 5, 6, 6, 5, 5, 5, 6, 5, 5, 6, 5],
  volcano: [5, 5, 6, 6, 5, 5, 5, 6, 5, 6, 6, 5, 5, 5, 6, 5],
};

function bodyColor(P, th, kind, x, y) {
  const n = hash(x, y, kind === 'ground' ? 1 : kind === 'stone' ? 2 : 3);
  if (kind === 'ground') {
    const E = P.earth;
    let c = n < 0.1 ? E[2] : n > 0.93 ? E[0] : E[1];
    if (th === 'cave') {
      if ((y + ((x >> 2) & 1) * 2) % 8 === 5) c = E[2];
      if ((y + ((x >> 2) & 1) * 2) % 8 === 4 && n > 0.5) c = E[0];
      if (hash(x, y, 9) > 0.975) c = P.glow;
    } else if (th === 'forest') {
      for (const [bx, by] of [[3, 8], [11, 6], [7, 12], [13, 12]]) if ((x === bx || x === bx + 1) && (y === by || y === by + 1)) c = (x === bx && y === by) ? E[0] : E[2];
      if (hash(x, y, 4) > 0.985) c = '#5fc252';
    } else if (th === 'ice') {
      if (hash(x, y, 8) > 0.95) c = '#dcebfa';
      for (const [bx, by] of [[4, 9], [11, 12]]) if (x >= bx && x <= bx + 2 && y >= by && y <= by + 1) c = (y === by) ? E[0] : E[2];
    } else {
      const sp = [[3, 8], [4, 9], [5, 9], [10, 13], [11, 13], [11, 12], [13, 9], [8, 6]];
      for (const [bx, by] of sp) if (x === bx && y === by) c = (bx === 4 || bx === 11 || bx === 8) ? '#ff9a3a' : '#e8581e';
    }
    return c;
  }
  if (kind === 'stone') {
    const S = P.stone;
    const bx = x & 7, by = y & 7;
    let c = S[1];
    if (n < 0.14) c = S[2]; else if (n > 0.93) c = S[0];
    if (by === 0 || bx === 0) c = S[0];
    if (by === 7 || bx === 7) c = S[2];
    if ((bx === 7 && by === 7) || (bx === 0 && by === 7) || (bx === 7 && by === 0)) c = S[3];
    if (th === 'volcano' && bx === 3 && by === 3 && ((x >> 3) + (y >> 3)) % 2 === 0) c = '#ff7a2a';
    if (th === 'cave' && bx === 4 && by === 4 && ((x >> 3) + (y >> 3)) % 2 === 1) c = P.glow;
    if (th === 'forest' && by === 1 && bx > 1 && bx < 6 && n > 0.3) c = '#6aa05a';
    return c;
  }
  const I = P.ice;
  const d = (x + y) & 15;
  let c = I[1];
  if (n < 0.1) c = I[2];
  if (d === 3 || d === 4) c = I[0];
  if (d === 9 && n > 0.3) c = I[0];
  if (d === 10) c = I[2];
  if (d === 14 && n > 0.6) c = I[0];
  if (hash(x, y, 7) > 0.97) c = '#ffffff';
  return c;
}

function solidTile(g, P, th, kind, mask) {
  const up = mask & 1, rt = mask & 2, dn = mask & 4, lf = mask & 8;
  const B = kind === 'ground' ? P.earth : kind === 'stone' ? P.stone : P.ice;
  const edgeDk = B[3];
  const C = P.cap;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(g, x, y, bodyColor(P, th, kind, x, y));
  let capH = new Array(16).fill(0);
  let capOut = edgeDk;
  if (!up) {
    if (kind === 'ice') {
      capOut = P.ice[3];
      for (let x = 0; x < 16; x++) { px(g, x, 1, '#ffffff'); px(g, x, 2, lt(P.ice[0], 0.4)); capH[x] = 3; }
      for (let x = 0; x < 16; x++) if (hash(x, 0, 41) > 0.5) px(g, x, 2, '#ffffff');
    } else {
      capOut = C[3];
      for (let x = 0; x < 16; x++) {
        const dpt = kind === 'ground' ? CAP_PROFILE[th][x] : Math.max(3, CAP_PROFILE[th][x] - 3);
        capH[x] = dpt + 1;
        for (let y = 1; y < dpt; y++) {
          const n = hash(x, y, 21);
          let c;
          if (th === 'ice') { c = y === 1 ? C[0] : y < dpt - 1 ? C[1] : C[2]; if (y === 2 && n > 0.75) c = C[0]; }
          else if (th === 'forest') { c = y === 1 ? lt(C[0], 0.2 * (x % 2)) : y === 2 ? C[0] : y < dpt - 1 ? C[1] : C[2]; if (y > 2 && y < dpt - 1 && n > 0.82) c = C[2]; }
          else if (th === 'cave') { c = y === 1 ? C[0] : y < dpt - 1 ? C[1] : C[2]; if (y > 1 && n > 0.93) c = P.glow; else if (y > 1 && n < 0.05) c = '#ff8ae0'; }
          else { c = y === 1 ? C[0] : y < dpt - 1 ? C[1] : C[2]; if (y > 1 && n > 0.84) c = C[2]; if (y > 1 && n < 0.05) c = '#ff7a2a'; }
          px(g, x, y, c);
        }
        px(g, x, dpt, th === 'forest' && hash(x, 3, 30) > 0.5 ? C[2] : th === 'ice' ? '#6d89b4' : (th === 'volcano' && hash(x, 5, 31) > 0.7) ? '#e8581e' : C[3]);
      }
      if (th === 'ice') for (const x of [2, 7, 12]) px(g, x, 1, '#ffffff');
    }
    for (let x = 0; x < 16; x++) px(g, x, 0, capOut);
  }
  const sideCol = (x, hiX, hiC) => {
    for (let y = 0; y < 16; y++) {
      const incap = y < capH[x === 0 ? 0 : 15];
      px(g, x, y, incap ? capOut : edgeDk);
      if (!incap && hiC && kind !== 'stone') px(g, hiX, y, hiC);
    }
  };
  if (!lf) sideCol(0, 1, kind === 'ground' ? B[0] : lt(B[0], 0.2));
  if (!rt) sideCol(15, 14, B[2]);
  if (!dn) for (let x = 0; x < 16; x++) { px(g, x, 15, edgeDk); if (kind !== 'stone') px(g, x, 14, B[2]); }
  const cut = (x, y) => g.clearRect(x, y, 1, 1);
  if (!up && !lf) { cut(0, 0); px(g, 1, 0, capOut); px(g, 0, 1, capOut); }
  if (!up && !rt) { cut(15, 0); px(g, 14, 0, capOut); px(g, 15, 1, capOut); }
  if (!dn && !lf) { cut(0, 15); px(g, 1, 15, edgeDk); px(g, 0, 14, edgeDk); }
  if (!dn && !rt) { cut(15, 15); px(g, 14, 15, edgeDk); px(g, 15, 14, edgeDk); }
}

// ---------------------------------------------------------------- lava
function lavaTile(g, P, th, mask, frame) {
  const up = mask & 1;
  const L = P.lava;
  const s = frame / 4, TAU = Math.PI * 2;
  const surf = (x) => 2 + Math.round(1.1 * Math.sin(TAU * (x / 16 * 2 + s)) + 0.6 * Math.sin(TAU * (x / 16 * 3 - s * 2)));
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let top = 0;
    if (!up) { top = surf(x); if (y < top) continue; }
    const u0 = x / 16, v0 = y / 16;
    const u = u0 + 0.07 * Math.sin(TAU * (v0 * 2 - s)), v = v0 + 0.07 * Math.sin(TAU * (u0 * 3 + s));
    const f = 0.9 * Math.sin(TAU * (u * 1 + v * 1 + s)) + 0.8 * Math.sin(TAU * (u * 2 - v * 1 - s)) + 0.7 * Math.cos(TAU * (u * 1 - v * 3 + s * 1)) + (hash(x, y, 5) - 0.5) * 0.5;
    let c;
    if (f > 1.55) c = L[0]; else if (f > 0.75) c = L[1]; else if (f > -0.7) c = L[2]; else if (f > -1.55) c = L[3]; else c = L[4];
    if (!up) {
      if (y === top) c = L[0];
      else if (y === top + 1) c = f > 0.3 ? L[0] : L[1];
      else if (y === top + 2) c = f > 0.7 ? L[1] : L[2];
    }
    px(g, x, y, c);
  }
  if (!up) {
    [[4, 0], [11, 2]].forEach(([bx, off]) => {
      const ph = (frame + off) & 3, sy = surf(bx);
      if (ph === 1) px(g, bx, sy - 1, L[1]);
      else if (ph === 2) { rect(g, bx - 1, sy - 1, 3, 1, L[1]); px(g, bx, sy - 2, L[0]); }
      else if (ph === 3) { px(g, bx - 1, sy - 2, L[0]); px(g, bx + 1, sy - 2, L[0]); px(g, bx, sy - 1, L[2]); }
    });
  }
}

// ---------------------------------------------------------------- ladder
function ladderTile(g, P, th, mask) {
  const up = mask & 1;
  const y0 = up ? 0 : 1;
  const RX = [2, 11];
  if (th === 'ice') {
    const W = P.wood;
    for (const rx of RX) { rect(g, rx, y0, 3, 16 - y0, W[1]); rect(g, rx, y0, 1, 16 - y0, W[0]); rect(g, rx + 2, y0, 1, 16 - y0, W[2]); }
    for (const ry of [3, 11]) { rect(g, 5, ry, 6, 3, W[1]); rect(g, 5, ry, 6, 1, W[0]); rect(g, 5, ry + 2, 6, 1, W[2]); px(g, 3, ry + 1, '#aab4c8'); px(g, 12, ry + 1, '#aab4c8'); }
    for (const [x, y] of [[2, y0], [3, y0], [11, y0], [12, y0], [13, y0], [7, 2], [8, 2], [6, 10], [9, 10]]) px(g, x, y, '#ffffff');
    if (!up) { px(g, 2, 0, W[3]); px(g, 4, 0, W[3]); px(g, 11, 0, W[3]); px(g, 13, 0, W[3]); px(g, 3, 0, W[0]); px(g, 12, 0, W[0]); }
  } else if (th === 'forest') {
    const V = P.leaf;
    for (let y = y0; y < 16; y++) {
      const o = Math.round(Math.sin(y / 16 * Math.PI * 2) * 1.2), o2 = Math.round(Math.sin(y / 16 * Math.PI * 2 + 2.5) * 1.2);
      px(g, 2 + o, y, V[0]); px(g, 3 + o, y, V[1]); px(g, 4 + o, y, V[2]);
      px(g, 11 + o2, y, V[0]); px(g, 12 + o2, y, V[1]); px(g, 13 + o2, y, V[2]);
    }
    for (const ry of [3, 11]) for (let x = 5; x < 11; x++) { const k = x % 4 < 2; px(g, x, ry + (k ? 0 : 1), V[1]); px(g, x, ry + (k ? 1 : 2), V[3]); px(g, x, ry + (k ? 0 : 1) - 0, k ? V[0] : V[1]); }
    for (const [x, y] of [[0, 6], [1, 6], [15, 14], [14, 14], [1, 13], [14, 7], [0, 2], [15, 9]]) { if (y >= y0) px(g, x, y, V[1]); if (y >= y0 && x < 2) px(g, x + 1, y + 1 < 16 ? y + 1 : y, V[0]); }
    for (const [x, y] of [[1, 5], [14, 6], [2, 13]]) px(g, x, y, '#e8f8a0');
  } else if (th === 'cave') {
    const W = P.wood;
    for (const rx of RX) for (let y = y0; y < 16; y++) {
      const c = (y >> 1) & 1 ? '#d8c090' : '#a88c60';
      px(g, rx + 1, y, c); px(g, rx, y, (y >> 1) & 1 ? '#f0dcb0' : '#c8aa78'); px(g, rx + 2, y, '#6a5238');
    }
    for (const ry of [3, 11]) { rect(g, 4, ry, 8, 2, W[1]); rect(g, 4, ry, 8, 1, W[0]); rect(g, 4, ry + 2, 8, 1, W[3]); px(g, 3, ry, '#6a5238'); px(g, 3, ry + 1, '#6a5238'); px(g, 12, ry, '#6a5238'); px(g, 12, ry + 1, '#6a5238'); }
    if (!up) { for (const rx of RX) { px(g, rx - 1, 1, '#6a5238'); px(g, rx + 3, 1, '#6a5238'); px(g, rx, 0, '#d8c090'); px(g, rx + 1, 0, '#a88c60'); px(g, rx + 2, 0, '#6a5238'); } }
  } else {
    const M = P.metal;
    for (const rx of RX) { rect(g, rx, y0, 3, 16 - y0, M[1]); rect(g, rx, y0, 1, 16 - y0, M[0]); rect(g, rx + 2, y0, 1, 16 - y0, M[2]); }
    for (const ry of [3, 11]) { rect(g, 5, ry, 6, 3, M[1]); rect(g, 5, ry, 6, 1, M[0]); rect(g, 5, ry + 2, 6, 1, M[3]); px(g, 3, ry + 1, '#ff9a3a'); px(g, 12, ry + 1, '#ff9a3a'); }
    if (!up) { rect(g, 1, 0, 5, 2, M[0]); rect(g, 10, 0, 5, 2, M[0]); px(g, 2, 1, M[2]); px(g, 13, 1, M[2]); }
  }
  // dark outline columns on rails for contrast (not on topmost row)
  const o = P[th === 'ice' ? 'wood' : th === 'forest' ? 'leaf' : th === 'cave' ? 'wood' : 'metal'][3];
  void o;
}

// ---------------------------------------------------------------- spikes
function spikeUpCanvas(P, th) {
  const [c, g] = newCanvas(16, 16);
  const S = P.spk, M = P.metal;
  // base plate
  rect(g, 0, 13, 16, 3, M[2]); rect(g, 0, 13, 16, 1, M[0]); rect(g, 0, 15, 16, 1, M[3]);
  for (const x of [1, 6, 9, 14]) px(g, x, 14, M[3]);
  for (let k = 0; k < 3; k++) {
    const cx = 8 / 3 + k * 16 / 3;
    for (let y = 2; y < 13; y++) {
      const d = y - 2;
      const hw = 0.5 + d * 0.245;
      for (let x = Math.floor(cx - 3.2); x <= Math.ceil(cx + 3.2); x++) {
        if (x < 0 || x > 15) continue;
        const dx = x + 0.5 - cx;
        if (Math.abs(dx) > hw) continue;
        let col = S[1];
        if (dx < -hw * 0.35) col = S[0]; else if (dx > hw * 0.35) col = S[2];
        if (dx > hw - 0.9 && d > 3) col = S[3];
        if (th === 'volcano' && d < 3) col = d === 0 ? '#ffd23c' : '#ff6a2a';
        px(g, x, y, col);
      }
    }
  }
  outline(c, 0.5);
  return c;
}

// ---------------------------------------------------------------- blocks
function blockBase(g, B, rivets, borderCol) {
  const dkc = borderCol || B[3];
  rect(g, 0, 0, 16, 16, B[1]);
  rect(g, 1, 1, 14, 1, B[0]); rect(g, 1, 1, 1, 14, B[0]);
  rect(g, 2, 14, 13, 1, B[2]); rect(g, 14, 2, 1, 13, B[2]);
  g.fillStyle = dkc;
  g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(15, 0, 1, 16);
  if (rivets) for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) { px(g, x, y, B[3]); px(g, x - 0, y - 0, B[3]); px(g, x === 2 ? x : x, y, B[3]); }
  if (rivets) for (const [x, y] of [[3, 3], [12, 3], [3, 12], [12, 12]]) { px(g, x, y, B[0]); }
}

function brickTile(g, P) {
  const B = P.brick;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const row = y >> 2, off = (row & 1) * 4;
    const bi = (x + off) >> 3;
    const n = hash(bi, row, 77);
    let c = n < 0.3 ? B[1] : n < 0.65 ? mix(B[1], B[0], 0.25) : mix(B[1], B[2], 0.3);
    const ly = y & 3, lx = (x + off) & 7;
    if (ly === 3) c = B[3];
    else if (lx === 7) c = B[3];
    else if (ly === 0) c = B[0];
    else if (lx === 0) c = mix(B[0], B[1], 0.4);
    else if (ly === 2 && hash(x, y, 78) > 0.6) c = B[2];
    px(g, x, y, c);
  }
  for (let i = 0; i < 16; i++) { px(g, 0, i, B[3]); px(g, 15, i, B[3]); px(g, i, 15, B[3]); px(g, i, 0, B[0]); }
  px(g, 0, 0, B[3]);
}

function bonusTile(g, P, th, frame) {
  const G = ['#ffe48a', '#f6b83a', '#d47f1e', '#7a3f14'];
  blockBase(g, G, true);
  // coin emblem
  ell(g, 8, 8, 4, 5, '#8a4a14');
  ell(g, 8, 8, 3.2, 4.2, '#ffd74a');
  rect(g, 7, 5, 2, 6, '#fff4b0'); rect(g, 7, 6, 1, 4, '#c8861e');
  px(g, 6, 6, '#fff9d0'); px(g, 6, 7, '#fff4b0');
  // moving shine
  const k = [-6, 5, 13, 22][frame & 3];
  for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
    const d = x + y - k;
    if (d === 0 || d === 1) { const id = g.getImageData(x, y, 1, 1).data; px(g, x, y, toHex(id[0] + (255 - id[0]) * 0.6, id[1] + (255 - id[1]) * 0.6, id[2] + (255 - id[2]) * 0.6)); }
  }
}
function powerTile(g, P, th, frame) {
  const G = ['#b8a6ff', '#7f66e8', '#5238b8', '#251a6a'];
  blockBase(g, G, true);
  // diamond gem with sparkle
  poly(g, [[8, 3], [12, 8], [8, 13], [4, 8]], '#3a2a98');
  poly(g, [[8, 4], [11, 8], [8, 12], [5, 8]], '#58e4e0');
  poly(g, [[8, 4], [8, 12], [5, 8]], '#a8fff4');
  poly(g, [[8, 8], [11, 8], [8, 12]], '#2aa8c8');
  px(g, 7, 6, '#ffffff');
  const sp = [[11, 3], [4, 11], [12, 12], [3, 4]][frame & 3];
  px(g, sp[0], sp[1], '#ffffff'); px(g, sp[0] - 1, sp[1], '#d8d0ff'); px(g, sp[0] + 1, sp[1], '#d8d0ff'); px(g, sp[0], sp[1] - 1, '#d8d0ff'); px(g, sp[0], sp[1] + 1, '#d8d0ff');
}
function usedTile(g, P) {
  const U = ['#a39aa4', '#877e8a', '#6a6270', '#403a48'];
  blockBase(g, U, true);
  rect(g, 4, 4, 8, 8, U[2]); rect(g, 4, 4, 8, 1, U[3]); rect(g, 4, 4, 1, 8, U[3]); rect(g, 5, 11, 7, 1, U[0]); rect(g, 11, 5, 1, 7, U[0]);
  for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) if (hash(x, y, 5) > 0.7) px(g, x, y, mix(U[2], U[3], 0.5));
}
function crumbleTile(g, P, th) {
  const S0 = P.stone;
  const base = [mix(S0[0], '#f0d8a0', 0.55), mix(S0[1], '#d8b878', 0.6), mix(S0[2], '#a88858', 0.6), mix(S0[3], '#5a4430', 0.6)];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = hash(x, y, 91);
    px(g, x, y, n < 0.15 ? base[2] : n > 0.9 ? base[0] : base[1]);
  }
  rect(g, 1, 1, 14, 1, base[0]); rect(g, 1, 1, 1, 14, base[0]);
  rect(g, 2, 14, 13, 1, base[2]); rect(g, 14, 2, 1, 13, base[2]);
  for (let i = 0; i < 16; i++) { const c = i % 4 === 3 ? base[1] : base[3]; px(g, i, 0, c); px(g, i, 15, c); px(g, 0, i, c); px(g, 15, i, c); }
  const cr = base[3];
  line(g, 4, 0, 5, 4, cr); line(g, 5, 4, 3, 8, cr); line(g, 3, 8, 6, 11, cr); line(g, 6, 11, 5, 15, cr);
  line(g, 5, 4, 9, 6, cr); line(g, 11, 15, 10, 11, cr); line(g, 10, 11, 13, 8, cr); line(g, 13, 8, 12, 4, cr);
  px(g, 9, 7, base[3]); px(g, 7, 12, base[3]);
  for (const [x, y] of [[4, 5], [6, 4], [4, 9], [7, 11], [11, 11], [12, 9]]) px(g, x, y, base[0]);
  g.clearRect(15, 0, 1, 1); g.clearRect(0, 15, 1, 1); px(g, 14, 0, cr); px(g, 15, 1, cr); px(g, 1, 15, cr); px(g, 0, 14, cr);
}
function onewayTile(g, P, th) {
  const W = P.wood;
  if (th === 'volcano') { // iron grate
    const M = P.metal;
    rect(g, 0, 0, 16, 5, M[1]); rect(g, 0, 0, 16, 1, M[0]); rect(g, 0, 3, 16, 1, M[2]); rect(g, 0, 4, 16, 1, M[3]);
    for (const x of [3, 7, 11, 15]) { rect(g, x - 1, 1, 1, 2, M[3]); px(g, x, 1, '#ff7a2a'); px(g, x, 2, '#c8401a'); }
    px(g, 0, 1, M[3]); px(g, 0, 2, M[3]);
  } else if (th === 'cave') { // crystal slab
    const S = P.stone;
    rect(g, 0, 0, 16, 5, S[1]); rect(g, 0, 0, 16, 1, S[0]); rect(g, 0, 3, 16, 1, S[2]); rect(g, 0, 4, 16, 1, S[3]);
    for (let x = 0; x < 16; x++) if (hash(x, 0, 12) > 0.6) px(g, x, 1, S[0]);
    for (const x of [3, 12]) { px(g, x, 1, P.glow); px(g, x, 2, '#35b09a'); }
    px(g, 7, 0, P.glow);
  } else {
    rect(g, 0, 0, 16, 5, W[1]); rect(g, 0, 0, 16, 1, W[0]); rect(g, 0, 3, 16, 1, W[2]); rect(g, 0, 4, 16, 1, W[3]);
    for (let x = 0; x < 16; x++) if (hash(x, 1, 13) > 0.7) px(g, x, 2, W[2]);
    px(g, 0, 1, W[3]); px(g, 0, 2, W[3]); px(g, 8, 1, W[3]); px(g, 8, 2, W[3]);
    for (const x of [3, 12]) { px(g, x, 2, W[3]); px(g, x, 1, W[0]); }
    if (th === 'ice') { rect(g, 0, 0, 16, 1, '#ffffff'); for (let x = 0; x < 16; x++) { if ((x * 5 + 3) % 7 < 4) px(g, x, 1, '#e4f2fc'); } px(g, 5, 2, '#bcdcf0'); px(g, 11, 2, '#bcdcf0'); }
    else { for (const x of [2, 3, 9, 13]) px(g, x, 0, '#68c852'); for (const x of [3, 9, 13]) px(g, x, 1, '#44a043'); px(g, 13, 2, '#2a7236'); }
  }
}
function convTile(g, P, th, dir, frame) {
  const [bd, bl, ch] = P.belt, M = P.metal;
  rect(g, 0, 0, 16, 16, M[2]);
  // belt strip
  rect(g, 0, 0, 16, 6, bd); rect(g, 0, 0, 16, 1, bl); rect(g, 0, 5, 16, 1, dk(bd, 0.4));
  const off = (((frame & 3) * 2 * dir) % 8 + 8) % 8;
  for (let k = -1; k < 3; k++) {
    const x0 = off + 8 * k;
    const cells = dir > 0 ? [[0, 1], [1, 1], [1, 2], [2, 2], [1, 3], [2, 3], [0, 4], [1, 4]] : [[2, 1], [1, 1], [1, 2], [0, 2], [1, 3], [0, 3], [2, 4], [1, 4]];
    for (const [cx, cy] of cells) { const xx = x0 + cx + 1; if (xx >= 0 && xx < 16) px(g, xx, cy, ch); }
  }
  // housing
  rect(g, 0, 6, 16, 10, M[2]); rect(g, 0, 6, 16, 1, M[3]); rect(g, 0, 7, 16, 1, M[1]);
  rect(g, 0, 14, 16, 1, M[3]); rect(g, 0, 15, 16, 1, dk(M[3], 0.4));
  for (let x = 0; x < 16; x++) if (hash(x, 9, 3) > 0.8) px(g, x, 10, M[1]);
  for (const gx of [4, 12]) {
    ell(g, gx, 10.5, 3.4, 3.4, M[3]); ell(g, gx, 10.5, 2.6, 2.6, M[1]); ell(g, gx, 10.5, 1.2, 1.2, M[3]);
    const a = (frame & 3) * Math.PI / 2 * dir;
    for (let i = 0; i < 4; i++) { const an = a + i * Math.PI / 2; px(g, Math.round(gx - 0.5 + Math.cos(an) * 2.2), Math.round(10 + Math.sin(an) * 2.2), i === 0 ? ch : M[0]); }
  }
  rect(g, 0, 6, 1, 9, M[3]); rect(g, 15, 6, 1, 9, M[3]); rect(g, 0, 0, 1, 6, dk(bd, 0.5)); rect(g, 15, 0, 1, 6, dk(bd, 0.5));
}

// ---------------------------------------------------------------- decor
function clumpLeaf(g, L, cx, cy, rx, ry, opt) { ballc(g, cx, cy, rx, ry, [L[0], L[1], L[2]], opt); }

function tuft(g, P, th) {
  if (th === 'ice') {
    line(g, 6, 13, 4, 7, '#a89868'); line(g, 8, 13, 9, 6, '#b8a878'); line(g, 10, 13, 12, 8, '#8a7a50'); line(g, 7, 13, 7, 9, '#9a8a5c');
    ballc(g, 8, 14.5, 6, 3.4, [P.cap[0], P.cap[1], P.cap[2]]);
    ballc(g, 3.5, 15, 3, 2, [P.cap[0], P.cap[1], P.cap[2]]);
    ballc(g, 12.5, 15, 3, 2, [P.cap[0], P.cap[1], P.cap[2]]);
  } else if (th === 'forest') {
    const L = P.leaf;
    const bl = [[3, 8, 1], [5, 5, 0], [7, 7, 2], [8, 4, 0], [10, 7, 1], [12, 6, 0], [13, 9, 2]];
    for (const [tx, ty, k] of bl) line(g, tx > 8 ? tx - 1 - (tx - 8) * 0.3 : tx + 1, 15, tx, ty, L[k]);
    for (const [tx, ty] of bl) px(g, tx, ty, L[0]);
    rect(g, 3, 14, 10, 2, L[2]); rect(g, 4, 13, 8, 1, L[1]);
    px(g, 5, 14, L[1]); px(g, 9, 14, L[1]);
  } else if (th === 'cave') {
    const L = P.leaf;
    ballc(g, 8, 15, 7, 2.6, [L[1], L[2], L[3]]);
    for (const [x, ty, r] of [[4, 10, 1.8], [8, 7, 2.2], [12, 11, 1.7]]) {
      line(g, x, 15, x, ty + 1, L[2]);
      ballc(g, x, ty, r, r, [L[0], L[1], L[2]]);
      px(g, x - 1, ty - 1, '#ffffff'); px(g, x, ty - (r > 2 ? 1 : 0), P.glow);
    }
  } else {
    ballc(g, 5, 14, 4, 2.6, [P.stone[1], P.stone[2], P.stone[3]]);
    ballc(g, 11, 14.5, 4, 2.4, [P.stone[1], P.stone[2], P.stone[3]]);
    for (const [x, y] of [[4, 13], [5, 14], [10, 14], [12, 13]]) px(g, x, y, '#ff9a3a');
    for (const [fx, fy, h] of [[5, 12, 5], [11, 12, 4], [8, 13, 3]]) {
      poly(g, [[fx, fy - h], [fx + 2, fy], [fx - 2, fy]], '#e8581e');
      poly(g, [[fx, fy - h + 2], [fx + 1, fy], [fx - 1, fy]], '#ffd23c');
    }
  }
}
function flower(g, P, th) {
  if (th === 'ice') { // frost flower
    const st = '#9ad0d8';
    line(g, 8, 15, 8, 8, st); line(g, 8, 13, 5, 11, st); line(g, 8, 12, 11, 10, st);
    px(g, 4, 10, '#d6f4ff'); px(g, 12, 9, '#d6f4ff');
    const cx = 8, cy = 6;
    for (const [dx, dy] of [[0, -3], [0, 3], [-3, 0], [3, 0], [-2, -2], [2, -2], [-2, 2], [2, 2]]) { px(g, cx + dx, cy + dy, '#e8fbff'); }
    for (const [dx, dy] of [[0, -2], [0, 2], [-2, 0], [2, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) px(g, cx + dx, cy + dy, '#aee8ff');
    px(g, cx, cy, '#ffffff'); px(g, cx, cy - 1, '#ffffff'); px(g, cx - 1, cy, '#7fd0f0');
  } else if (th === 'forest') {
    const L = P.leaf;
    line(g, 5, 15, 5, 9, L[2]); line(g, 11, 15, 11, 6, L[2]);
    poly(g, [[5, 13], [2, 11], [4, 12.5]], L[1]); poly(g, [[11, 14], [14, 12], [12, 13.5]], L[1]);
    const fl = (cx, cy, c1, c2) => { for (const [dx, dy] of [[0, -2], [0, 2], [-2, 0], [2, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) px(g, cx + dx, cy + dy, c1); px(g, cx, cy, c2); px(g, cx - 1, cy, c1); px(g, cx + 1, cy, c1); px(g, cx, cy - 1, c1); px(g, cx, cy + 1, c1); };
    fl(5, 7, '#ff7ab6', '#ffe45a'); fl(11, 4, '#ffffff', '#ffb02a');
    px(g, 4, 6, '#ffc0dc'); px(g, 10, 3, '#fff0f0');
  } else if (th === 'cave') {
    const L = P.leaf;
    line(g, 8, 15, 8, 5, L[2]); line(g, 8, 5, 11, 4, L[2]);
    line(g, 4, 15, 4, 10, L[2]); line(g, 12, 15, 12, 11, L[2]);
    ballc(g, 11, 6, 2.6, 3, ['#c8fff2', '#5fe8cc', '#25a898']);
    rect(g, 9, 8, 5, 1, '#25a898'); px(g, 10, 5, '#ffffff'); px(g, 11, 9, '#ffffff'); px(g, 12, 10, P.glow);
    ballc(g, 4, 9, 1.8, 2, ['#ffd0ff', '#ff7ae8', '#c63ad0']);
    ballc(g, 12, 10, 1.5, 1.8, ['#c8fff2', '#5fe8cc', '#25a898']);
    px(g, 8, 4, P.glow); px(g, 3, 6, P.glow);
  } else { // ember bloom
    line(g, 8, 15, 8, 8, '#4c403e'); line(g, 8, 13, 5, 11, '#4c403e'); line(g, 8, 12, 11, 10, '#4c403e');
    for (const a of [-1, 0, 1]) poly(g, [[8, 8], [8 + a * 3.2 - 1, 3 - (a === 0 ? 2 : 0)], [8 + a * 2.4 + 1.3, 8]], a === 0 ? '#e8581e' : '#c4402a');
    poly(g, [[8, 8], [7, 3], [9, 3]], '#ff9a3a'); poly(g, [[8, 8], [7.6, 5], [8.6, 5]], '#ffe27a');
    px(g, 5, 11, '#ff9a3a'); px(g, 11, 10, '#ff9a3a'); px(g, 6, 2, '#ffd23c'); px(g, 11, 4, '#ffd23c');
  }
}
function bush(g, P, th) {
  const L = P.leaf;
  const cl = [[5, 11, 5, 4], [11, 11, 5, 4], [8, 8, 5.5, 5]];
  for (const [x, y, rx, ry] of cl) clumpLeaf(g, L, x, y, rx, ry);
  rect(g, 2, 13, 12, 3, L[2]); rect(g, 3, 14, 10, 2, L[3]);
  if (th === 'ice') {
    for (const [x, y, rx, ry] of [[8, 5.2, 4.6, 2.6], [4.2, 9, 3, 1.8], [12, 9, 3, 1.8]]) ballc(g, x, y, rx, ry, [P.cap[0], P.cap[1], P.cap[2]]);
    px(g, 5, 12, '#ffffff'); px(g, 10, 13, '#ffffff'); px(g, 7, 11, '#ff6a6a');
  } else if (th === 'forest') {
    for (const [x, y] of [[5, 9], [10, 8], [8, 12], [12, 11], [4, 13]]) { px(g, x, y, '#ff4a5a'); px(g, x - 1, y - 1, '#ffb0b8'); }
    for (const [x, y] of [[6, 5], [9, 6], [3, 10]]) px(g, x, y, L[0]);
  } else if (th === 'cave') {
    for (const [x, y] of [[5, 9], [9, 6], [11, 11], [4, 12], [8, 11]]) { px(g, x, y, P.glow); px(g, x, y + 1, '#25a898'); }
    px(g, 7, 4, P.glow);
  } else {
    line(g, 3, 14, 6, 6, '#2c2427'); line(g, 8, 14, 8, 3, '#2c2427'); line(g, 13, 14, 11, 5, '#2c2427'); line(g, 6, 9, 3, 6, '#2c2427'); line(g, 10, 8, 13, 5, '#2c2427');
    for (const [x, y] of [[6, 6], [8, 3], [11, 5], [3, 6], [13, 5], [7, 11], [11, 12]]) px(g, x, y, '#ff7a2a');
    px(g, 8, 4, '#ffd23c');
  }
}
function trunk(g, P, th) {
  const W = P.wood;
  const cols = th === 'cave' ? ['#b99ac8', '#8a68a8', '#5f4580', '#392a56'] : th === 'volcano' ? ['#6a5a56', '#4a3e3e', '#33292c', '#1a1518'] : W;
  const L = 4, R = 11;
  for (let y = 0; y < 16; y++) {
    px(g, L, y, cols[3]); px(g, R, y, cols[3]);
    for (let x = L + 1; x < R; x++) {
      let c = cols[1];
      if (x === L + 1) c = cols[0]; else if (x >= R - 2) c = cols[2];
      const n = hash(x, y, 14);
      if (x > L + 1 && x < R - 2 && n > 0.85) c = cols[2];
      if (x === 7 && (y % 6) < 3 && n > 0.2) c = cols[2];
      px(g, x, y, c);
    }
  }
  // knot
  px(g, 8, 6, cols[3]); px(g, 9, 6, cols[3]); px(g, 8, 7, cols[2]); px(g, 9, 5, cols[0]);
  if (th === 'cave') { for (const [x, y] of [[6, 2], [6, 3], [9, 10], [9, 11], [7, 13]]) px(g, x, y, '#7ff7e6'); }
  if (th === 'volcano') { for (const [x, y] of [[6, 3], [6, 4], [9, 11], [7, 14], [9, 9]]) px(g, x, y, '#ff7a2a'); }
  if (th === 'ice') { for (const [x, y] of [[5, 1], [5, 2], [6, 2], [5, 9], [5, 10]]) px(g, x, y, '#ffffff'); px(g, 10, 13, '#dcebfa'); px(g, 10, 12, '#ffffff'); }
  if (th === 'forest') { px(g, 5, 4, '#68c852'); px(g, 6, 4, '#44a043'); px(g, 5, 5, '#68c852'); px(g, 10, 12, '#44a043'); px(g, 9, 12, '#68c852'); }
}
function canopy(g, P, th) {
  const L = P.leaf;
  rect(g, 0, 0, 16, 16, L[2]);
  if (th === 'ice') {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const z = y + Math.abs((x & 7) - 3.5);
      const k = Math.floor(z) & 7;
      let c = k === 0 ? '#ffffff' : k === 1 ? '#d4ecf6' : k === 2 ? L[0] : k < 5 ? L[1] : k < 7 ? L[2] : L[3];
      if (k === 0 && hash(x, y, 4) > 0.7) c = '#d4ecf6';
      px(g, x, y, c);
    }
  } else {
    const spots = [[3, 3, 4.2], [11, 2, 4], [8, 9, 4.6], [2, 12, 4], [14, 13, 4], [13, 7, 3]];
    for (const [x, y, r] of spots) clumpLeaf(g, L, x, y, r, r * 0.9);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const n = hash(x, y, 33);
      if (th === 'cave' && n > 0.965) px(g, x, y, P.glow);
      else if (th === 'volcano' && n > 0.96) px(g, x, y, '#ff7a2a');
      else if (th === 'forest' && n > 0.97) px(g, x, y, '#c8ff90');
    }
    if (th === 'cave') for (const [x, y] of [[4, 5], [10, 12], [13, 4]]) { px(g, x, y, '#ffffff'); px(g, x, y + 1, '#35b09a'); }
  }
  // ragged edge: clear a few edge pixels
  for (let i = 0; i < 16; i++) {
    for (const [x, y, s] of [[i, 0, 1], [i, 15, 2], [0, i, 3], [15, i, 4]]) if (hash(x, y, 60 + s) > 0.82) g.clearRect(x, y, 1, 1);
  }
}
function crystalTile(g, P, th, frame) {
  const C = P.crys;
  const pulse = [0, 0.18, 0.32, 0.18][frame & 3];
  const cc = C.map((c) => lt(c, pulse));
  const one = (cx, baseY, w, h, tilt) => {
    const tip = [cx + tilt, baseY - h];
    const sh = baseY - h * 0.72;
    const pts = [tip, [cx + w / 2, sh], [cx + w / 2, baseY], [cx - w / 2, baseY], [cx - w / 2, sh]];
    poly(g, pts, cc[1]);
    poly(g, [tip, [cx - w / 2, sh], [cx - w / 2, baseY], [cx + tilt * 0.5, baseY]], cc[0]);
    poly(g, [tip, [cx + w / 2, sh], [cx + w / 2, baseY], [cx + tilt * 0.5 + 1, baseY]], cc[2]);
    line(g, tip[0], tip[1] + 1, cx + tilt * 0.4, baseY - 1, cc[3] === cc[2] ? cc[1] : mix(cc[1], cc[3], 0.2));
  };
  one(3.5, 16, 3, 7, -2); one(12.5, 16, 3, 9, 2); one(8, 16, 5, 15, 0); one(6, 16, 3, 6, -1);
  const sp = [[8, 2], [12, 6], [5, 8], [10, 12]][frame & 3];
  px(g, sp[0], sp[1], '#ffffff'); px(g, sp[0] - 1, sp[1], cc[0]); px(g, sp[0] + 1, sp[1], cc[0]); px(g, sp[0], sp[1] - 1, cc[0]); px(g, sp[0], sp[1] + 1, cc[0]);
}
function icicle(g, P, th) {
  if (th === 'ice') {
    const I = P.ice;
    rect(g, 0, 0, 16, 2, '#ffffff'); rect(g, 0, 2, 16, 1, I[0]);
    for (const [cx, h] of [[2, 8], [6, 12], [10, 6], [13, 10]]) {
      for (let y = 2; y <= h; y++) {
        const hw = Math.max(0.5, 2 - y * 0.2 * (h > 9 ? 0.7 : 1) * 0.95);
        for (let x = cx - 2; x <= cx + 2; x++) { const dx = x + 0.5 - cx; if (Math.abs(dx) <= hw) px(g, x, y, dx < -hw + 0.8 ? I[0] : dx > hw - 0.8 ? I[2] : I[1]); }
      }
    }
    px(g, 6, 5, '#ffffff'); px(g, 6, 7, '#ffffff');
  } else if (th === 'forest') {
    const L = P.leaf;
    rect(g, 0, 0, 16, 2, L[2]); for (let x = 0; x < 16; x++) if (x % 3) px(g, x, 2, L[1]);
    for (const [x, h] of [[2, 9], [6, 13], [10, 7], [13, 11]]) {
      for (let y = 2; y < h; y++) px(g, x + (y % 6 < 3 ? 0 : 1), y, y % 4 < 2 ? L[1] : L[2]);
      px(g, x + 1, 5, L[0]); px(g, x - 1, 8, L[0]); px(g, x + 1, h - 3, L[0]);
      px(g, x, h, L[0]); px(g, x + (h % 6 < 3 ? 0 : 1), h - 1, L[1]);
    }
    px(g, 6, 11, '#ffe58a');
  } else if (th === 'cave') {
    const S = P.earth;
    rect(g, 0, 0, 16, 2, S[2]); rect(g, 0, 2, 16, 1, S[1]);
    for (const [cx, h] of [[3, 7], [8, 13], [13, 9]]) {
      for (let y = 2; y <= h; y++) {
        const hw = Math.max(0.5, 2.6 - (y - 2) * 0.25);
        for (let x = cx - 3; x <= cx + 3; x++) { const dx = x + 0.5 - cx; if (Math.abs(dx) <= hw) px(g, x, y, dx < -hw + 1 ? S[0] : dx > hw - 1 ? S[2] : S[1]); }
      }
      px(g, cx, h + 1, '#7ff7e6'); px(g, cx, h + 3, '#bffaf0');
    }
  } else {
    const S = P.stone;
    rect(g, 0, 0, 16, 2, S[2]); rect(g, 0, 2, 16, 1, S[1]);
    for (const [cx, h] of [[3, 8], [8, 12], [13, 7]]) {
      for (let y = 2; y <= h; y++) {
        const hw = Math.max(0.5, 2.6 - (y - 2) * 0.25);
        for (let x = cx - 3; x <= cx + 3; x++) { const dx = x + 0.5 - cx; if (Math.abs(dx) <= hw) px(g, x, y, dx < -hw + 1 ? S[0] : dx > hw - 1 ? S[2] : S[1]); }
      }
      px(g, cx, h, '#ff9a3a'); px(g, cx, h - 1, '#e8581e'); px(g, cx, h + 1, '#ffd23c');
    }
  }
}
function pillarTile(g, P, th, mask) {
  const up = mask & 1, dn = mask & 4;
  const Q = th === 'ice' ? P.ice : th === 'volcano' ? ['#6a5a66', '#4a3c4c', '#32283a', '#1a1420'] : th === 'cave' ? P.crys.map((c, i) => mix(c, P.stone[i], 0.4)) : P.stone;
  for (let y = 0; y < 16; y++) {
    px(g, 4, y, Q[3]); px(g, 11, y, Q[3]);
    for (let x = 5; x < 11; x++) px(g, x, y, x === 5 ? Q[0] : x === 6 ? lt(Q[1], 0.1) : x < 9 ? Q[1] : Q[2]);
    px(g, 8, y, Q[2]);
    if (hash(7, y, 4) > 0.9) px(g, 7, y, Q[2]);
  }
  if (th === 'volcano') for (const y of [3, 9, 13]) { px(g, 7, y, '#ff7a2a'); px(g, 7, y + 1, '#e8581e'); }
  if (th === 'forest') for (const [x, y] of [[5, 5], [6, 5], [5, 6], [9, 10], [10, 10], [10, 11]]) px(g, x, y, '#5fc252');
  const slab = (y0, y1, isTop) => {
    rect(g, 2, y0, 12, y1 - y0 + 1, Q[1]);
    rect(g, 2, y0, 12, 1, isTop ? Q[3] : Q[0]); rect(g, 2, y1, 12, 1, isTop ? Q[0] : Q[3]);
    rect(g, 2, y0, 1, y1 - y0 + 1, Q[3]); rect(g, 13, y0, 1, y1 - y0 + 1, Q[3]);
    rect(g, 3, isTop ? y0 + 1 : y1 - 1, 10, 1, isTop ? Q[0] : Q[2]);
    rect(g, 10, y0 + 1, 3, y1 - y0 - 1, Q[2]);
    rect(g, 3, isTop ? y1 - 1 : y0 + 1, 7, 1, isTop ? Q[2] : Q[0]);
  };
  if (!up) { slab(0, 3, true); rect(g, 4, 3, 8, 1, Q[3]); }
  if (!dn) { slab(12, 15, false); rect(g, 4, 12, 8, 1, Q[3]); }
}
function chainTile(g, P, th, mask) {
  const up = mask & 1, dn = mask & 4;
  const M = th === 'ice' ? ['#e8f6ff', '#a8c4dc', '#6c88a8', '#34486a'] : th === 'forest' ? ['#d8c090', '#a8885a', '#7a5e3a', '#46321e'] : th === 'cave' ? P.metal : ['#8a8490', '#5a5462', '#3e3a46', '#1e1a24'];
  const y0 = up ? 0 : 4;
  for (let y = y0; y < 16; y++) {
    const p = (y - y0) & 7;
    if (p === 0 || p === 3) { px(g, 7, y, M[0]); px(g, 8, y, M[1]); }
    if (p === 1 || p === 2) { px(g, 6, y, M[0]); px(g, 9, y, M[2]); }
    if (p === 4 || p === 5 || p === 6 || p === 7) { if (p === 4 || p === 7) { px(g, 7, y, M[1]); px(g, 8, y, M[2]); } else { px(g, 7, y, M[0]); px(g, 8, y, M[1]); } }
    if (p === 1 || p === 2) { px(g, 5, y, M[3]); px(g, 10, y, M[3]); }
    if (p === 0 || p === 3) { px(g, 6, y, M[3]); px(g, 9, y, M[3]); }
  }
  if (!up) {
    rect(g, 4, 0, 8, 3, M[1]); rect(g, 4, 0, 8, 1, M[0]); rect(g, 4, 2, 8, 1, M[3]); rect(g, 4, 0, 1, 3, M[3]); rect(g, 11, 0, 1, 3, M[3]);
    px(g, 5, 1, M[3]); px(g, 10, 1, M[3]); rect(g, 6, 3, 4, 1, M[3]);
    px(g, 7, 3, M[2]); px(g, 8, 3, M[2]);
  }
  if (!dn) { /* tail: leave as is */ }
}
function torchTile(g, P, th, frame) {
  const F = P.flame;
  const M = th === 'ice' ? P.metal : th === 'forest' ? P.wood : th === 'cave' ? P.stone : P.metal;
  rect(g, 7, 9, 2, 7, M[1]); rect(g, 7, 9, 1, 7, M[0]); rect(g, 8, 9, 1, 7, M[2]);
  rect(g, 5, 8, 6, 2, M[2]); rect(g, 5, 8, 6, 1, M[0]); rect(g, 6, 10, 4, 1, M[3]);
  px(g, 5, 9, M[3]); px(g, 10, 9, M[3]);
  rect(g, 6, 11, 1, 1, M[3]);
  const sw = [0, 1, 0, -1][frame & 3], hgt = [5, 6, 5, 6][frame & 3];
  ballc(g, 8, 6, 3.2, 3.2, [F[2], F[2], F[3]]);
  poly(g, [[8 + sw, 8 - hgt - 1], [11, 6.5], [5, 6.5]], F[2]);
  poly(g, [[8 + sw * 0.6, 8 - hgt + 1], [10, 7], [6, 7]], F[1]);
  ballc(g, 8, 6.4, 1.8, 2.4, [F[0], F[0], F[1]]);
  const sp = [[10, 2], [6, 1], [9, 0], [5, 2]][frame & 3];
  px(g, sp[0], sp[1], F[0]);
}
function fenceTile(g, P, th) {
  const M = th === 'ice' || th === 'forest' ? P.wood : th === 'cave' ? ['#efe6d6', '#cfc4b0', '#9c9080', '#5c5240'] : P.metal;
  for (const py of [6, 11]) { rect(g, 0, py, 16, 2, M[1]); rect(g, 0, py, 16, 1, M[0]); rect(g, 0, py + 2, 16, 1, M[3]); }
  for (const x0 of [2, 10]) {
    rect(g, x0, 4, 4, 12, M[1]); rect(g, x0, 4, 1, 12, M[0]); rect(g, x0 + 3, 4, 1, 12, M[2]);
    rect(g, x0 - 1 + 1, 3, 2, 1, M[1]); px(g, x0 + 1, 2, M[0]); px(g, x0 + 2, 3, M[2]);
    rect(g, x0 - 1, 3, 1, 1, M[3]);
    px(g, x0 + 1, 8, M[3]); px(g, x0 + 2, 13, M[3]);
    rect(g, x0 + 3, 4, 1, 12, M[3]); rect(g, x0, 4, 1, 12, M[3]);
    rect(g, x0 + 1, 4, 1, 12, M[0]);
    px(g, x0 + 1, 3, M[0]); px(g, x0 + 2, 3, M[1]);
    px(g, x0 + 1, 2, M[1]); px(g, x0 + 1, 3, M[0]);
    if (th === 'ice') { rect(g, x0, 2, 4, 1, '#ffffff'); rect(g, x0 + 1, 1, 2, 1, '#ffffff'); }
    if (th === 'volcano') { px(g, x0 + 1, 2, '#ff7a2a'); px(g, x0 + 2, 3, '#ff7a2a'); }
  }
  if (th === 'forest') for (const [x, y] of [[0, 5], [6, 5], [13, 10]]) px(g, x, y, '#68c852');
  for (const [x, y] of [[0, 6], [0, 11]]) px(g, x, y, M[0]);
}
function cloudTile(g, P, th) {
  const C = th === 'ice' ? ['#ffffff', '#eaf6ff', '#bcd8f0'] : th === 'forest' ? ['#ffffff', '#f2f8ff', '#cfe0f0'] : th === 'cave' ? ['#bcc2f0', '#9aa0d8', '#7478b8'] : ['#9a8a8c', '#7c6e72', '#5c5058'];
  const b = (cx, cy, rx, ry) => ballc(g, cx, cy, rx, ry, C, { maxY: 14, lx: -0.3, ly: -0.8 });
  b(3.8, 11, 3.6, 3.2); b(8, 8, 4.6, 4.8); b(12.4, 11, 3.8, 3.2); b(8, 12, 7.5, 2.6);
  rect(g, 0, 13, 16, 0, C[2]);
  for (let x = 2; x < 15; x++) { const id = g.getImageData(x, 13, 1, 1).data; if (id[3]) px(g, x, 13, C[2]); }
  if (th === 'volcano') { px(g, 6, 11, '#ff7a2a'); px(g, 12, 9, '#ff9a3a'); }
}
function wallTile(g, P, th, mask) {
  const W = P.wall;
  const up = mask & 1, rt = mask & 2, dn = mask & 4, lf = mask & 8;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const n = hash(x, y, 71);
    let c = W[1];
    if (th === 'forest') { // vertical planks
      const bx = x & 3;
      c = bx === 0 ? W[2] : bx === 3 ? W[0] : W[1];
      if (n > 0.93) c = W[2]; if (bx === 1 && ((y + (x >> 2) * 5) % 9 === 0)) c = W[3];
    } else if (th === 'cave') {
      c = n < 0.18 ? W[2] : n > 0.9 ? W[0] : W[1];
      if ((x + y * 2) % 11 === 0 && n > 0.2) c = W[3];
    } else { // blocks / bricks
      const row = th === 'volcano' ? y >> 2 : y >> 3, h = th === 'volcano' ? 3 : 7;
      const off = th === 'volcano' ? (row & 1) * 4 : 0;
      const lx = (x + off) & 7, ly = y & h;
      c = n < 0.12 ? W[2] : n > 0.92 ? W[0] : W[1];
      if (ly === h) c = W[3]; else if (lx === 7) c = W[2]; else if (ly === 0 || lx === 0) c = W[0];
    }
    px(g, x, y, c);
  }
  if (!up) { rect(g, 0, 0, 16, 1, W[3]); rect(g, 0, 1, 16, 1, W[0]); }
  if (!dn) rect(g, 0, 15, 16, 1, W[3]);
  if (!lf) rect(g, 0, 0, 1, 16, W[3]);
  if (!rt) rect(g, 15, 0, 1, 16, W[3]);
}
function mushroomTile(g, P, th) {
  const set = {
    ice: [['#c8e8ff', '#7fb8f0', '#4a80d0'], '#ffffff', ['#f4faff', '#d4e4f4', '#a8bcd4']],
    forest: [['#ffb070', '#ee7a3a', '#b84a22'], '#fff4d0', ['#fff4e0', '#e8d4b4', '#b89c7c']],
    cave: [['#c8fff4', '#4fe0d0', '#2a90a8'], '#ff8ae0', ['#e0fff8', '#a8e0d8', '#6ca8b0']],
    volcano: [['#ffb040', '#ee5a22', '#a82a1a'], '#ffe27a', ['#ffe0b0', '#d8a878', '#986c48']],
  }[th];
  const [capc, spot, stem] = set;
  const mush = (cx, cy, rx, ry, sx0, sw, sy0) => {
    rect(g, sx0, sy0, sw, 16 - sy0, stem[1]); rect(g, sx0, sy0, 1, 16 - sy0, stem[0]); rect(g, sx0 + sw - 1, sy0, 1, 16 - sy0, stem[2]);
    rect(g, sx0, sy0, sw, 1, stem[2]);
    ballc(g, cx, cy, rx, ry, capc, { maxY: cy + 0.8 });
    rect(g, cx - rx + 1, cy, rx * 2 - 1, 1, capc[2]);
    return [cx, cy, rx, ry];
  };
  mush(6, 8, 5.4, 4.4, 5, 3, 8);
  px(g, 4, 5, spot); px(g, 5, 5, spot); px(g, 8, 4, spot); px(g, 8, 6, spot); px(g, 7, 7, spot); px(g, 3, 7, spot);
  mush(12, 12, 3.2, 2.6, 11, 2, 12);
  px(g, 11, 10, spot); px(g, 13, 11, spot);
  if (th === 'cave' || th === 'volcano') px(g, 2, 3, th === 'cave' ? '#7ff7e6' : '#ffd23c');
}
function rockTile(g, P, th) {
  const S = P.stone;
  const cols = [S[0], S[1], S[2]];
  ballc(g, 8, 11, 7, 5.2, cols, { maxY: 16 });
  ballc(g, 12, 13, 4, 3, cols, { maxY: 16 }); ballc(g, 4, 13.5, 3.4, 2.6, cols, { maxY: 16 });
  rect(g, 1, 15, 14, 1, S[2]);
  line(g, 6, 8, 8, 11, S[3]); line(g, 8, 11, 7, 14, S[3]);
  px(g, 5, 9, S[0]); px(g, 11, 12, S[0]);
  if (th === 'ice') { ballc(g, 8, 7, 5, 2.4, [P.cap[0], P.cap[1], P.cap[2]], { maxY: 9 }); px(g, 4, 9, P.cap[1]); px(g, 12, 10, P.cap[1]); }
  else if (th === 'forest') { for (const [x, y] of [[4, 9], [5, 8], [6, 7], [7, 7], [8, 7], [9, 7], [10, 8], [5, 9], [6, 8], [11, 9], [12, 11]]) px(g, x, y, y % 2 ? P.cap[1] : P.cap[2]); px(g, 7, 7, P.cap[0]); px(g, 8, 7, P.cap[0]); }
  else if (th === 'cave') { poly(g, [[9, 3], [11, 8], [7, 8]], '#cf92ff'); poly(g, [[9, 3], [9, 8], [7, 8]], '#f6e6ff'); poly(g, [[4, 6], [5.5, 9], [2.5, 9]], '#8f52e8'); px(g, 9, 4, '#ffffff'); }
  else { line(g, 4, 11, 7, 13, '#ff7a2a'); line(g, 7, 13, 10, 12, '#ff9a3a'); line(g, 10, 12, 12, 14, '#e8581e'); px(g, 8, 8, '#ff7a2a'); px(g, 9, 9, '#e8581e'); }
}
function lampTile(g, P, th) {
  const M = th === 'volcano' ? P.metal : th === 'forest' ? P.wood : th === 'cave' ? P.stone : P.metal;
  const glow = th === 'ice' ? '#ffe9a0' : th === 'forest' ? '#e8ff8a' : th === 'cave' ? '#7ff7e6' : '#ff9a3a';
  const glow2 = th === 'ice' ? '#ffc84a' : th === 'forest' ? '#9ae04a' : th === 'cave' ? '#25b8a8' : '#e0501e';
  rect(g, 7, 6, 2, 10, M[1]); rect(g, 7, 6, 1, 10, M[0]); rect(g, 8, 6, 1, 10, M[2]);
  rect(g, 5, 15, 6, 1, M[2]); rect(g, 6, 14, 4, 1, M[1]); rect(g, 6, 13, 1, 1, M[0]);
  rect(g, 4, 5, 8, 1, M[3]); rect(g, 4, 6, 8, 1, M[2]);
  rect(g, 5, 1, 6, 5, glow); rect(g, 6, 2, 3, 3, '#fffbe8'); rect(g, 9, 2, 2, 4, glow2); rect(g, 5, 5, 6, 1, glow2);
  rect(g, 5, 1, 1, 5, M[3]); rect(g, 10, 1, 1, 5, M[3]);
  rect(g, 4, 0, 8, 1, M[2]); rect(g, 5, 0, 6, 1, M[0]); px(g, 4, 1, M[3]); px(g, 11, 1, M[3]);
  px(g, 7, 6, M[3]);
  if (th === 'ice') { rect(g, 4, 0, 8, 1, '#ffffff'); px(g, 5, 1, '#ffffff'); px(g, 10, 1, '#ffffff'); }
}

// ---------------------------------------------------------------- tile dispatch
const SOLID_KIND = { [T.GROUND]: 'ground', [T.STONE]: 'stone', [T.ICE]: 'ice' };
const OUTLINED = new Set([T.TUFT, T.FLOWER, T.BUSH, T.CRYSTAL, T.MUSHROOM, T.ROCK, T.LAMP, T.TORCH, T.CLOUD, T.SPIKE_U, T.SPIKE_D, T.SPIKE_L, T.SPIKE_R]);
const _tiles = new Map();
const _spikeCache = {};

function paintTile(th, id, mask, frame) {
  const [c, g] = newCanvas(TS, TS);
  const P = pal(th);
  if (SOLID_KIND[id]) solidTile(g, P, th, SOLID_KIND[id], mask);
  else switch (id) {
    case T.EMPTY: break;
    case T.BRICK: brickTile(g, P); break;
    case T.BONUS: bonusTile(g, P, th, frame); break;
    case T.POWER: powerTile(g, P, th, frame); break;
    case T.USED: usedTile(g, P); break;
    case T.ONEWAY: onewayTile(g, P, th); break;
    case T.CRUMBLE: crumbleTile(g, P, th); break;
    case T.CONV_R: convTile(g, P, th, 1, frame); break;
    case T.CONV_L: convTile(g, P, th, -1, frame); break;
    case T.SPIKE_U: case T.SPIKE_D: case T.SPIKE_L: case T.SPIKE_R: {
      const k = th;
      const up = _spikeCache[k] || (_spikeCache[k] = spikeUpCanvas(P, th));
      const mode = { [T.SPIKE_U]: null, [T.SPIKE_D]: 'flipv', [T.SPIKE_L]: 'ccw', [T.SPIKE_R]: 'cw' }[id];
      g.drawImage(mode ? xform(up, mode) : up, 0, 0);
      return c;
    }
    case T.LAVA: lavaTile(g, P, th, mask, frame); break;
    case T.LADDER: ladderTile(g, P, th, mask); break;
    case T.TUFT: tuft(g, P, th); break;
    case T.FLOWER: flower(g, P, th); break;
    case T.BUSH: bush(g, P, th); break;
    case T.TRUNK: trunk(g, P, th); break;
    case T.CANOPY: canopy(g, P, th); break;
    case T.CRYSTAL: crystalTile(g, P, th, frame); break;
    case T.ICICLE: icicle(g, P, th); break;
    case T.PILLAR: pillarTile(g, P, th, mask); break;
    case T.CHAIN: chainTile(g, P, th, mask); break;
    case T.TORCH: torchTile(g, P, th, frame); break;
    case T.FENCE: fenceTile(g, P, th); break;
    case T.CLOUD: cloudTile(g, P, th); break;
    case T.WALL: wallTile(g, P, th, mask); break;
    case T.MUSHROOM: mushroomTile(g, P, th); break;
    case T.ROCK: rockTile(g, P, th); break;
    case T.LAMP: lampTile(g, P, th); break;
    default: { // unknown tile: magenta checker
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(g, x, y, ((x >> 2) + (y >> 2)) & 1 ? '#ff00ff' : '#400040');
    }
  }
  if (OUTLINED.has(id)) outline(c, 0.7);
  return c;
}

export function getTile(themeId, tileId, mask = 15, frame = 0) {
  const th = PAL[themeId] ? themeId : 'ice';
  const def = TILE_DEFS[tileId];
  const m = def && def.auto ? (mask | 0) & 15 : 0;
  const f = def && def.anim ? ((frame | 0) % 4 + 4) % 4 : 0;
  const key = th + '|' + tileId + '|' + m + '|' + f;
  let c = _tiles.get(key);
  if (!c) { c = paintTile(th, tileId, m, f); _tiles.set(key, c); }
  return c;
}

//@@NEXT
