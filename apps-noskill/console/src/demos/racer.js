import { CartBuilder } from '../lib/builder.js';

// Snowdrift GP - pseudo-3D sled racer.
// Sheet layout (pixels): pine 0,0 16x24 | pine2 16,0 | sign 32,0 16x16 | snowman 48,0 16x16 | rock 64,0 16x12 | snowbank 80,0 24x10 |
// lamp 104,0 8x24 | crystal 112,0 16x24 | player sled 0,24 / 24,24 (24x16) | rival sled 48,24 (16x14) | GP logo 84,35 (baked by Lua)
// mountains 0,64 (128x20) and hills 0,84 (128x14) baked by Lua | SNOWDRIFT logo 0,98 (baked by Lua)

const pad = (r, w) => (r + '.'.repeat(w)).slice(0, w);
const ctr = (r, w) => { const l = Math.floor((w - r.length) / 2); return pad('.'.repeat(Math.max(0, l)) + r, w); };
// bottom-align a block of rows into h rows
const ba = (rows, w, h) => { const r = rows.map((x) => pad(x, w)); while (r.length < h) r.unshift('.'.repeat(w)); return r.slice(r.length - h); };

function art(b) {
  const pine = ba([
    '.......11.......', '......1441......', '.....144441.....', '....14449441....', '.....144441.....', '....14444441....', '...1444499441...', '..144444444441..',
    '....14444441....', '...1444444441...', '..144449944441..', '.14444444444441.', '1444494444494441', '.11111444411111.', '......1EE1......', '......1EE1......', '......1EE1......',
  ], 16, 24);
  b.sprite(0, pine);
  b.sprite(2, ba([
    '.......11.......', '......1991......', '.....199991.....', '....19999991....', '.....199991.....', '....14999941....', '...1499999941...', '..149999999941..',
    '....19999991....', '...1499999941...', '..149999999941..', '.14999999999941.', '1449999999999441', '.11111444411111.', '......1EE1......', '......1EE1......', '......1EE1......',
  ], 16, 24));
  // arrow sign (points right)
  b.sprite(4, ba([
    '..111111111111..', '.1AAAAAAAAAAAA1.', '.1AAA1AAA1AAAA1.', '.1AAAA1AAA1AAA1.', '.1AAAAA1AAA1AA1.', '.1AAAA1AAA1AAA1.', '.1AAA1AAA1AAAA1.', '.1AAAAAAAAAAAA1.',
    '..111111111111..', '.......f1.......', '.......f1.......', '.......f1.......', '.......f1.......',
  ], 16, 16));
  // snowman
  b.sprite(6, ba([
    '.....111111.....', '....19999991....', '...1991991991...', '...1999BB9991...', '....19999991....', '...111999911....', '..19999999991...', '.1999919919991..',
    '.1999999999991..', '.1999919919991..', '..19999999991...', '...111111111....',
  ], 16, 16));
  // rock 16x12
  b.sprite(8, ba([
    '......11111.....', '....1199999111..', '...19988889991..', '..1988ffff8881..', '.188ffffff1f881.', '.18ffff1fffff81.', '1ff1fffffff1ff11', '1ffffff1ffffff1.', '.11111111111111.',
  ], 16, 12), 16);
  // snow bank 24x10
  b.sprite(10, ba([
    '.........99999..........', '......999999999999......', '....99999999999999999...', '..99999999889999999999..', '.9999998899999999889999.', '99999999999999999999999.', '88888888888888888888888.', '.88888888888888888888...',
  ], 24, 10));
  // lamp 8x24
  b.sprite(13, ba([
    '..1111..', '.1AAAA1.', '.1A99A1.', '.1AAAA1.', '..1111..', '...ff...', '...ff...', '...ff...', '...ff...', '...ff...', '...ff...', '...ff...', '...ff...', '...ff...', '...ff...', '...ff...', '...ff...', '..1ff1..', '.1ffff1.',
  ], 8, 24));
  // ice crystal cluster 16x24
  b.sprite(14, ba([
    '.......11.......', '......1991......', '......1881......', '.....18981.11...', '.....18881.191..', '....1887781.181.', '....1887781.181.', '.11.1887681.1771', '1981.18768111761', '1881.1876881.176', '18781.1876681.17', '1878118876681.11', '1778118876681...', '1767118766681...', '.1111187666811..', '.....18666681...', '.....11111111...',
  ], 16, 24));
  // player sled (24x16): straight + leaning variant
  const body = [
    ctr('111111', 24), ctr('166666661', 24), ctr('16677666661', 24), ctr('16666666661', 24), ctr('11AAAAAAAA11', 24), ctr('1AAAA11AAAAA1', 24), ctr('1A1111111111A1', 24),
    ctr('1611111111111161', 24), ctr('16111111111111161', 24), ctr('1661BB1111BB1661', 24), ctr('.1661BB11BB1661.', 24),
  ];
  const sled = [
    ctr('87777777777777777778', 24), ctr('86666666666666666668', 24), ctr('1551111111111111111551', 24), ctr('1551..............1551', 24), ctr('111................111', 24),
  ];
  const shift = (r, n) => ('.'.repeat(n) + r).slice(0, 24);
  b.sprite(48, body.concat(sled));
  b.sprite(51, body.map((r) => shift(r, 2)).concat(sled.map((r, i) => (i < 2 ? shift(r, 0) : r))));
  // rival sled (16x14) back view, helmet colour 12 is palette swapped per rival
  b.sprite(54, [
    ctr('1111', 16), ctr('1CCCCCC1', 16), ctr('1CCCCCCCC1', 16), ctr('11CCCCCC11', 16), ctr('1AAAAAAAA1', 16), ctr('161111111161', 16), ctr('16111111111161', 16),
    ctr('88888888888888', 16), ctr('87777777777778', 16), ctr('1551111111551', 16), ctr('1551........1551', 16), ctr('111........111', 16), '................', '................',
  ].map((r) => pad(r, 16)).concat(['................', '................']));
}

// ---------------------------------------------------------------------------------------------
// Audio
// ---------------------------------------------------------------------------------------------
const trk = (str, inst, vol) => {
  const t = str.replace(/\|/g, ' ').trim().split(/\s+/); const out = [];
  for (let i = 0; i < 32; i++) {
    const k = t[i] || '.';
    if (k === '.') out.push('...');
    else if (k === '-') out.push('OFF');
    else if (k === 'k') out.push('E2 4 F');
    else if (k === 's') out.push('C4 3 D');
    else if (k === 'h') out.push('C5 2 8');
    else { const [n, v] = k.split(':'); out.push(n + ' ' + inst + (v || vol ? ' ' + (v || vol) : '')); }
  }
  return out;
};
// rhythm channel: drums on even rows, chord arpeggio on odd rows
const rhythm = (c1, c2, fill) => {
  const out = [];
  [c1, c2].forEach((ch, bar) => {
    for (let i = 0; i < 16; i++) {
      let t;
      if (i % 2 === 0) t = i === 0 || i === 8 ? 'k' : i === 4 || i === 12 ? 's' : 'h';
      else t = ch[[0, 1, 2, 1, 0, 2, 1, 2][(i >> 1) % 8]];
      if (fill && bar === 1 && i >= 12) t = 's';
      if (i === 11 && !fill) t = 'k';
      out.push(t);
    }
  });
  return out.join(' ');
};
const bassBar = (r, o, f) => [r, '.', r, o, '.', r, r, '.', r, '.', r, o, '.', r, f, '.'].join(' ');

