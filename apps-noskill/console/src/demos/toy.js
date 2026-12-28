import { CartBuilder } from '../lib/builder.js';

export function buildToy() {
  const b = new CartBuilder({ title: 'Aurora Synth', author: 'Penguin Suite', description: 'A generative aurora light show you can play along with.' });

  // ================= music: Am - F - C - G chiptune in 5 patterns =================
  const NN = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
  const nn = (p) => NN[((p % 12) + 12) % 12] + (Math.floor(p / 12) + 2); // C-2 = pitch 0
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const Am = { r: 9, t: [0, 3, 7] }, F = { r: 5, t: [0, 4, 7] }, C = { r: 0, t: [0, 4, 7] }, G = { r: 7, t: [0, 4, 7] };
  const noteP = (name) => { const m = /^([A-G])(#?)(\d)$/.exec(name); return PC[m[1]] + (m[2] ? 1 : 0) + (+m[3] - 2) * 12; };
  const SPEED = 15; // 8 rows per second -> 120 bpm
  const DRUM = { K: 'C-2 4 F', S: 'C-4 5 D', H: 'C-6 6 7', h: 'C-6 6 4', O: 'C-5 7 6' };
  // drum bars (16 rows) as strings of K S H h O .
  const BARS = {
    none: '................',
    soft: 'h...h...h...h...',
    groove: 'K.H.S.H.K.K.S.HH',
    groove2: 'K.H.S.HhK.K.S.HO',
    build1: 'K.h.S.h.K.h.S.S.',
    roll: 'SsSsSSSSSSSSSSSS',
  };
  // each pattern: chords (4 x 8 rows), flags for each part, drum bars [bar0, bar1]
  const mkPattern = (o) => {
    const bass = Array(32).fill('...'), pad = Array(32).fill('...'), top = Array(32).fill('...'), dr = Array(32).fill('...');
    const data = { d: '', b: Array(32).fill(0), l: Array(32).fill(0), a: Array(32).fill(0) };
    o.chords.forEach((c, ci) => {
      const o8 = ci * 8;
      // arp bass (octave 3)
      const rp = c.r + 12;
      const seq = [0, 12, 7, 12, 0, 12, 7, 12];
      for (let i = 0; i < 8; i++) {
        if (o.bass === 'arp') { const p = rp + seq[i]; bass[o8 + i] = nn(p) + ' 0 ' + (i === 0 ? 'F' : 'C'); data.b[o8 + i] = p + 1; }
        else if (o.bass === 'long' && i === 0) { const p = rp - (rp > 14 ? 12 : 0); bass[o8] = nn(p) + ' 8 C'; data.b[o8] = p + 1; }
      }
      // pad: third and fifth in octave 4 (ch1)
      if (o.pad) {
        const p1 = c.r + 36 + c.t[1] - 12, p2 = c.r + 36 + c.t[2] - 12;
        pad[o8] = nn(p1) + ' 1 A'; pad[o8 + 4] = nn(p2) + ' 1 8';
      }
      // sparkle bells (ch2)
      if (o.bells) {
        const idx = [[2, 0], [5, 1], [7, 2]];
        idx.forEach(([r, k]) => { const p = c.r + 36 + c.t[k]; top[o8 + r] = nn(p) + ' 2 9'; data.a[o8 + r] = p + 1; });
      }
      if (o.arpbells) {
        for (let i = 0; i < 8; i += 2) { const p = c.r + 36 + c.t[[0, 1, 2, 1][i / 2]]; top[o8 + i] = nn(p) + ' 2 9'; data.a[o8 + i] = p + 1; }
      }
    });
    if (o.lead) {
      o.lead.forEach(([row, name, len]) => {
        const p = noteP(name);
        top[row] = nn(p) + ' 3 C'; data.l[row] = p + 1;
        if (row + len < 32 && top[row + len] === '...') top[row + len] = 'OFF';
      });
    }
    // drums
    const bars = o.drums;
    let d = '';
    for (let bar = 0; bar < 2; bar++) {
      const s = BARS[bars[bar]];
      for (let i = 0; i < 16; i++) {
        const ch = s[i]; d += ch === '.' ? '.' : ch.toLowerCase() === 's' && bars[bar] === 'roll' ? 's' : ch;
        const r = bar * 16 + i;
        if (ch === 'K') dr[r] = DRUM.K; else if (ch === 'S' || ch === 's') dr[r] = bars[bar] === 'roll' ? 'C-4 5 ' + (4 + Math.floor(r / 3)).toString(16).toUpperCase() : DRUM.S;
        else if (ch === 'H') dr[r] = DRUM.H; else if (ch === 'h') dr[r] = DRUM.h; else if (ch === 'O') dr[r] = DRUM.O;
      }
    }
    data.d = d;
    return { pat: { speed: SPEED, len: 32, ch: [bass, pad, top, dr] }, data };
  };
  const L2 = [[0, 'E5', 3], [3, 'D5', 1], [4, 'C5', 2], [6, 'A4', 2], [8, 'C5', 3], [11, 'A4', 1], [12, 'C5', 2], [14, 'D5', 2], [16, 'E5', 2], [18, 'G5', 2], [20, 'E5', 2], [22, 'D5', 2], [24, 'D5', 3], [27, 'E5', 1], [28, 'G5', 3], [31, 'A5', 1]];
  const P0 = mkPattern({ chords: [Am, F, C, G], bass: 'long', pad: true, bells: false, arpbells: true, drums: ['soft', 'soft'] });
  const P1 = mkPattern({ chords: [Am, F, C, G], bass: 'arp', pad: true, bells: true, drums: ['groove', 'groove2'] });
  const P2 = mkPattern({ chords: [Am, F, C, G], bass: 'arp', pad: true, lead: L2, drums: ['groove', 'groove2'] });
  const P3 = mkPattern({ chords: [F, G, Am, Am], bass: 'long', pad: true, arpbells: true, drums: ['none', 'soft'] });
  const P4 = mkPattern({ chords: [Am, F, C, G], bass: 'arp', pad: true, bells: true, drums: ['build1', 'roll'] });
  const pats = [P0, P1, P2, P3, P4];
  pats.forEach((p, i) => b.pattern(i, p.pat));
  const ORDER = [0, 1, 2, 1, 3, 4, 2, 1];
  b.order(ORDER, 1);

  b.instrument(0, { name: 'arpbass', wave: 2, vol: 12, a: 0, d: 4, s: 5, r: 2 });
  b.instrument(1, { name: 'pad', wave: 1, vol: 12, a: 8, d: 8, s: 11, r: 9 });
  b.instrument(2, { name: 'bell', wave: 0, vol: 12, a: 0, d: 8, s: 0, r: 6 });
  b.instrument(3, { name: 'lead', wave: 4, vol: 10, a: 0, d: 6, s: 7, r: 5, vib: 4 });
  b.instrument(4, { name: 'kick', wave: 6, vol: 15, a: 0, d: 6, s: 0, r: 2 });
  b.instrument(5, { name: 'snare', wave: 6, vol: 12, a: 0, d: 7, s: 0, r: 3 });
  b.instrument(6, { name: 'hat', wave: 6, vol: 8, a: 0, d: 3, s: 0, r: 1 });
  b.instrument(7, { name: 'ohat', wave: 6, vol: 7, a: 0, d: 6, s: 0, r: 4 });
  b.instrument(8, { name: 'subpad', wave: 0, vol: 14, a: 6, d: 8, s: 12, r: 8 });

  // lua data tables describing the song, so visuals can follow the music row by row
  const arr = (a) => '{' + a.join(',') + '}';
  const songLua = 'SONG = { order = ' + arr(ORDER.map((x) => x)) + ', pats = {\n' + pats.map((p, i) => `  [${i}] = { d = "${p.data.d}", b = ${arr(p.data.b)}, l = ${arr(p.data.l)}, a = ${arr(p.data.a)} },`).join('\n') + '\n} }\n';

  // ================= instrument sfx: 4 voices x 6 notes =================
  const VOICES = [
    // key: C major pentatonic, bell
    { notes: [24, 26, 28, 31, 33, 36], wave: 0, speed: 7, vols: [7, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1], ping: true },
    // A minor pentatonic, pulse pluck
    { notes: [33, 36, 38, 40, 43, 45], wave: 4, speed: 4, vols: [7, 5, 4, 3, 3, 2, 2, 1, 1] },
    // F major pentatonic, glass (triangle with vibrato tail)
    { notes: [29, 31, 33, 36, 38, 41], wave: 1, speed: 6, vols: [5, 7, 7, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1], vib: 5 },
    // G major pentatonic, organ
    { notes: [19, 21, 23, 26, 28, 31], wave: 7, speed: 5, vols: [6, 7, 7, 7, 6, 6, 5, 5, 4, 3, 2, 1], vib: 3 },
  ];
  VOICES.forEach((v, vi) => v.notes.forEach((p, ni) => {
    const steps = [];
    if (v.ping) steps.push([p + 12, 0, 4, 0]);
    v.vols.forEach((vol, i) => steps.push([p, v.wave, vol, v.vib && i >= v.vib ? 2 : 0]));
    b.sfx(8 + vi * 6 + ni, { speed: v.speed, notes: steps });
  }));
  // scene-change whoosh and a little riser
  b.sfx(40, { speed: 2, notes: ['C-4,6,2', 'E-4,6,3', 'G-4,6,4', 'C-5,6,5', 'E-5,6,5', 'G-5,6,4', 'C-6,6,3', 'E-6,6,2', 'G-6,6,1'] });
  b.sfx(41, { speed: 3, wave: 0, vol: 4, notes: ['C-5', 'G-5,0,4,1', 'C-6,0,3,5'] });

  // ================= art: one little penguin watching the sky (back view, 8x8) =================
  b.sprite(0, ['..1111..', '.111111.', '11111111', '12111121', '11111111', '.111111.', '..1111..', '..b..b..']);
  b.sprite(1, ['...aa...', '..a99a..', '.aa99aa.', 'aaaaaaaa', '.aa99aa.', '..a99a..', '...aa...', '........']); // sparkle star

  b.code(String.raw`
-- AURORA SYNTH : a generative light show that follows the built-in song.
-- Arrows + A/B play notes (each scene has its own key and voice). START changes scene.
--SONGDATA--

T = 0
scene = 0
NS = 4
SCENES = { "AURORA", "WARP", "RIPPLES", "PRISM" }
KEYSN = { "C MAJOR  BELL", "A MINOR  PLUCK", "F MAJOR  GLASS", "G MAJOR  ORGAN" }
KEYS = { LEFT, DOWN, UP, RIGHT, BTN_A, BTN_B }
KC = { 5, 8, 13, 10, 7, 12 }
KN = { "\132", "\131", "\130", "\133", "A", "B" }
nv = { 0, 0, 0, 0, 0, 0 }
pulses = {}
ps = {}
chfree = { 0, 0 }
kickv, snarev, hatv, bassv, leadv, arpv, beatv, barv = 0, 0, 0, 0, 0, 0, 0, 0
chord = 0
bassp, leadp, arpp = 0, 0, 0
lastpos, lastrow, tref = -1, -1, 0
trans = 0
labelt = 0
lastplay = 0

---------------------------------------------------------------- helpers
bigc = {}
function bigprep(s)
  if bigc[s] then return end
  camera() clip()
  rectf(0, 0, 128, 8, 0)
  text(s, 0, 0, 9)
  local runs, w = {}, textw(s)
  for y = 0, 4 do
    local x = 0
    while x < w do
      if px(x, y) == 9 then
        local x0 = x
        while x < w and px(x, y) == 9 do x = x + 1 end
        runs[#runs + 1] = { x0, y, x - x0 }
      else x = x + 1 end
    end
  end
  bigc[s] = { runs = runs, w = w }
end
function big(s, x, y, c, sc, sh)
  local t = bigc[s]
  if not t then return end
  if sh then
    for _, r in ipairs(t.runs) do
      local rx, ry, rw = x + r[1] * sc, y + r[2] * sc + 1, r[3] * sc
      rectf(rx - 1, ry, rw, sc, sh) rectf(rx + 1, ry, rw, sc, sh)
      rectf(rx, ry - 1, rw, sc, sh) rectf(rx, ry + 1, rw, sc, sh) rectf(rx + 1, ry + 1, rw, sc, sh)
    end
  end
  for _, r in ipairs(t.runs) do
    local col = c
    if type(c) == "table" then col = c[r[2] + 1] end
    rectf(x + r[1] * sc, y + r[2] * sc, r[3] * sc, sc, col)
  end
end
function bigw(s, sc) return bigc[s].w * sc end
function shtext(s, x, y, c, sh)
  text(s, x + 1, y + 1, sh or 0)
  return text(s, x, y, c)
end
function ctext(s, y, c, sh) shtext(s, 64 - textw(s) // 2, y, c, sh) end

function addp(k, x, y, vx, vy, life, c)
  if #ps > 170 then return end
  ps[#ps + 1] = { k = k, x = x, y = y, vx = vx, vy = vy, life = life, max = life, c = c }
end
function ps_update()
  for i = #ps, 1, -1 do
    local p = ps[i]
    p.x = p.x + p.vx p.y = p.y + p.vy
    p.vx = p.vx * 0.98 p.vy = p.vy * 0.98
    p.life = p.life - 1
    if p.life <= 0 then table.remove(ps, i) end
  end
end
function ps_draw()
  for _, p in ipairs(ps) do
    local f = p.life / p.max
    if p.k == 1 then
      px(p.x, p.y, f > 0.4 and p.c or 15)
    elseif p.k == 2 then
      if f > 0.3 or T % 4 < 2 then
        pal(10, p.c) pal(9, 9)
        spr(1, p.x - 4, p.y - 4)
        pal()
      end
    else
      circ(p.x, p.y, (1 - f) * p.vx, f > 0.5 and p.c or 1)
    end
  end
end
garr = {}
function glow_build()
  for i = 0, 43 do garr[i] = 0 end
  for _, p in ipairs(pulses) do
    local a = 1 - p.t / p.life
    if a > 0 then
      local c0 = flr(p.x / 3)
      for i = max(0, c0 - 9), min(43, c0 + 9) do
        local d = abs(i - c0) / 9
        garr[i] = garr[i] + a * a * (1 - d)
      end
    end
  end
end

---------------------------------------------------------------- music clock
function fire(p, row)
  local id = SONG.order[p + 1]
  local pat = SONG.pats[id]
  local d = pat.d:sub(row + 1, row + 1)
  if d == "K" then kickv = 1 on_kick()
  elseif d == "S" or d == "s" then snarev = 1 on_snare()
  elseif d == "H" or d == "h" or d == "O" then hatv = 1 end
  local b = pat.b[row + 1]
  if b > 0 then bassv = 1 bassp = b - 1 end
  local l = pat.l[row + 1]
  if l > 0 then leadv = 1 leadp = l - 1 on_lead(l - 1) end
  local a = pat.a[row + 1]
  if a > 0 then arpv = 1 arpp = a - 1 on_arp(a - 1) end
  chord = row // 8
  if row % 4 == 0 then beatv = 1 on_beat() end
  if row == 0 then barv = 1 end
  curpat = id
end
function music_clock()
  local p = musicpos()
  if p < 0 then music(0) p = 0 lastpos = -1 end
  if p ~= lastpos then lastpos = p tref = time() lastrow = -1 end
  local r = (time() - tref) / 0.125
  local row = clamp(flr(r), 0, 31)
  while lastrow < row do
    lastrow = lastrow + 1
    fire(p, lastrow)
  end
  rowf = clamp(r - row, 0, 1)
end

---------------------------------------------------------------- playing notes
function play(k)
  local slot = 8 + scene * 6 + (k - 1)
  local ch = (chfree[1] <= chfree[2]) and 1 or 2
  chfree[ch] = time() + 0.35
  sfx(slot, ch)
  nv[k] = 1
  lastplay = T
  local x = (k - 0.5) * 128 / 6
  local y = 96 - (k - 1) * 11 + rnd(6)
  pulses[#pulses + 1] = { k = k, x = x, y = y, col = KC[k], t = 0, life = 90 }
  if #pulses > 10 then table.remove(pulses, 1) end
  on_note(k, x, y)
end

---------------------------------------------------------------- scene hooks (event -> visuals)
function on_kick() if scene == 1 then warpboost = 0.04 elseif scene == 2 then newring(64 + rnd(50) - 25, 66 + rnd(40) - 20, 7, 1.1, 0) elseif scene == 3 then kburst(6, 0, 0.9, 8) end end
function on_snare() if scene == 2 then newring(64, 64, 9, 1.6, 1) elseif scene == 3 then kburst(12, 1, 1.4, 9) end end
function on_beat() end
function on_lead(p)
  local c = ({ 5, 8, 13, 10, 7, 12 })[(p % 6) + 1]
  if scene == 0 then
    local x = 8 + (p % 12) * 10
    for i = 1, 3 do addp(1, x, 40 + rnd(20), rnd(1) - 0.5, -0.4 - rnd(0.6), 40, c) end
  elseif scene == 2 then newring(10 + (p % 14) * 8, 40 + ((p * 7) % 40), c, 1.2, 1)
  elseif scene == 3 then kburst(3, 2, 1.0, c) end
end
function on_arp(p)
  if scene == 0 then
    addp(1, 10 + (p * 11) % 110, 30 + rnd(30), 0, -0.3, 30, 9)
  elseif scene == 3 then kburst(2, 3, 0.7, 8) end
end
function on_note(k, x, y)
  local c = KC[k]
  if scene == 0 then
    for i = 1, 8 do addp(1, x + rnd(8) - 4, y, rnd(1.2) - 0.6, -0.6 - rnd(1.2), 40 + rndi(0, 20), c) end
    addp(2, x, 30 + rnd(20), 0, -0.2, 50, c)
  elseif scene == 1 then
    warpboost = 0.06
    ringw[#ringw + 1] = { r = 2, c = c, life = 40 }
    for i = 1, 10 do local a = rnd(6.28) addp(1, 64, 64, cos(a) * (1 + rnd(2)), sin(a) * (1 + rnd(2)), 24, c) end
  elseif scene == 2 then
    newring(x, y, c, 1.0, 2)
    for i = 1, 6 do local a = rnd(6.28) addp(1, x, y, cos(a) * 1.2, sin(a) * 1.2, 20, 9) end
  else
    kburst(10, 4, 1.2, c)
  end
end

---------------------------------------------------------------- scene 0 : aurora curtains
AURP = { { 3, 4, 5 }, { 2, 13, 10 }, { 6, 7, 8 }, { 3, 7, 13 } }
astars = {} ridge = {}
function aur_init()
  for i = 1, 56 do astars[i] = { x = rnd(128), y = rnd(96), p = rndi(0, 40) } end
  for i = 0, 63 do ridge[i] = 6 + 5 * sin(i * 0.21) + 3 * sin(i * 0.57 + 1) + 2 * sin(i * 1.3) end
end
function aur_draw()
  cls(0)
  glow_build()
  for y = 24, 31 do if y % 2 == 0 then line(0, y, 127, y, 1) end end
  rectf(0, 32, 128, 44, 1)
  for y = 76, 83 do if y % 2 == 0 then line(0, y, 127, y, 2) end end
  rectf(0, 84, 128, 18, 2)
  for _, s in ipairs(astars) do
    local tw = (T + s.p) % 50
    px(s.x, s.y, tw < 3 and 9 or (s.y > 60 and 15 or 7))
  end
  local t = T * 0.012
  for k = 1, 4 do
    local pl = AURP[(chord + k) % 4 + 1]
    local base = 26 + k * 12 + sin(t * 0.5 + k) * 4
    local boost = kickv * 4 + leadv * 5 + bassv * 2
    local c1, c2, c3 = pl[1], pl[2], pl[3]
    for i = 0, 42 do
      local x = i * 3
      local w = sin(x * 0.04 + t * 7 + k * 1.7) * 10 + sin(x * 0.09 - t * 5 + k) * 5
      local y = base + w
      local g = garr[i]
      local h = 8 + k * 1.5 + boost + sin(x * 0.13 + t * 8 + k * 2) * 4 + ((i * 7) % 5) * 1.8 + g * 22
      rectf(x, y - h, 3, h * 0.6, c1)
      rectf(x, y - h * 0.4, 3, h * 0.4 + 1, c2)
      rectf(x, y - 2, 3, 3 + g * 3, c3)
    end
  end
  -- iceberg ridge and frozen floor
  for i = 0, 63 do rectf(i * 2, 102 - ridge[i], 2, ridge[i] + 1, 0) end
  rectf(0, 102, 128, 26, 1)
  local pl = AURP[chord % 4 + 1]
  for i = 0, 15 do
    local x = (i * 37 + T * 0.3) % 140 - 8
    local y = 105 + (i * 13) % 20
    line(x, y, x + 4 + i % 5, y, (i + T // 20) % 3 == 0 and pl[2] or 2)
  end
  spr(0, 60, 95 + 0)
  if beatv > 0.5 then px(63, 94, 9) end
end

---------------------------------------------------------------- scene 1 : starfield warp
wst = {} ringw = {}
warpboost = 0
WC = { { 7, 8, 9 }, { 13, 9, 8 }, { 5, 8, 9 }, { 10, 9, 7 } }
function warp_init()
  for i = 1, 130 do wst[i] = { x = rnd(2) - 1, y = rnd(2) - 1, z = 0.05 + rnd(0.95), c = rndi(1, 3) } end
end
function warp_update()
  warpboost = warpboost * 0.92
  local spd = 0.011 + warpboost
  for _, s in ipairs(wst) do
    s.pz = s.z
    s.z = s.z - spd * (0.4 + s.z)
    if s.z <= 0.03 then s.x = rnd(2) - 1 s.y = rnd(2) - 1 s.z = 1 s.pz = 1 end
  end
  for i = #ringw, 1, -1 do
    local r = ringw[i]
    r.r = r.r + 3.5 r.life = r.life - 1
    if r.life <= 0 then table.remove(ringw, i) end
  end
end
function warp_draw()
  cls(0)
  local pl = WC[chord % 4 + 1]
  -- tunnel rings
  for i = 0, 6 do
    local z = ((T * 0.008 + i / 7) % 1)
    local r = 4 + 90 * z * z
    circ(64, 64, r, z > 0.7 and 2 or 1)
  end
  circf(64, 64, 6 + beatv * 4, 1)
  circ(64, 64, 8 + beatv * 6 + kickv * 6, pl[1])
  circf(64, 64, 2 + kickv * 4, pl[3])
  for _, s in ipairs(wst) do
    local sx, sy = 64 + s.x / s.z * 30, 64 + s.y / s.z * 30
    local qz = s.z + (s.pz - s.z) * 7
    local px_, py_ = 64 + s.x / qz * 30, 64 + s.y / qz * 30
    if sx < -4 or sx > 132 or sy < -4 or sy > 132 then s.z = 0.01
    else
      local c = s.z < 0.25 and 9 or (s.z < 0.5 and pl[s.c] or 15)
      line(px_, py_, sx, sy, c)
    end
  end
  for _, r in ipairs(ringw) do
    circ(64, 64, r.r, r.c) circ(64, 64, r.r - 2, r.life > 20 and 9 or r.c)
  end
  -- pulses shoot coloured streaks
  for _, p in ipairs(pulses) do
    local a = 1 - p.t / p.life
    if a > 0 then
      local ang = p.k * 1.047 + p.t * 0.02
      local r0, r1 = 6 + p.t * 1.2, 14 + p.t * 2.2
      line(64 + cos(ang) * r0, 64 + sin(ang) * r0, 64 + cos(ang) * r1, 64 + sin(ang) * r1, p.col)
      line(64 - cos(ang) * r0, 64 - sin(ang) * r0, 64 - cos(ang) * r1, 64 - sin(ang) * r1, p.col)
    end
  end
end

---------------------------------------------------------------- scene 2 : ripples on ice
rings = {}
flk = {}
function ripple_init()
  for i = 1, 24 do flk[i] = { x = rnd(128), y = rnd(128), s = 0.2 + rnd(0.4) } end
end
function newring(x, y, c, vr, kind)
  if #rings > 22 then table.remove(rings, 1) end
  rings[#rings + 1] = { x = x, y = y, r = 1, vr = vr, c = c, kind = kind }
end
function ripple_update()
  for i = #rings, 1, -1 do
    local r = rings[i]
    r.r = r.r + r.vr
    if r.r > 80 then table.remove(rings, i) end
  end
  for _, f in ipairs(flk) do
    f.y = f.y + f.s
    if f.y > 128 then f.y = 0 f.x = rnd(128) end
  end
end
function ripple_draw()
  cls(1)
  rectf(0, 0, 128, 128, 1)
  -- frozen lake cracks and moon
  circf(98, 30, 14 + beatv * 2, 2)
  circf(98, 30, 9, 6)
  circf(96, 28, 6, 8)
  line(10, 90, 40, 80, 2) line(40, 80, 44, 60, 2) line(44, 60, 70, 56, 2) line(80, 110, 110, 100, 2) line(110, 100, 120, 80, 2)
  line(5, 40, 20, 50, 2) line(20, 50, 28, 70, 2)
  for _, r in ipairs(rings) do
    local f = 1 - r.r / 80
    local c = r.c
    circ(r.x, r.y, r.r, f > 0.4 and c or 6)
    if r.r > 4 then circ(r.x, r.y, r.r - 3, f > 0.5 and 9 or 7) end
    if r.r > 9 and f > 0.3 then circ(r.x, r.y, r.r - 6, 8) end
  end
  for _, p in ipairs(pulses) do
    local a = 1 - p.t / p.life
    if a > 0.5 then circf(p.x, p.y, 2, 9) end
  end
  for _, f in ipairs(flk) do px(f.x + sin(T * 0.03 + f.y) * 3, f.y, f.s > 0.4 and 9 or 15) end
end

---------------------------------------------------------------- scene 3 : prism kaleidoscope
kp = {}
ka = 0
function kburst(n, kind, spd, c)
  for i = 1, n do
    if #kp > 52 then table.remove(kp, 1) end
    kp[#kp + 1] = { r = 2, a = rnd(6.28), vr = spd * (0.5 + rnd(0.8)), va = (rnd(1) - 0.5) * 0.06, c = c or 9, sz = kind == 1 and 2 or (kind == 4 and 2 or 1), life = 70 + rndi(0, 30) }
  end
end
function prism_update()
  ka = ka + 0.004 + kickv * 0.02 + leadv * 0.01
  for i = #kp, 1, -1 do
    local p = kp[i]
    p.r = p.r + p.vr p.a = p.a + p.va + 0.01 p.life = p.life - 1
    if p.life <= 0 or p.r > 90 then table.remove(kp, i) end
  end
end
function prism_draw()
  cls(0)
  local pl = WC[chord % 4 + 1]
  -- radial spokes
  for i = 0, 11 do
    local a = ka * 2 + i * 0.5236
    local r1 = 60 + sin(T * 0.03 + i) * 8
    line(64 + cos(a) * 12, 64 + sin(a) * 12, 64 + cos(a) * r1, 64 + sin(a) * r1, i % 2 == 0 and 1 or 2)
  end
  for i = 1, 4 do circ(64, 64, i * 14 + beatv * 3 * (5 - i) * 0.3, i % 2 == 0 and 2 or 1) end
  for _, p in ipairs(kp) do
    local f = p.life / 100
    local c = f > 0.25 and p.c or 15
    local pa, pr = p.a - (p.va + 0.01) * 3, max(0, p.r - p.vr * 3)
    local a, a2, b, b2 = p.a + ka, -p.a + ka, pa + ka, -pa + ka
    local x1, y1, u1, v1 = cos(a) * p.r, sin(a) * p.r, cos(b) * pr, sin(b) * pr
    local x2, y2, u2, v2 = cos(a2) * p.r, sin(a2) * p.r, cos(b2) * pr, sin(b2) * pr
    for i = 0, 5 do
      line(64 + u1, 64 + v1, 64 + x1, 64 + y1, c) line(64 + u2, 64 + v2, 64 + x2, 64 + y2, c)
      if p.sz == 2 then px(64 + x1, 64 + y1, 9) px(64 + x2, 64 + y2, 9) end
      x1, y1 = x1 * 0.5 - y1 * 0.866, x1 * 0.866 + y1 * 0.5
      u1, v1 = u1 * 0.5 - v1 * 0.866, u1 * 0.866 + v1 * 0.5
      x2, y2 = x2 * 0.5 - y2 * 0.866, x2 * 0.866 + y2 * 0.5
      u2, v2 = u2 * 0.5 - v2 * 0.866, u2 * 0.866 + v2 * 0.5
    end
  end
  -- mandala heart
  local r = 5 + kickv * 5 + bassv * 2
  for i = 0, 5 do
    local a = ka * 3 + i * 1.0472
    circf(64 + cos(a) * r, 64 + sin(a) * r, 2 + beatv, pl[(i % 3) + 1])
  end
  circf(64, 64, 3 + kickv * 2, 9)
end

---------------------------------------------------------------- HUD
function pads()
  local x0 = 64 - 3 * 14
  for i = 1, 6 do
    local x = x0 + (i - 1) * 14 + 1
    local y = 116
    local on = nv[i]
    rectf(x, y, 12, 10, on > 0.3 and KC[i] or 1)
    rect(x, y, 12, 10, on > 0.3 and 9 or 15)
    local lab = KN[i]
    text(lab, x + 6 - textw(lab) // 2, y + 2, on > 0.3 and 1 or KC[i])
  end
end
function hud()
  pads()
  -- scene label
  if labelt > 0 then
    local s = SCENES[scene + 1]
    local c = labelt > 20 or T % 4 < 2
    if c then ctext(s, 4, 9) ctext(KEYSN[scene + 1], 12, 15) end
  end
  -- help line, visible at the start and again when idle
  local idle = T - lastplay
  if T < 600 or idle > 600 then
    ctext("ARROWS A B PLAY  START SCENE", 105, 8)
  end
  -- title overlay
  if T < 200 and (T < 170 or T % 4 < 2) then
    big("AURORA", 64 - bigw("AURORA", 3) // 2, 30, { 9, 9, 8, 8, 7 }, 3, 1)
    big("SYNTH", 64 - bigw("SYNTH", 3) // 2, 50, { 13, 13, 5, 5, 4 }, 3, 1)
  end
  -- scene wipe
  if trans > 0 then
    local w = 128 * trans / 14
    for y = 0, 120, 8 do
      rectf(0, y, w, 4, 1) rectf(128 - w, y + 4, w, 4, 2)
    end
  end
end

---------------------------------------------------------------- main
function init()
  aur_init() warp_init() ripple_init()
  for _, s in ipairs({ "AURORA", "SYNTH" }) do bigprep(s) end
  music(0)
  tref = time()
  lastpos = 0 lastrow = -1
  kburst(4, 0, 0.6, 8)
end
function update()
  T = T + 1
  music_clock()
  for i = 1, 6 do
    if btnp(KEYS[i]) then play(i) end
    nv[i] = max(0, nv[i] - 0.06)
  end
  if btnp(START) then
    scene = (scene + 1) % NS
    trans = 14 labelt = 90
    sfx(41, 3)
    ps = {} ringw = {}
    if scene == 3 then kburst(8, 0, 0.8, 8) end
  end
  if trans > 0 then trans = trans - 1 end
  if labelt > 0 then labelt = labelt - 1 end
  kickv = kickv * 0.86 snarev = snarev * 0.88 hatv = hatv * 0.8
  bassv = bassv * 0.9 leadv = leadv * 0.92 arpv = arpv * 0.9
  beatv = beatv * 0.9 barv = barv * 0.94
  for i = #pulses, 1, -1 do
    local p = pulses[i]
    p.t = p.t + 1
    if p.t > p.life then table.remove(pulses, i) end
  end
  ps_update()
  if scene == 1 then warp_update() elseif scene == 2 then ripple_update() elseif scene == 3 then prism_update() end
end
function draw()
  if scene == 0 then aur_draw()
  elseif scene == 1 then warp_draw()
  elseif scene == 2 then ripple_draw()
  else prism_draw() end
  ps_draw()
  hud()
end

`.replace('--SONGDATA--', songLua));
  b.cart.sfx.forEach((sx) => { for (let i = 0; i < 32; i++) { const v = sx.steps[i * 4 + 2]; if (v > 0) sx.steps[i * 4 + 2] = Math.min(7, Math.ceil(v * 1.3)); } });
  return b.build();
}