function sounds(b) {
  b.sfx(3, { speed: 2, wave: 2, vol: 6, fx: 1, notes: [24, 28, 32, 36, 40, 44, 48, 52, 52] });
  b.sfx(4, { speed: 2, wave: 3, vol: 6, notes: [36, 43, 48, 55, 60, 63, 63] });
  b.sfx(5, { speed: 3, wave: 7, vol: 6, notes: [40, 44, 47, 52, 56, 59, 63, '63,7,4,5'] });
  b.sfx(6, { speed: 2, wave: 6, vol: 7, fx: 5, notes: [22, 16, 12, 8] });
  b.sfx(7, { speed: 3, wave: 6, vol: 7, fx: 3, notes: [30, 26, 22, 18, 14, 12, 10, 8, 6] });
  b.sfx(8, { speed: 2, wave: 3, vol: 5, notes: [40, 47] });
  b.sfx(9, { speed: 3, wave: 3, vol: 6, notes: [36, 43, 48, 55] });
  b.sfx(10, { speed: 6, wave: 3, vol: 6, fx: 5, notes: [36, 36] });
  b.sfx(11, { speed: 12, wave: 3, vol: 7, fx: 5, notes: [48, 48] });
  b.sfx(12, { speed: 5, wave: 2, vol: 6, fx: 1, notes: [36, 32, 28, 24, 20, 16, 12] });
  for (let L = 0; L < 8; L++) {
    const p = 6 + L * 3;
    b.sfx(40 + L, { speed: 1, loop: [0, 2], notes: [`${p},2,${3 + (L > 3 ? 1 : 0)},0`, `${p + 1},4,3,0`] });
  }
}

function music(b) {
  b.instrument(0, { name: 'lead', wave: 4, vol: 15, a: 0, d: 6, s: 11, r: 4, vib: 0 });
  b.instrument(1, { name: 'bass', wave: 2, vol: 11, a: 0, d: 5, s: 12, r: 3, vib: 0 });
  b.instrument(2, { name: 'hat', wave: 6, vol: 9, a: 0, d: 2, s: 0, r: 1, vib: 0 });
  b.instrument(3, { name: 'snare', wave: 6, vol: 14, a: 0, d: 5, s: 0, r: 3, vib: 0 });
  b.instrument(4, { name: 'kick', wave: 0, vol: 15, a: 0, d: 5, s: 0, r: 3, vib: 0 });
  b.instrument(5, { name: 'arp', wave: 5, vol: 10, a: 0, d: 4, s: 2, r: 2, vib: 0 });
  b.instrument(6, { name: 'lead2', wave: 3, vol: 11, a: 0, d: 6, s: 10, r: 4, vib: 3 });
  b.instrument(7, { name: 'bell', wave: 0, vol: 15, a: 0, d: 9, s: 4, r: 8, vib: 0 });
  b.instrument(8, { name: 'fanfare', wave: 4, vol: 15, a: 0, d: 7, s: 11, r: 5, vib: 1 });

  const pat = (id, speed, lead, li, bass, rh) => b.pattern(id, { speed, ch: [trk(lead, li), trk(bass, 1), trk(rh, 5)] });
  const C = ['E4', 'G4', 'C5'], G = ['D4', 'G4', 'B4'], Am = ['E4', 'A4', 'C5'], F = ['F4', 'A4', 'C5'];
  const Dm = ['D4', 'F4', 'A4'], Bb = ['D4', 'F4', 'A#4'], F2 = ['C4', 'F4', 'A4'], C2 = ['E4', 'G4', 'C5'], A2 = ['E4', 'A4', 'C#5'];
  const Em = ['E4', 'G4', 'B4'], C3 = ['E4', 'G4', 'C5'], D3 = ['D4', 'F#4', 'A4'], Bm = ['D4', 'F#4', 'B4'], B3 = ['D#4', 'F#4', 'B4'];
  // --- title: A minor ---
  pat(0, 11, 'A5 . C6 . E6 . C6 . A5 . . E5 . A5 . .  F5 . A5 . C6 . A5 . F5 . . C5 . F5 . .', 0, bassBar('A2', 'A3', 'E3') + ' ' + bassBar('F2', 'F3', 'C3'), rhythm(Am, F));
  pat(1, 11, 'E5 . G5 . C6 . G5 . E6 . D6 C6 . G5 . .  D5 . G5 . B5 . G5 . D6 . . B5 . G5 . .', 0, bassBar('C3', 'C4', 'G3') + ' ' + bassBar('G2', 'G3', 'D3'), rhythm(C, G, true));
  b.pattern(2, { len: 1, speed: 1, ch: [] });
  // --- track 1: C major ---
  pat(3, 11, 'E5 . G5 . A5 G5 . E5 . G5 . C6 . A5 . .  D5 . G5 . B5 . G5 . D6 . B5 G5 . . . .', 0, bassBar('C3', 'C4', 'G3') + ' ' + bassBar('G2', 'G3', 'D3'), rhythm(C, G));
  pat(4, 11, 'C6 . A5 . E5 . A5 . C6 . E6 . D6 C6 . .  A5 . F5 . C6 . A5 . F5 . A5 . C6 . . .', 0, bassBar('A2', 'A3', 'E3') + ' ' + bassBar('F2', 'F3', 'C3'), rhythm(Am, F));
  pat(5, 11, 'G5 . E5 . C5 . E5 . G5 . A5 . G5 E5 . .  D5 . E5 . G5 . A5 . B5 . . . C6 . . .', 0, bassBar('C3', 'C4', 'G3') + ' ' + bassBar('G2', 'G3', 'D3'), rhythm(C, G, true));
  // --- track 2: D minor ---
  pat(6, 10, 'D5 . F5 . A5 . F5 . D6 . . C6 . A5 . .  A#5 . . A5 . F5 . . G5 . A5 . A#5 . . .', 6, bassBar('D3', 'D4', 'A3') + ' ' + bassBar('A#2', 'A#3', 'F3'), rhythm(Dm, Bb));
  pat(7, 10, 'C6 . . A5 . F5 . . A5 . C6 . F6 . . .  E6 . D6 . C6 . G5 . E5 . G5 . C6 . . .', 6, bassBar('F2', 'F3', 'C3') + ' ' + bassBar('C3', 'C4', 'G3'), rhythm(F2, C2));
  pat(8, 10, 'A5 . D6 . F6 . D6 . A5 . . G5 . A5 . .  E6 . . C#6 . A5 . . E5 . A5 . C#6 . . .', 6, bassBar('D3', 'D4', 'A3') + ' ' + bassBar('A2', 'A3', 'E3'), rhythm(Dm, A2, true));
  // --- track 3: E minor, bells ---
  pat(9, 12, 'E5 . . B5 . . E6 . D6 . B5 . . G5 . .  C6 . . G5 . . E5 . G5 . C6 . . . . .', 7, bassBar('E2', 'E3', 'B2') + ' ' + bassBar('C3', 'C4', 'G3'), rhythm(Em, C3));
  pat(10, 12, 'D6 . . A5 . . F#5 . A5 . D6 . . . . .  B5 . D6 . F#6 . D6 . B5 . . F#5 . . . .', 7, bassBar('D3', 'D4', 'A3') + ' ' + bassBar('B2', 'B3', 'F#3'), rhythm(D3, Bm));
  pat(11, 12, 'G5 . B5 . E6 . B5 . G5 . E5 . . . . .  F#5 . B5 . D#6 . B5 . F#5 . . . . . . .', 7, bassBar('E2', 'E3', 'B2') + ' ' + bassBar('B2', 'B3', 'F#3'), rhythm(Em, B3, true));
  // --- win + lose ---
  pat(12, 9, 'C5 . E5 . G5 . C6 . . . C6 . D6 . E6 .  G6 . . . . . E6 . C6 . . . . . . .', 8, 'C3 . C4 . C3 . C4 . G2 . G3 . G2 . G3 .  C3 . . . . . . . C3 . . . . . . .', rhythm(C, G, true));
  pat(13, 18, 'E5 . . . D5 . . . C5 . . . A4 . . .  B4 . . . . . . . A4 . . . . . . .', 6, 'A2 . . . . . . . F2 . . . . . . .  E2 . . . . . . . A2 . . . . . . .', '. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .');
  const secs = [['TITLE', [0, 1]], ['T1', [3, 4, 3, 5]], ['T2', [6, 7, 6, 8]], ['T3', [9, 10, 9, 11]], ['WIN', [12]], ['LOSE', [13]]];
  const order = []; let consts = '';
  for (const [name, pats] of secs) {
    consts += `M_${name}=${order.length} `; order.push(...pats); consts += `M_${name}_END=${order.length} `; order.push(2);
  }
  b.order(order, 0);
  return consts + '\n';
}

//LUA-BEGIN
const LUA = String.raw`
-- SNOWDRIFT GP ------------------------------------------------------------------------------
W=128
HZ=50                    -- horizon row
SEGL=200 ROADW=860 RUMB=3 CURVK=0.43
CAMH=1000 CAMD=0.84 DRAWN=62
PZ=CAMH*CAMD             -- player distance from camera
MAXV=SEGL*60
ACCEL=MAXV/4.5 BRAKEA=-MAXV/1.6 DECEL=-MAXV/6 OFFDEC=-MAXV/2.4 OFFLIM=MAXV/4
LAPS=3
state="title" st=0
sel=1
S={} N=0 TL=0
tk=nil
pos=0 spd=0 px_=0 lv=0 dist=0 lap=1
timeleft=0 lapt=0 racet=0 bestlap=999999 boostT=0 drift=0 draft=0 crashT=0 spin=0
bgx=0 shk=0 iframes=0
cars={} PART={} 
rank=1 finrank=0 finishers=0
cdown=0
msgs=nil msgT=0
sch=2
steer=0
cpdone={}
SNDON=true

-- ===== themes =====
-- sky bands (top->horizon), ground[2], road[2], rumble[2], lane, mountain pal (body,shade,cap), hills pal
TH={
 { name="DAY", sky={6,7,7,7,8,8,9}, ground={9,8}, road={15,15}, road2={8,15}, rumble={12,9}, lane=9, far={15,13,9}, near={8,7,9}, treepal=4, fog=8 },
 { name="NIGHT", sky={0,0,1,1,1,2,2}, ground={1,6}, road={1,0}, road2={15,1}, rumble={10,1}, lane=8, far={1,2,3}, near={6,1,8}, treepal=3, fog=2 },
 { name="ICE", sky={0,0,0,1,1,1,1}, ground={1,0}, road={8,8}, road2={7,8}, rumble={3,9}, lane=9, far={1,6,8}, near={3,6,8}, treepal=3, fog=3 },
}

-- ===== helpers =====
function snd(n) sch=(sch==2) and 1 or 2 sfx(n,sch) end
function tx_(s,x,y,c) text(s,x+1,y+1,1) text(s,x,y,c) end
function ctext(s,y,c) tx_(s,64-textw(s)//2,y,c) end
function easeIn(a,b,p) return a+(b-a)*p*p end
function easeInOut(a,b,p) return a+(b-a)*((1-cos(p*pi))/2) end
function fmt(t) -- seconds -> m:ss.cc
  if t<=0 or t>=99999 then return "-:--.--" end
  local m=flr(t/60) local s=t-m*60
  return string.format("%d:%05.2f",m,s)
end

-- ===== track builder =====
function addseg(curve,y)
  local n=#S+1
  local y1=0 if n>1 then y1=S[n-1].y2 end
  S[n]={i=n,curve=curve,y1=y1,y2=y,cars={},spr={},alt=((n-1)//RUMB)%2,boost=false}
end
function lasty() if #S==0 then return 0 end return S[#S].y2 end
function road(en,ho,le,curve,h)
  local sy=lasty() local ey=sy+h
  local tot=en+ho+le local n=0
  for i=1,en do n=n+1 addseg(easeIn(0,curve,i/en),easeInOut(sy,ey,n/tot)) end
  for i=1,ho do n=n+1 addseg(curve,easeInOut(sy,ey,n/tot)) end
  for i=1,le do n=n+1 addseg(easeInOut(curve,0,i/le),easeInOut(sy,ey,n/tot)) end
end
function addspr(i,kind,off)
  i=(i-1)%N+1
  local s=S[i]
  s.spr[#s.spr+1]={k=kind,off=off}
end

TRACKS={
 { name="FROSTY MEADOW", sub="EASY", th=1, time0=17, cp1=12, cp2=11, rivals=0.89, grip=0.13,
   build=function()
     road(20,30,20,0,0)
     road(25,30,25,2.2,0)
     road(15,20,15,0,2600)
     road(15,25,15,-3,1000)
     road(20,25,20,0,-3600)
     road(20,35,20,3.2,0)
     road(15,10,15,0,0)
     road(18,25,18,-2.4,1500)
     road(18,25,18,2.6,-1500)
     road(20,20,20,0,2000)
     road(20,25,20,-3.6,0)
     road(25,10,25,0,-2000)
     road(15,25,15,2.8,0)
     road(20,20,20,0,0)
   end },
 { name="AURORA RUN", sub="MEDIUM", th=2, time0=15, cp1=11, cp2=10, rivals=0.91, grip=0.11,
   build=function()
     road(15,25,15,0,0)
     road(20,25,20,3.5,1500)
     road(15,15,15,-3.5,0)
     road(20,20,20,4,-1500)
     road(25,30,25,0,3500)
     road(15,25,15,-4.5,1500)
     road(20,10,20,0,-5000)
     road(15,30,15,5,0)
     road(15,10,15,-3,2200)
     road(15,10,15,3,-2200)
     road(20,25,20,-4.2,0)
     road(25,25,25,0,1800)
     road(15,30,15,4.5,-1800)
     road(20,15,20,0,0)
   end },
 { name="GLACIER TUNNEL", sub="HARD", th=3, time0=22, cp1=16, cp2=14, rivals=0.93, grip=0.055,
   build=function()
     road(20,20,20,0,0)
     road(30,45,30,3,0)
     road(25,40,25,-3.4,2000)
     road(20,20,20,0,-2000)
     road(25,35,25,4,0)
     road(15,20,15,-4,0)
     road(25,40,25,3.6,2800)
     road(25,30,25,-4.4,-2800)
     road(20,30,20,0,0)
     road(25,35,25,4.6,0)
     road(20,25,20,-3.2,0)
     road(25,25,25,0,0)
   end },
}

function build_track(ti)
  tk=TRACKS[ti]
  S={} srand(ti*77+3)
  tk.build()
  road(25,25,25,0,-lasty())          -- close the height loop
  N=#S TL=N*SEGL
  for _,s in ipairs(S) do s.alt=((s.i-1)//RUMB)%2 end
  decorate(ti)
end

function decorate(ti)
  local th=tk.th
  -- finish line / start gantry
  S[1].finish=true S[2].finish=true
  S[1].gantry=1
  -- checkpoint banners at 1/2 lap
  local mid=N//2
  S[mid].gantry=2
  -- scenery
  for i=3,N do
    local s=S[i]
    local c=s.curve
    local r=rnd()
    if th==1 then
      if i%3==0 then addspr(i,(r<0.5) and "pine" or "pine2",(chance(0.5) and 1 or -1)*(1.3+rnd(2.2))) end
      if i%9==4 then addspr(i,"bank",(chance(0.5) and 1 or -1)*(1.05+rnd(0.15))) end
      if i%47==5 then addspr(i,"snowman",(chance(0.5) and 1 or -1)*(1.5+rnd(1))) end
    elseif th==2 then
      if i%4==0 then addspr(i,"pine2",(chance(0.5) and 1 or -1)*(1.4+rnd(2.4))) end
      if i%8==2 then addspr(i,"lamp",(i%16==2) and -1.25 or 1.25) end
      if i%29==7 then addspr(i,"bank",(chance(0.5) and 1 or -1)*(1.1+rnd(0.2))) end
    else
      if i%5==0 then addspr(i,"crystal",(chance(0.5) and 1 or -1)*(1.35+rnd(1.2))) end
      if i%11==3 then addspr(i,"bank",(chance(0.5) and 1 or -1)*(1.1+rnd(0.15))) end
      if i%7==3 then s.arch=true end
    end
  end
  -- warning signs before strong curves
  local prev=0
  for i=1,N do
    local c=S[i].curve
    if abs(c)>=2.6 and abs(prev)<2.6 then
      local d=sgn(c)
      addspr(i-9,"sign",1.35*d) addspr(i-9,"sign",-1.35*d*0+1.35*d)
    end
    prev=c
  end
  -- boost pads and rocks
  local nb=(ti==1) and 5 or ((ti==2) and 6 or 8)
  for k=1,nb do
    local i=flr(N*(k/(nb+1)))+rndi(-6,6)
    for j=0,3 do if S[i+j] then S[i+j].boost=true end end
  end
  local nr=(ti==1) and 4 or ((ti==2) and 7 or 9)
  for k=1,nr do
    local i=rndi(30,N-30)
    if not S[i].boost then addspr(i,"rock",rnd(1.4)-0.7) end
  end
  -- clear scenery from start line area
  for i=1,6 do S[i].spr={} end
end

function segat(z) return S[flr(z/SEGL)%N+1] end

-- ===== races =====
RCOL={12,7,5,10,13}
function new_race()
  build_track(sel)
  pos=0 spd=0 px_=0 lv=0 dist=0 lap=1 racet=0 lapt=0 bestlap=999999
  boostT=0 drift=0 draft=0 crashT=0 spin=0 shk=0
  timeleft=tk.time0
  cpdone={} finishers=0 finrank=0
  PART={} msgs=nil
  cars={}
  for i=1,5 do
    local c={z=(2+((i-1)//2)*2+((i%2)*0.5))*SEGL*1.6,x=((i%2==0) and 0.5 or -0.5)*(0.5+((i-1)%3)*0.35),spd=0,
      top=MAXV*(tk.rivals-0.07+i*0.025+rnd(0.02)),col=RCOL[i],lane=0,dist=0,seg=nil,done=false,bump=0}
    c.dist=c.z c.lane=c.x
    cars[i]=c
    local s=segat(c.z) s.cars[#s.cars+1]=c c.seg=s
  end
  state="countdown" st=0 cdown=0
  music(-1) 
end
function addmsg(t,f) msgs=t msgT=f or 90 end

function racer_progress(c) return c.dist end

function update_cars()
  for i=1,#cars do
    local c=cars[i]
    if not c.done then
      local s=segat(c.z)
      -- target speed: slower in curves
      local tgt=c.top*(1-min(0.3,abs(s.curve)*0.022))
      -- rubber band vs player
      local d=c.dist-dist
      if d>TL*0.25 then tgt=tgt*0.93 elseif d<-TL*0.12 then tgt=tgt*1.05 end
      if tgt>c.spd then c.spd=min(tgt,c.spd+ACCEL*0.85/60) else c.spd=max(tgt,c.spd+DECEL*2/60) end
      if c.bump>0 then c.bump=c.bump-1 c.spd=c.spd*0.99 end
      -- steering: avoid cars ahead & the player
      local want=c.lane
      for j=1,#cars do local o=cars[j]
        if o~=c then
          local dz=(o.z-c.z)%TL
          if dz>0 and dz<SEGL*5 and abs(o.x-c.x)<0.4 then want=c.x+((c.x>o.x) and 0.5 or -0.5) end
        end
      end
      local dzp=(((pos+PZ)-c.z)+TL*1.5)%TL-TL*0.5
      if dzp<0 and dzp>-SEGL*4 and abs(px_-c.x)<0.45 then want=c.x+((c.x>px_) and 0.55 or -0.55) end
      want=clamp(want,-0.85,0.85)
      c.x=c.x+clamp(want-c.x,-0.012,0.012)
      -- curve push (they drift to outside a little)
      c.x=clamp(c.x-s.curve*0.0008*(c.spd/MAXV),-0.95,0.95)
      c.z=c.z+c.spd/60 c.dist=c.dist+c.spd/60
      if c.z>=TL then c.z=c.z-TL end
      if c.dist>=TL*LAPS and not c.done then c.done=true finishers=finishers+1 c.rank=finishers end
      local ns=segat(c.z)
      if ns~=c.seg then
        del(c.seg.cars,c) ns.cars[#ns.cars+1]=c c.seg=ns
      end
    else
      c.z=c.z+c.spd/60 if c.z>=TL then c.z=c.z-TL end
      c.spd=max(MAXV*0.3,c.spd-ACCEL*0.2/60)
      local ns=segat(c.z)
      if ns~=c.seg then del(c.seg.cars,c) ns.cars[#ns.cars+1]=c c.seg=ns end
    end
  end
end

function calc_rank()
  local r=1
  for i=1,#cars do if cars[i].dist>dist then r=r+1 end end
  rank=r
end

function spawn_spray(n,vx,col)
  for i=1,n do
    if #PART<120 then
      PART[#PART+1]={x=64+rnd(10)-5+vx*4,y=112+rnd(4),vx=vx*(0.3+rnd(1))+rnd(1)-0.5,vy=-rnd(1.5)-0.3,l=14+rndi(0,10),c=col or 9}
    end
  end
end

function player_update(auto)
  local dt=1/60
  local sp=spd/MAXV
  local s=segat(pos+PZ)
  local lt,rt,acc,brk
  if auto then lt,rt,acc,brk=false,false,true,false
  else lt,rt=btn(LEFT),btn(RIGHT) acc=btn(BTN_A) or btn(UP) brk=btn(BTN_B) or btn(DOWN) end
  steer=(rt and 1 or 0)-(lt and 1 or 0)
  local cap=MAXV
  if boostT>0 then boostT=boostT-1 cap=MAXV*1.28 end
  if draft>0 then cap=cap*1.05 end
  -- speed
  if crashT>0 then crashT=crashT-1 spin=spin+0.4
    spd=max(0,spd+DECEL*3*dt)
  else
    if acc then spd=spd+ACCEL*dt*((boostT>0) and 2.2 or 1)
    elseif brk and steer==0 then spd=spd+BRAKEA*dt
    else spd=spd+DECEL*dt end
    if brk and steer~=0 and sp>0.35 then spd=spd+BRAKEA*0.12*dt end
  end
  if abs(px_)>1.02 and spd>OFFLIM then spd=spd+OFFDEC*dt end
  spd=clamp(spd,0,cap)
  sp=spd/MAXV
  -- steering with slip
  local isdrift=(brk and steer~=0 and sp>0.4 and crashT<=0)
  local grip=tk.grip
  local rate=2.5*(0.4+0.6*sp)
  if isdrift then grip=grip*0.55 rate=rate*1.4 end
  lv=lv+((steer*rate)-lv)*grip
  if crashT>0 then lv=lv*0.9 end
  px_=px_+lv*dt
  px_=px_-s.curve*sp*sp*0.6*dt
  px_=clamp(px_,-2.4,2.4)
  -- drift charge / mini turbo
  if isdrift then drift=drift+1
    if drift%3==0 then spawn_spray(2,-sgn(lv)*1.2,8) end
  else
    if drift>45 and crashT<=0 then boostT=40+min(drift,150)//3 snd(4) addmsg("TURBO!",40) shk=3 end
    drift=0
  end
  -- advance
  local old=pos
  pos=pos+spd*dt
  dist=dist+spd*dt
  if pos>=TL then pos=pos-TL end
  -- off-road spray
  if abs(px_)>1.02 and spd>OFFLIM*0.5 and frames()%3==0 then spawn_spray(2,sgn(px_)*-1,9) end
  -- boost pad
  if s.boost and spd>MAXV*0.15 and boostT<20 then boostT=50 snd(3) shk=2 end
  -- obstacles / scenery collisions
  if iframes>0 then iframes=iframes-1 end
  if crashT<=0 and iframes<=0 then
    for _,e in ipairs(s.spr) do
      local k=e.k
      local hw,hit=0,false
      if k=="rock" then hw=0.22 hit=true
      elseif k=="pine" or k=="pine2" or k=="crystal" or k=="lamp" or k=="snowman" then hw=0.28 hit=(abs(e.off)>=1.1) and abs(px_)>0.9
      elseif k=="sign" then hw=0.15 hit=abs(px_)>1.1 end
      if hit and abs(px_-e.off)<hw+0.12 then
        crash(e.off)
        break
      end
    end
  end
  -- slipstream
  draft=max(0,draft-1)
  for i=1,#cars do local c=cars[i]
    local dz=(c.z-(pos+PZ)+TL*1.5)%TL-TL*0.5
    if dz>SEGL*0.8 and dz<SEGL*6 and abs(c.x-px_)<0.3 and spd>MAXV*0.6 then
      if draft<20 then draft=draft+3 end
    end
    -- car collision
    if dz>-SEGL*0.7 and dz<SEGL*0.7 and abs(c.x-px_)<0.25 and crashT<=0 and c.bump<=0 then
      bump_car(c,dz)
    end
  end
end

function crash(off)
  iframes=75 crashT=30 spd=spd*0.35 lv=-sgn(off-px_)*1.5 spin=0 shk=8 boostT=0 drift=0
  snd(7)
  for i=1,16 do if #PART<120 then PART[#PART+1]={x=64+rnd(20)-10,y=100+rnd(12),vx=rnd(4)-2,vy=-rnd(3),l=20+rndi(0,12),c=({9,8,15,10})[rndi(4)]} end end
end
function bump_car(c,dz)
  c.bump=30
  local rel=spd-c.spd
  if rel>0 then spd=max(c.spd*0.9,spd*0.78) c.spd=c.spd+rel*0.12 end
  local push=(px_>=c.x) and 1 or -1
  lv=lv+push*1.2 c.x=clamp(c.x-push*0.1,-0.95,0.95)
  shk=4 snd(6)
  for i=1,8 do if #PART<120 then PART[#PART+1]={x=64+push*10,y=106+rnd(6),vx=push*rnd(2),vy=-rnd(2),l=12,c=({10,11,9})[rndi(3)]} end end
end

function race_events()
  -- lap & checkpoint logic using total distance
  local L=flr(dist/TL)+1
  if L>lap and L<=LAPS then
    local lt=racet-lapstart
    if lt<bestlap then bestlap=lt end
    lapstart=racet lap=L
    timeleft=timeleft+tk.cp1 snd(5) addmsg("LAP "..lap.."!  +"..tk.cp1.."s",100)
  end
  local frac=(dist%TL)/TL
  if frac>0.5 and not cpdone[lap] and lap<=LAPS then
    cpdone[lap]=true timeleft=timeleft+tk.cp2 snd(5) addmsg("CHECKPOINT +"..tk.cp2.."s",80)
  end
  if dist>=TL*LAPS then finish_race() end
end

function finish_race()
  state="finish" st=0
  local lt=racet-lapstart
  if lt<bestlap then bestlap=lt end
  finrank=finishers+1
  calc_rank()
  -- count unfinished cars that are ahead: none (they have not crossed) -> rank = finishers+1
  fin_time=racet
  local ti=sel
  local bt=dget(ti-1) local bl=dget(3+ti-1)
  newrec=false newlap=false
  if finrank<=6 then
    if bt==0 or fin_time<bt then dset(ti-1,fin_time) newrec=true end
    if bl==0 or bestlap<bl then dset(3+ti-1,bestlap) newlap=true end
  end
  music(M_WIN)  mus_start,mus_stop,mus_loop=M_WIN,M_WIN_END,false
  snd(5)
end

lapstart=0

-- ===== update =====
function sec2frames() return 60 end

function init()
  bake_all()
  build_track(sel)
  mus_loop=true mus_start,mus_stop=M_TITLE,M_TITLE_END
  music(M_TITLE)
end

function music_poll()
  if mus_stop and musicpos()==mus_stop then
    if mus_loop then music(mus_start) else music(-1) mus_stop=nil end
  end
end
function play_track_music()
  local m={{M_T1,M_T1_END},{M_T2,M_T2_END},{M_T3,M_T3_END}}
  mus_start,mus_stop=m[sel][1],m[sel][2] mus_loop=true music(mus_start)
end

eng=-1
function engine_update(on)
  if not on then if eng>=0 then sfx(-1,3) eng=-1 end return end
  local lv_=flr(clamp(spd/MAXV,0,1.2)*7.99)
  if boostT>0 then lv_=min(7,lv_+1) end
  if lv_~=eng then eng=lv_ sfx(40+lv_,3) end
end

function update()
  st=st+1
  music_poll()
  if shk>0 then shk=shk-1 end
  if msgT>0 then msgT=msgT-1 end
  for i=#PART,1,-1 do local q=PART[i] q.x=q.x+q.vx q.y=q.y+q.vy q.vy=q.vy+0.15 q.l=q.l-1 if q.l<=0 then PART[i]=PART[#PART] PART[#PART]=nil end end
  if state=="title" then
    -- attract: auto driving
    spd=MAXV*0.7 pos=(pos+spd/60)%TL
    local s=segat(pos+PZ)
    px_=sin(st*0.02)*0.5
    bgx=bgx-s.curve*0.7*(spd/MAXV)
    if btnp(LEFT) then sel=(sel+1)%3+1 sel=((sel-2)%3)+1 snd(8) build_track(sel) end
    if btnp(RIGHT) then sel=sel%3+1 snd(8) build_track(sel) end
    if btnp(BTN_A) or btnp(START) then snd(9) new_race() end
  elseif state=="countdown" then
    engine_update(false)
    if st==1 then play_track_music() end
    if st==60 or st==120 then snd(10) elseif st==180 then snd(11) addmsg("GO!",50) state="race" st=0 lapstart=0 end
    bgx=bgx
    update_cars_idle()
  elseif state=="race" then
    if btnp(START) then state="pause" music(-1) engine_update(false) return end
    racet=racet+1/60
    timeleft=timeleft-1/60
    player_update(false)
    update_cars()
    calc_rank()
    local s=segat(pos+PZ)
    bgx=bgx-s.curve*0.9*(spd/MAXV)
    race_events()
    engine_update(true)
    if timeleft<=0 then timeleft=0 state="timeup" st=0 engine_update(false) music(-1) mus_start,mus_stop,mus_loop=M_LOSE,M_LOSE_END,false music(M_LOSE) snd(12) end
  elseif state=="pause" then
    if btnp(START) then state="race" play_track_music() end
    if btnp(BTN_B) then state="title" st=0 build_track(sel) mus_loop=true mus_start,mus_stop=M_TITLE,M_TITLE_END music(M_TITLE) end
  elseif state=="finish" then
    player_update(true) spd=max(spd*0.995,MAXV*0.35)
    update_cars()
    local s=segat(pos+PZ) bgx=bgx-s.curve*0.9*(spd/MAXV)
    engine_update(st<30)
    if st>150 and (btnp(BTN_A) or btnp(START)) then snd(9) state="title" st=0 build_track(sel) mus_loop=true mus_start,mus_stop=M_TITLE,M_TITLE_END music(M_TITLE) end
    if st>150 and btnp(BTN_B) then new_race() end
  elseif state=="timeup" then
    update_cars()
    spd=max(0,spd-ACCEL*0.5/60) pos=(pos+spd/60)%TL
    if st>90 and (btnp(BTN_A) or btnp(START)) then new_race() end
    if st>90 and btnp(BTN_B) then state="title" st=0 build_track(sel) mus_loop=true mus_start,mus_stop=M_TITLE,M_TITLE_END music(M_TITLE) end
  end
end
function update_cars_idle() end

-- ===== baking: mountain strips + logo words =====
GL={
 F={"#####","#....","#....","####.","#....","#....","#...."},
 L={"#....","#....","#....","#....","#....","#....","#####"},
 O={".###.","#...#","#...#","#...#","#...#","#...#",".###."},
 E={"#####","#....","#....","####.","#....","#....","#####"},
 H={"#...#","#...#","#...#","#####","#...#","#...#","#...#"},
 P={"####.","#...#","#...#","####.","#....","#....","#...."},
 R={"####.","#...#","#...#","####.","#.#..","#..#.","#...#"},
 S={".####","#....","#....",".###.","....#","....#","####."},
 N={"#...#","##..#","##..#","#.#.#","#..##","#..##","#...#"},
 W={"#...#","#...#","#...#","#.#.#","#.#.#","##.##","#...#"},
 D={"####.","#...#","#...#","#...#","#...#","#...#","####."},
 I={"#####","..#..","..#..","..#..","..#..","..#..","#####"},
 T={"#####","..#..","..#..","..#..","..#..","..#..","..#.."},
 G={".####","#....","#....","#.###","#...#","#...#",".###."},
 ["1"]={"..#..",".##..","..#..","..#..","..#..","..#..",".###."},
 ["2"]={".###.","#...#","....#","...#.","..#..",".#...","#####"},
 ["3"]={".###.","#...#","....#","..##.","....#","#...#",".###."},
 ["4"]={"...#.","..##.",".#.#.","#..#.","#####","...#.","...#."},
 ["5"]={"#####","#....","####.","....#","....#","#...#",".###."},
 ["6"]={".###.","#....","####.","#...#","#...#","#...#",".###."},
}
function bake(s,sx,sy,sc)
  local Wd=#s*6*sc-sc+8 local Ht=7*sc+8
  local function on(x,y)
    x=x-4 y=y-4
    if x<0 or y<0 then return false end
    local gx,gy=x//sc,y//sc
    if gy>6 then return false end
    local g=GL[s:sub(gx//6+1,gx//6+1)]
    local cx=gx%6
    return g~=nil and cx<5 and g[gy+1]:sub(cx+1,cx+1)=="#"
  end
  for y=0,Ht-1 do for x=0,Wd-1 do
    local c=0
    if on(x,y) then c=((y-4)//sc>=4) and 8 or 9
    elseif on(x-1,y) or on(x+1,y) or on(x,y-1) or on(x,y+1) then c=6
    elseif on(x-2,y-2) or on(x-1,y-1) or on(x-2,y-1) or on(x-1,y-2) then c=1 end
    if c~=0 then sset(sx+x,sy+y,c) end
  end end
  return Wd,Ht
end
function drawlogo(s,x,y,sc,c)
  for i=1,#s do
    local g=GL[s:sub(i,i)]
    if g then
      for r=1,7 do
        local row=g[r] local x0=nil
        for cx=0,5 do
          local on=(cx<5) and row:sub(cx+1,cx+1)=="#"
          if on and not x0 then x0=cx elseif (not on) and x0 then rectf(x+(i-1)*6*sc+x0*sc,y+(r-1)*sc,(cx-x0)*sc,sc,c) x0=nil end
        end
      end
    end
  end
end
function logow(s,sc) return #s*6*sc-sc end
function bake_all()
  -- far mountains (128x20 at y=64) and near hills (128x14 at y=84); periodic so they tile
  local function hf(x) local a=x*6.2832/128 return 8+4.5*sin(a*2+0.5)+3.5*sin(a*5+1.2)+2.2*sin(a*11+2) end
  for x=0,127 do
    local h=clamp(flr(hf(x)+3),3,19)
    local h2=hf((x+1)%128)
    local lit=(h2>hf(x))
    for y=20-h,19 do
      local c=lit and 15 or 13
      if y<20-h+3 and h>11 then c=9 end
      sset(x,64+y,c)
    end
  end
  local function nf(x) local a=x*6.2832/128 return 5+2.6*sin(a*3+1)+2*sin(a*8+0.3)+1.2*sin(a*13) end
  for x=0,127 do
    local h=clamp(flr(nf(x)+2),2,13)
    for y=14-h,13 do sset(x,84+y,(y==14-h) and 9 or ((y<14-h+3) and 8 or 7)) end
  end
  LW1,LH1=bake("SNOWDRIFT",0,98,2)
  LW2,LH2=bake("GP",84,35,2)
end

-- ===== sprite table: {sx,sy,sw,sh, worldW, worldH} =====
SPR={
 pine={0,0,16,24,520,780}, pine2={16,0,16,24,520,780}, sign={32,0,16,16,300,300}, snowman={48,0,16,16,330,330},
 rock={64,0,16,12,320,240}, bank={80,0,24,10,820,270}, lamp={104,0,8,24,150,760}, crystal={112,0,16,24,440,780},
}

-- ===== drawing =====
PRJ={}
function draw_bg(th)
  local t=th
  -- sky
  local bh=HZ/#t.sky
  for k=1,#t.sky do rectf(0,(k-1)*bh,128,bh+1,t.sky[k]) end
  local tm=time()
  if tk.th==1 then
    circf(98+bgx*0.02%1,18,8,10) circf(98,18,6,9)
    for i=0,2 do
      local cx=((i*50+bgx*0.12)%190)-30
      local cy=10+i*8
      circf(cx,cy,5,9) circf(cx+6,cy+1,4,9) circf(cx-6,cy+2,3,9) rectf(cx-8,cy+3,18,2,8)
    end
  elseif tk.th==2 then
    for i=1,22 do
      local sx_,sy_=(i*47+bgx*0.05)%128,(i*29)%(HZ-10)
      if (flr(tm*2+i)%6)~=0 then px(sx_,sy_,(i%3==0) and 8 or 9) end
    end
    circf(26,16,6,9) circf(28,15,5,1)
    for x=0,127,3 do
      local wx=x-bgx*0.1
      local y1=10+sin(wx*0.05+tm*0.6)*7+sin(wx*0.12+tm*0.3)*3
      local h=14+sin(wx*0.07+tm*0.5)*5
      rectf(x,y1-3,3,3,2)
      rectf(x,y1,3,h*0.55,3)
      rectf(x,y1+h*0.55,3,h*0.3,4)
      rectf(x,y1+h*0.85,3,2,5)
    end
  else
    -- ice tunnel: dark cave, glowing exit where the road ends, hanging icicles
    local gx=64
    local P=PRJ[DRAWN-3]
    if P and P.ok then gx=clamp(P.sx1,12,116) end
    circf(gx,HZ,24,1) circf(gx,HZ,17,6) circf(gx,HZ,12,7) circf(gx,HZ,8,8) circf(gx,HZ,4,9)
    local o=bgx*0.6
    local k0=flr(o/4)
    for i=0,32 do
      local id=i+k0
      local x=i*4-(o%4)
      local h=4+((id*7)%9)+(id%3)*2
      rectf(x,0,4,h,6) rectf(x,0,1,h,7) rectf(x+1,h,2,2+(id%2)*3,7) rectf(x+1,h+2,1,1+(id%2)*2,8)
    end
  end
  -- far mountains + hills (parallax)
  if tk.th~=3 then
    pal(15,t.far[1]) pal(13,t.far[2]) pal(9,t.far[3])
    local ox=(bgx*0.22)%128
    sspr(0,64,128,20,ox,HZ-19) sspr(0,64,128,20,ox-128,HZ-19)
    pal()
    pal(8,t.near[1]) pal(7,t.near[2]) pal(9,t.near[3])
    ox=(bgx*0.5)%128
    sspr(0,84,128,14,ox,HZ-12) sspr(0,84,128,14,ox-128,HZ-12)
    pal()
  end
  rectf(0,HZ+1,128,128-HZ-1,t.ground[1])
end

function draw_road(th)
  local base=S[flr(pos/SEGL)%N+1]
  local bp=(pos%SEGL)/SEGL
  local pseg=segat(pos+PZ)
  local pp=((pos+PZ)%SEGL)/SEGL
  local py=pseg.y1+(pseg.y2-pseg.y1)*pp
  local camy=py+CAMH
  local camx=px_*ROADW
  local x=0 local dx=-(base.curve*bp)*CURVK
  local maxy=128
  local sk=0
  for n=0,DRAWN-1 do
    local idx=(base.i-1+n)%N+1
    local s=S[idx]
    local looped=(base.i+n)>N
    local z1=(s.i-1)*SEGL-pos+(looped and TL or 0)
    local z2=z1+SEGL
    local P=PRJ[n+1]
    if not P then P={} PRJ[n+1]=P end
    P.idx=idx P.clip=maxy P.ok=false
    if z1>30 then
      local sc1,sc2=CAMD/z1,CAMD/z2
      local sx1=64-sc1*(camx-x)*64
      local sx2=64-sc2*(camx-x-dx)*64
      local sy1=HZ-sc1*(s.y1-camy)*64
      local sy2=HZ-sc2*(s.y2-camy)*64
      local w1=sc1*ROADW*64 local w2=sc2*ROADW*64
      P.ok=true P.sc1=sc1 P.sx1=sx1 P.sy1=sy1 P.sc2=sc2 P.sx2=sx2 P.sy2=sy2
      if sy2<sy1 and sy2<maxy then
        local ya=max(flr(sy2),HZ-10)
        if ya<0 then ya=0 end
        local yb=min(flr(sy1),maxy)
        if yb>ya then
          local alt=s.alt
          rectf(0,ya,128,yb-ya,th.ground[alt+1])
          local rumc=th.rumble[alt+1]
          local roadc=(alt==0) and th.road[1] or th.road2[1]
          if s.boost then roadc=(alt==0) and 10 or 11 end
          if s.finish then roadc=9 end
          local lane=(alt==0) and not s.finish
          local span=sy1-sy2
          for y=ya,yb-1 do
            local t=(y+0.5-sy2)/span
            local cx=sx2+(sx1-sx2)*t
            local w=w2+(w1-w2)*t
            if w<2.2 then
              rectf(cx-w,y,2*w,1,roadc)
            else
              local rw=w*1.13
              rectf(cx-rw,y,2*rw,1,rumc)
              rectf(cx-w,y,2*w,1,roadc)
              if lane then local lw=max(0.6,w*0.025) rectf(cx-lw,y,2*lw,1,th.lane) end
              if s.finish then
                local o=((y//3)%2==0) and 0 or 0.5
                rectf(cx-w+w*o,y,w*0.5,1,0) rectf(cx+w*o-w*0.0,y,w*0.5,1,0)
              end
            end
          end
        end
        maxy=min(maxy,flr(sy2))
      end
    end
  end
  return base
end

function draw_banner(P,s,th)
  local sc=P.sc1
  local hw=ROADW*1.18*sc*64
  local top=P.sy1-950*sc*64
  if hw>170 then return end
  local pw=max(1,110*sc*64)
  local bh=max(2,230*sc*64)
  local cx=P.sx1
  local c1,c2=9,12
  if s.gantry==2 then c1,c2=10,11 end
  rectf(cx-hw,top,pw,P.sy1-top,15) rectf(cx+hw-pw,top,pw,P.sy1-top,15)
  rectf(cx-hw,top,2*hw,bh,c1)
  local n=6
  for i=0,n-1 do if i%2==0 then rectf(cx-hw+i*(2*hw/n),top,2*hw/n,bh,c2) end end
end
function draw_arch(P,s,th)
  local sc=P.sc1
  local hw=ROADW*1.32*sc*64
  local top=P.sy1-1050*sc*64
  if hw>170 then return end
  local pw=max(1,95*sc*64)
  local cx=P.sx1
  local c=(s.i%2==0) and 8 or 7
  rectf(cx-hw,top,pw,P.sy1-top,c) rectf(cx+hw-pw,top,pw,P.sy1-top,c)
  rectf(cx-hw,top,2*hw,pw,c)
  if pw>=2 then
    rectf(cx-hw,top,pw*0.5,P.sy1-top,9) rectf(cx-hw,top,2*hw,pw*0.5,9)
    rectf(cx-hw+pw,top+pw,2*hw-2*pw,max(1,pw*0.4),3)
    rectf(cx-hw,top+pw*3,pw,pw*1.2,10) rectf(cx+hw-pw,top+pw*3,pw,pw*1.2,10)
  end
end
function draw_sprite(e,P,th)
  local d=SPR[e.k]
  local sc=P.sc1
  local dw=d[5]*sc*64 local dh=d[6]*sc*64
  if dw<1 or dw>110 then return end
  local cx=P.sx1+sc*e.off*ROADW*64
  local dy=P.sy1-dh
  if cx+dw/2<0 or cx-dw/2>128 then return end
  local flip=false
  if e.k=="sign" then flip=e.off<0 end
  local pp=false
  if (e.k=="pine" or e.k=="pine2") and th.treepal~=4 then pal(4,th.treepal) pp=true end
  sspr(d[1],d[2],d[3],d[4],cx-dw/2,dy,dw,dh,flip)
  if pp then pal() end
end
function draw_car(c,P,th)
  local pc=(c.z%SEGL)/SEGL
  local sc=P.sc1+(P.sc2-P.sc1)*pc
  local sx=P.sx1+(P.sx2-P.sx1)*pc
  local sy=P.sy1+(P.sy2-P.sy1)*pc
  local dw=340*sc*64 local dh=300*sc*64
  if dw<1 or dw>100 then return end
  local cx=sx+sc*c.x*ROADW*64
  pal(12,c.col)
  sspr(48,24,16,14,cx-dw/2,sy-dh,dw,dh,c.x<c.lane-0.05)
  pal()
end

function draw_scene(withcars)
  local th=TH[tk.th]
  draw_bg(th)
  draw_road(th)
  for n=DRAWN,1,-1 do
    local P=PRJ[n]
    if P and P.ok then
      local s=S[P.idx]
      clip(0,0,128,P.clip)
      if s.gantry then draw_banner(P,s,th) end
      if s.arch then draw_arch(P,s,th) end
      if withcars then
        for _,c in ipairs(s.cars) do draw_car(c,P,th) end
      end
      for _,e in ipairs(s.spr) do draw_sprite(e,P,th) end
    end
  end
  clip()
end

function draw_player()
  local x=52 local y=97
  if spd>MAXV*0.2 and frames()%6<3 then y=y+1 end
  local fx=false local f=0
  if steer~=0 or abs(lv)>0.7 then f=24 end
  if steer<0 or lv<-0.7 then fx=true end
  if crashT>0 then fx=(flr(spin)%2==0) f=24 if frames()%4<2 then y=y-2 end end
  if crashT>0 and frames()%6<2 then return end
  sspr(f,24,24,16,x,y,24,16,fx)
end

function draw_hud()
  local th=TH[tk.th]
  tx_("LAP "..min(lap,LAPS).."/"..LAPS,2,2,9)
  local tl=flr(timeleft+0.99)
  local tc=(timeleft<10 and frames()%30<15) and 12 or 10
  local tstr=tostring(tl)
  tx_(tstr,64-textw(tstr)//2,2,tc)
  tx_("POS "..rank.."/6",94,2,9)
  tx_(fmt(racet-lapstart),2,10,8)
  -- speed
  local kmh=flr(spd/MAXV*210)
  tx_(kmh.." KM/H",2,116,9)
  local sp=clamp(spd/(MAXV*1.28),0,1)
  rectf(2,122,48,4,1)
  local bc=(sp<0.5) and 5 or ((sp<0.8) and 10 or 12)
  if boostT>0 then bc=(frames()%4<2) and 11 or 10 end
  rectf(3,123,flr(46*sp),2,bc)
  -- progress bar with dots
  rectf(60,124,64,1,6)
  rectf(60,122,1,5,6) rectf(123,122,1,5,6)
  for i=1,#cars do local c=cars[i] local f=clamp(c.dist/(TL*LAPS),0,1) rectf(60+f*62,122,2,3,c.col) end
  local f=clamp(dist/(TL*LAPS),0,1) rectf(59+f*62,120,4,6,9) rectf(60+f*62,121,2,4,12)
  if msgs and msgT>0 then ctext(msgs,28,10) end
end

function panel(x,y,w,h)
  rectf(x,y,w,h,1) rect(x,y,w,h,8) rect(x+1,y+1,w-2,h-2,6)
end
function ordinal(n) return ({"1ST","2ND","3RD","4TH","5TH","6TH"})[n] or (n.."TH") end

function draw()
  local sx,sy=0,0
  if shk>0 then camera(rndi(-1,1)*(shk>4 and 2 or 1),rndi(-1,1)) end
  if state=="title" then
    draw_scene(false)
    camera()
    -- logo plate
    rectf(0,0,128,50,1) rect(0,49,128,1,6)
    sspr(0,98,LW1,LH1,7,2)
    sspr(84,35,LW2,LH2,7,25)
    tx_("SLED RACING FOR",42,27,8) tx_("PENGUINS WITH",42,34,8) tx_("ATTITUDE!",42,41,10)
    -- track card
    for i=1,3 do rectf(50+i*8,73,6,2,(i==sel) and 10 or 6) end
    panel(6,79,116,48)
    local nm=TRACKS[sel].name
    tx_("\132",12,84,8) tx_("\133",112,84,8)
    ctext(nm,84,10)
    ctext(TRACKS[sel].sub.." / "..TH[TRACKS[sel].th].name,92,({5,10,12})[sel])
    local bt=dget(sel-1) local bl=dget(3+sel-1)
    tx_("BEST "..fmt(bt),20,101,9)
    tx_("LAP  "..fmt(bl),20,108,8)
    if (st//45)%2==0 then ctext("PRESS Z TO RACE",117,10) else ctext("\132\133 TRACK  Z GAS  X BRAKE",117,15) end
    camera()
    return
  end
  draw_scene(true)
  camera()
  -- particles
  for i=1,#PART do local q=PART[i] rectf(q.x,q.y,2,2,q.c) end
  if state~="countdown" or true then draw_player() end
  -- boost flames
  if boostT>0 then
    for i=1,2 do rectf(58+rnd(12),112+rnd(4),2,2+rnd(3),(rnd()<0.5) and 10 or 11) end
  end
  if draft>8 and spd>MAXV*0.6 then
    for i=1,3 do local lx=rnd(128) rectf(lx,30+rnd(60),1,6+rnd(8),9) end
  end
  draw_hud()
  if state=="countdown" then
    local k=st//60
    if k<3 then
      local s=tostring(3-k)
      local wd=logow(s,5)
      drawlogo(s,64-wd//2+2,30+2,5,1)
      drawlogo(s,64-wd//2,30,5,(k==0) and 12 or ((k==1) and 10 or 5))
    end
    for i=1,3 do circf(50+i*14-14,20,4,(st>=i*60-60 and st<180 and i<=k+1) and ((k==2) and 5 or 12) or 1) end
  elseif state=="pause" then
    panel(26,44,76,40) ctext("PAUSED",50,10) ctext("START: RESUME",62,9) ctext("X: QUIT TO MENU",71,8)
  elseif state=="timeup" then
    panel(18,36,92,58) ctext("TIME UP!",44,12) ctext("YOU RAN OUT OF TIME",56,9)
    ctext("POS "..rank.."/6",66,8)
    if st>90 then ctext("Z: RETRY   X: MENU",80,10) end
  elseif state=="finish" then
    if st>40 then
      panel(10,22,108,88)
      ctext("FINISH!",27,10)
      local o=ordinal(finrank)
      local wd=logow(o,3)
      drawlogo(o,64-wd//2+1,38+1,3,1)
      drawlogo(o,64-wd//2,38,3,(finrank<=3) and 10 or 9)
      ctext("TIME "..fmt(fin_time),63,9)
      ctext("BEST LAP "..fmt(bestlap),71,8)
      if newrec then ctext("NEW TRACK RECORD!",80,12) elseif newlap then ctext("NEW BEST LAP!",80,12) else ctext("RECORD "..fmt(dget(sel-1)),80,7) end
      if st>150 and (st//30)%2==0 then ctext("Z: MENU    X: RETRY",94,9) end
    end
  end
end
`;
//LUA-END

export function buildRacer() {
  const b = new CartBuilder({ title: 'Snowdrift GP', author: 'Penguin Suite', description: 'Pseudo-3D sled racing over hills and curves.' });
  art(b);
  sounds(b);
  b.code(music(b) + LUA);
  return b.build();
}
