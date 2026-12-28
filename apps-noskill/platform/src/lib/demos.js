// Built-in demo levels, authored with a small builder. All content original.
import { T } from './defs.js';
import { createLevel, addEnt } from './level.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const BLOCKCH = { '?': T.BONUS, '!': T.POWER, B: T.BRICK, '#': T.STONE, '-': T.ONEWAY, '~': T.CRUMBLE, i: T.ICE, g: T.GROUND, u: T.USED };

class B {
  constructor(o) {
    this.o = o; this.W = o.w; this.H = o.h;
    this.lv = createLevel({ ...o, blank: false });
    this.rand = rng(o.seed || 7);
    this.signs = [];
  }
  set(x, y, id, layer = 'main') { if (x >= 0 && y >= 0 && x < this.W && y < this.H) this.lv.layers[layer][y * this.W + x] = id; }
  get(x, y, layer = 'main') { return (x < 0 || y < 0 || x >= this.W || y >= this.H) ? 0 : this.lv.layers[layer][y * this.W + x]; }
  fill(x0, y0, x1, y1, id, layer = 'main') { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, id, layer); }
  ground(x0, x1, top, id = T.GROUND) { this.fill(x0, top, x1, this.H - 1, id); }
  row(x0, x1, y, id) { this.fill(x0, y, x1, y, id); }
  blocks(x, y, str) { [...str].forEach((c, i) => { if (c !== ' ') this.set(x + i, y, BLOCKCH[c] || 0); }); }
  e(type, x, y, props) { return addEnt(this.lv, type, x, y, props); }
  coins(x, y, n, dx = 1, dy = 0) { for (let i = 0; i < n; i++) this.e('coin', x + i * dx, y + i * dy); }
  arc(x0, y, n, h) { for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); this.e('coin', x0 + i, y - Math.round(h * 4 * t * (1 - t))); } }
  sign(x, y, text) { this.e('sign', x, y, { text }); }
  free(x, y) { return !this.lv.ents.some((e) => e.x === x && (e.y === y || e.y === y + 1)); }
  decorate() {
    const { theme } = this.o, r = this.rand, H = this.H, W = this.W;
    const DL = this.o.wall ? 'main' : 'bg'; // with a back wall, decor lives on the main layer so the wall shows behind it
    const solidTop = (x, y) => (this.get(x, y) === T.GROUND || this.get(x, y) === T.STONE) && !this.get(x, y - 1);
    let lastTree = -10;
    const entAt = (x, y) => this.lv.ents.some((e) => (e.x === x && (e.y === y || e.y - 1 === y)));
    for (let x = 1; x < W - 1; x++) {
      for (let y = 1; y < H; y++) {
        if (!solidTop(x, y) || this.get(x, y) !== T.GROUND) continue;
        if (entAt(x, y - 1) || this.get(x, y - 1, DL)) continue;
        const q = r();
        if (theme === 'forest') {
          if (q < 0.07 && x - lastTree > 5 && x < W - 8) {
            const ht = 2 + Math.floor(r() * 2);
            let clear = true;
            for (let k = 1; k <= ht + 2 && clear; k++) if (this.get(x, y - k) || this.get(x - 1, y - k) || this.get(x + 1, y - k)) clear = false;
            if (clear) {
              for (let k = 1; k <= ht; k++) this.set(x, y - k, T.TRUNK, DL);
              for (let dx = -1; dx <= 1; dx++) { this.set(x + dx, y - ht - 1, T.CANOPY, DL); this.set(x + dx, y - ht - 2, T.CANOPY, DL); }
              lastTree = x; continue;
            }
          }
          this.set(x, y - 1, q < 0.25 ? T.TUFT : q < 0.34 ? T.FLOWER : q < 0.40 ? T.BUSH : q < 0.44 ? T.MUSHROOM : 0, DL);
        } else if (theme === 'ice') {
          if (q < 0.04 && x - lastTree > 8 && x < W - 8) {
            const ht = 2;
            let clear = true;
            for (let k = 1; k <= ht + 2 && clear; k++) if (this.get(x, y - k) || this.get(x - 1, y - k) || this.get(x + 1, y - k)) clear = false;
            if (clear) {
              for (let k = 1; k <= ht; k++) this.set(x, y - k, T.TRUNK, DL);
              for (let dx = -1; dx <= 1; dx++) { this.set(x + dx, y - ht - 1, T.CANOPY, DL); this.set(x + dx, y - ht - 2, T.CANOPY, DL); }
              lastTree = x; continue;
            }
          }
          this.set(x, y - 1, q < 0.18 ? T.TUFT : q < 0.23 ? T.ROCK : q < 0.27 ? T.CRYSTAL : q < 0.29 ? T.LAMP : 0, DL);
        } else if (theme === 'cave') {
          this.set(x, y - 1, q < 0.15 ? T.CRYSTAL : q < 0.22 ? T.ROCK : q < 0.28 ? T.MUSHROOM : q < 0.31 ? T.TORCH : 0, DL);
        } else {
          this.set(x, y - 1, q < 0.14 ? T.ROCK : q < 0.2 ? T.TUFT : q < 0.23 ? T.TORCH : 0, DL);
        }
      }
      // hanging decor under ceilings
      if (theme === 'cave' || theme === 'volcano' || theme === 'ice') {
        for (let y = 0; y < H - 1; y++) {
          const t = this.get(x, y);
          if ((t === T.STONE || t === T.GROUND) && !this.get(x, y + 1) && !this.get(x, y + 1, DL) && !entAt(x, y + 1) && !entAt(x, y + 2)) {
            const q = r();
            if (theme === 'volcano') { if (q < 0.05) { this.set(x, y + 1, T.CHAIN, DL); if (r() < 0.6) this.set(x, y + 2, T.CHAIN, DL); } }
            else if (q < 0.16) this.set(x, y + 1, T.ICICLE, DL);
          }
        }
      }
    }
  }
  done() {
    this.decorate();
    if (this.o.wall) {
      const solid = (id) => id && id !== T.ONEWAY && id < 12;
      for (let y = this.o.wall[0]; y < Math.min(this.H, this.o.wall[1]); y++) for (let x = 0; x < this.W; x++) if (!solid(this.get(x, y)) && !this.get(x, y, 'bg')) this.set(x, y, T.WALL, 'bg');
    }
    return this.lv;
  }
}

// ======================================================================
function level1() {
  const b = new B({ name: 'First Waddle', author: 'Penguin Studio', theme: 'ice', w: 100, h: 18, music: 'frost', timeLimit: 0, seed: 11 });
  const F = 15;
  b.ground(0, 31, F);
  b.e('start', 3, F - 1);
  b.sign(6, F - 1, 'Move with the arrow keys or A / D. Press Space or Z to jump — hold it for a higher hop!');
  b.coins(10, 12, 5);
  b.blocks(18, 11, '?B?B?'); b.coins(18, 9, 5);
  b.e('crab', 25, F - 1);
  b.blocks(29, 11, '!');
  // first pit
  b.arc(31, 13, 5, 2);
  b.ground(35, 70, F);
  b.sign(37, F - 1, 'Hold X or Shift to run — you jump much farther. Stomp crabs by landing on them!');
  b.fill(41, 14, 41, 14, T.GROUND); b.fill(42, 13, 42, 14, T.GROUND); b.fill(43, 12, 52, 14, T.GROUND); b.fill(53, 13, 53, 14, T.GROUND); b.fill(54, 14, 54, 14, T.GROUND);
  b.coins(44, 10, 8);
  b.e('crab', 46, 11); b.e('crab', 50, 11, { dir: -1 });
  b.e('spring', 57, 14);
  b.row(55, 60, 9, T.ONEWAY); b.coins(55, 8, 6); b.e('gem', 58, 7);
  b.sign(61, F - 1, 'Springs launch you skyward. Hold jump for extra height!');
  b.e('checkpoint', 65, 14);
  b.sign(68, F - 1, 'Ride the glide platform across the gap.');
  b.e('platform', 71, 14, { width: 3, axis: 'h', range: 5, speed: 40 });
  b.coins(72, 11, 6);
  b.ground(80, 99, F);
  b.blocks(83, 11, '?!?'); b.e('crab', 88, F - 1); b.e('crab', 90, F - 1, { dir: -1 });
  b.e('fish', 86, 9);
  b.e('goal', 94, F - 1);
  return b.done();
}

function level2() {
  const b = new B({ name: 'Pine Hollow Trail', author: 'Penguin Studio', theme: 'forest', w: 128, h: 22, music: 'pines', timeLimit: 0, seed: 21 });
  const F = 18;
  b.ground(0, 24, F);
  b.e('start', 3, F - 1);
  b.sign(5, F - 1, 'Find the golden key high in the treetops — it opens the door beside the igloo!');
  b.e('crab', 12, F - 1); b.e('crab', 20, F - 1, { dir: -1 });
  b.blocks(15, 14, '?!?'); b.coins(15, 12, 3);
  b.arc(24, 15, 6, 2);
  b.ground(29, 46, F);
  b.e('hopper', 34, F - 1);
  b.row(36, 38, 14, T.ONEWAY); b.coins(36, 13, 3);
  b.e('urchin', 41, F - 1);
  b.sign(43, F - 1, 'Spike Urchins are prickly: never stomp them — jump over!');
  b.e('checkpoint', 46, F - 1);
  // spike pit with planks
  b.ground(47, 60, F + 1);
  b.fill(47, F, 60, F, T.SPIKE_U);
  b.row(48, 49, 15, T.ONEWAY); b.row(52, 53, 15, T.ONEWAY); b.row(56, 57, 15, T.ONEWAY);
  b.coins(48, 13, 2); b.coins(52, 13, 2); b.coins(56, 13, 2);
  b.e('bat', 53, 11, { range: 6, amp: 1.5 });
  b.ground(61, 64, F);
  b.ground(65, 80, 16);
  b.e('hopper', 68, 15); b.e('crab', 74, 15);
  b.coins(66, 13, 4); b.e('fish', 78, 13);
  b.e('checkpoint', 79, 15);
  // cliff with ladder and canopy walkway
  b.fill(81, 8, 100, 21, T.GROUND);
  b.fill(80, 8, 80, 15, T.LADDER);
  b.sign(78, 15, 'Press Up / W near a ladder to climb. Jump to let go.');
  b.coins(84, 6, 5); b.e('bat', 90, 4, { range: 5, amp: 2 }); b.e('crab', 94, 7);
  b.e('gem', 97, 5);
  // gap with a glide platform
  b.e('platform', 101, 8, { width: 3, axis: 'h', range: 6, speed: 40 });
  b.coins(102, 5, 7);
  b.fill(108, 8, 112, 21, T.GROUND);
  b.e('key', 110, 7, { color: 'gold' });
  b.e('urchin', 108, 7);
  b.ground(113, 127, F);
  b.e('checkpoint', 116, F - 1);
  b.blocks(116, 13, '?!?');
  b.e('hopper', 119, F - 1);
  b.fill(122, 0, 122, F - 3, T.STONE);
  b.e('door', 122, F - 1, { color: 'gold' });
  b.e('goal', 124, F - 1);
  b.coins(124, 14, 3);
  return b.done();
}

function level3() {
  const b = new B({ name: 'Slippery Slopes', author: 'Penguin Studio', theme: 'ice', w: 150, h: 22, music: 'night', backdrop: 'night', timeLimit: 360, seed: 33 });
  const F = 18;
  b.ground(0, 20, F);
  b.e('start', 3, F - 1);
  b.sign(5, F - 1, 'Ice is slippery! Start slowing down early. You have 6 minutes.');
  b.e('crab', 14, F - 1);
  b.coins(8, 15, 5);
  // ice stretch
  b.row(21, 52, F, T.ICE); b.fill(21, F + 1, 52, 21, T.GROUND);
  b.e('urchin', 28, F - 1); b.e('urchin', 38, F - 1, { dir: -1 });
  b.set(32, F - 1, T.SPIKE_U); b.set(33, F - 1, T.SPIKE_U);
  b.arc(30, 14, 6, 2); b.coins(40, 14, 4);
  b.blocks(44, 14, '?!?');
  b.fill(53, F, 53, 21, T.GROUND);
  b.e('cannon', 53, F - 1, { dir: -1 });
  b.row(54, 62, F, T.CONV_R); b.fill(54, F + 1, 62, 21, T.GROUND);
  b.e('crab', 58, F - 1);
  b.row(63, 71, F, T.CONV_L); b.fill(63, F + 1, 71, 21, T.GROUND);
  b.e('urchin', 67, F - 1);
  b.coins(55, 15, 8); b.coins(64, 15, 8);
  // crumble bridge over spikes
  b.row(72, 82, F, T.CRUMBLE);
  b.fill(72, 21, 82, 21, T.GROUND); b.row(72, 82, 20, T.SPIKE_U);
  b.coins(73, 16, 10);
  // feather island and big gap
  b.ground(83, 89, F);
  b.e('checkpoint', 84, F - 1);
  b.sign(86, F - 1, 'The Wing Feather lets you jump again in mid-air. You will need it!');
  b.e('feather', 88, F - 1);
  b.ground(97, 112, F);
  b.arc(90, 14, 7, 3); b.e('gem', 93, 9);
  b.fill(97, F, 112, F, T.ICE);
  b.e('crab', 102, F - 1);
  // vertical lift
  b.e('platform', 107, 10, { width: 3, axis: 'v', range: 7, speed: 28 });
  b.ground(111, 121, 9);
  b.fill(97, F, 106, F, T.GROUND);
  b.blocks(114, 6, '?B?');
  b.e('cannon', 121, 8, { dir: -1 });
  b.e('urchin', 116, 8);
  b.coins(112, 7, 3);
  // star run
  b.ground(122, 149, F);
  b.e('star', 124, F - 1);
  b.e('crab', 128, F - 1); b.e('urchin', 131, F - 1); b.e('crab', 134, F - 1); b.e('urchin', 137, F - 1);
  b.e('bat', 140, 14, { range: 4, amp: 1 });
  b.coins(126, 15, 14);
  b.e('checkpoint', 123, F - 1);
  b.e('goal', 145, F - 1);
  return b.done();
}

function level4() {
  const b = new B({ name: 'Crystal Caverns', author: 'Penguin Studio', theme: 'cave', w: 140, h: 24, music: 'crystal', timeLimit: 420, seed: 44, wall: [3, 24] });
  const F = 20;
  b.fill(0, 0, 139, 2, T.STONE);
  b.ground(0, 40, F);
  b.e('start', 3, F - 1);
  b.sign(5, F - 1, 'Welcome to the Crystal Caverns. Ice Slammers drop when you walk beneath them — be quick!');
  b.e('bat', 12, 15, { range: 6, amp: 1.5 }); b.e('bat', 24, 14, { range: 5, amp: 2 });
  b.e('slammer', 28, 4, { range: 2 }); b.e('slammer', 35, 4, { range: 2 });
  b.coins(8, 17, 5); b.coins(26, 17, 12);
  b.fill(14, 17, 15, 17, T.STONE);
  b.e('crab', 19, F - 1);
  // lava crossing
  b.ground(41, 58, 23);
  b.fill(41, 20, 58, 22, T.LAVA);
  b.e('dropplat', 42, 19, { width: 3 }); b.e('dropplat', 47, 18, { width: 3 }); b.e('dropplat', 52, 19, { width: 3 });
  b.coins(42, 16, 3); b.coins(47, 15, 3); b.coins(52, 16, 3);
  b.e('drone', 50, 11, { speed: 28, range: 9 });
  b.ground(59, 69, F);
  b.e('checkpoint', 60, F - 1);
  b.e('hopper', 63, F - 1); b.e('urchin', 66, F - 1);
  // tower with ladder
  b.fill(71, 8, 104, 23, T.STONE);
  b.fill(70, 8, 70, 19, T.LADDER); b.fill(70, F, 70, 23, T.GROUND);
  b.sign(68, F - 1, 'Climb the ladder to the upper tunnel. The ruby key waits at its far end.');
  b.coins(72, 6, 4);
  b.e('saw', 77, 7, { axis: 'h', range: 4, speed: 45 });
  b.e('bat', 85, 5, { range: 4, amp: 1 });
  // bridge over spike pit
  b.fill(90, 8, 95, 23, 0); b.fill(90, 14, 95, 23, T.STONE); b.row(90, 95, 13, T.SPIKE_U);
  b.row(90, 95, 8, T.CRUMBLE);
  b.e('saw', 90, 7, { axis: 'h', range: 4, speed: 40 });
  b.coins(91, 6, 5);
  b.e('checkpoint', 98, 7);
  b.e('key', 101, 7, { color: 'ruby' });
  b.e('gem', 103, 7);
  // descent and final hall
  b.ground(105, 139, F);
  b.e('checkpoint', 107, F - 1);
  b.e('cannon', 111, F - 1, { dir: 1 });
  b.e('hopper', 116, F - 1); b.e('hopper', 120, F - 1);
  b.e('slammer', 124, 4, { range: 2 });
  b.blocks(114, 15, '?!?');
  b.coins(113, 12, 5); b.coins(118, 17, 8);
  b.fill(130, 3, 130, F - 3, T.STONE);
  b.e('door', 130, F - 1, { color: 'ruby' });
  b.e('goal', 133, F - 1);
  return b.done();
}

function level5() {
  const b = new B({ name: 'Ember Forge', author: 'Penguin Studio', theme: 'volcano', w: 150, h: 24, music: 'ember', timeLimit: 330, seed: 55, wall: [0, 0] });
  const F = 19;
  b.ground(0, 13, F);
  b.e('start', 3, F - 1);
  b.sign(5, F - 1, 'Lava burns instantly — hearts will not save you from a swim. Mind the clock!');
  b.coins(6, 16, 4);
  // lava lake
  b.ground(14, 45, 23);
  b.fill(14, 20, 45, 22, T.LAVA);
  b.fill(18, 17, 19, 22, T.STONE); b.fill(24, 16, 25, 22, T.STONE);
  b.e('platform', 29, 16, { width: 3, axis: 'h', range: 4, speed: 38 });
  b.fill(38, 17, 39, 22, T.STONE);
  b.ground(42, 45, F);
  b.e('checkpoint', 43, F - 1);
  b.coins(18, 15, 2); b.coins(24, 14, 2); b.coins(30, 12, 5); b.coins(38, 15, 2);
  b.e('drone', 30, 8, { speed: 26, range: 9 });
  b.e('gem', 40, 12);
  // conveyor hall
  b.row(46, 55, F, T.CONV_L); b.fill(46, F + 1, 55, 23, T.GROUND);
  b.e('crab', 49, F - 1); b.e('hopper', 53, F - 1);
  b.ground(56, 56, F);
  b.row(57, 66, F, T.CRUMBLE); b.ground(57, 66, 23); b.fill(57, 20, 66, 22, T.LAVA);
  b.coins(58, 16, 9);
  b.ground(67, 77, F);
  b.e('urchin', 71, F - 1); b.e('cannon', 77, F - 1, { dir: -1 });
  b.blocks(68, 15, '?!?');
  // tower of planks
  b.ground(78, 101, F);
  b.row(80, 83, 16, T.ONEWAY); b.row(86, 89, 13, T.ONEWAY); b.row(80, 83, 10, T.ONEWAY); b.row(86, 89, 7, T.ONEWAY);
  b.e('saw', 87, 10, { axis: 'h', range: 3, speed: 45 });
  b.e('saw', 80, 14, { axis: 'h', range: 3, speed: 40 });
  b.coins(80, 14, 4); b.coins(86, 11, 4); b.coins(80, 8, 4);
  b.e('checkpoint', 79, F - 1);
  b.row(92, 100, 7, T.CRUMBLE); b.coins(92, 5, 9);
  b.e('hourglass', 96, 4);
  b.e('bat', 94, 2, { range: 4, amp: 1 });
  b.e('spring', 101, F - 1, { power: 520 });
  // beams and slammers
  b.ground(102, 125, F);
  b.fill(108, 10, 113, 11, T.STONE); b.e('slammer', 109, 13, { range: 2 });
  b.fill(116, 10, 121, 11, T.STONE); b.e('slammer', 117, 13, { range: 2 });
  b.e('hopper', 105, F - 1); b.e('hopper', 124, F - 1);
  b.e('checkpoint', 103, F - 1);
  b.e('feather', 125, F - 1);
  b.coins(104, 16, 6);
  // final lava jump
  b.ground(126, 133, F);
  b.ground(134, 141, 23); b.fill(134, 20, 141, 22, T.LAVA);
  b.e('platform', 134, 17, { width: 3, axis: 'h', range: 5, speed: 40 });
  b.arc(134, 14, 8, 3);
  b.ground(142, 149, F);
  b.e('drone', 138, 11, { speed: 26, range: 10 });
  b.e('goal', 146, F - 1);
  return b.done();
}

function level6() {
  const b = new B({ name: 'Walrus Throne', author: 'Penguin Studio', theme: 'ice', w: 48, h: 20, music: 'boss', backdrop: 'night', timeLimit: 0, seed: 66, wall: [3, 20] });
  const F = 16;
  b.fill(0, 0, 47, 2, T.STONE);
  b.ground(0, 47, F);
  b.e('start', 3, F - 1);
  b.sign(5, F - 1, 'The Grand Walrus guards the golden key! Stomp his head — or throw snowballs.');
  b.row(6, 10, 12, T.ONEWAY); b.row(17, 21, 12, T.ONEWAY); b.row(26, 30, 12, T.ONEWAY); b.row(36, 40, 12, T.ONEWAY);
  b.row(20, 27, 8, T.ONEWAY);
  b.blocks(8, 9, '!'); b.blocks(38, 9, '!'); b.e('orb', 22, 7); b.e('orb', 9, 11);
  b.coins(6, 11, 5); b.coins(36, 11, 5); b.coins(21, 7, 6);
  b.e('walrus', 30, F - 1, { hp: 5 });
  b.fill(44, 3, 44, F - 3, T.STONE);
  b.e('door', 44, F - 1, { color: 'gold' });
  b.e('goal', 45, F - 1);
  return b.done();
}

export const DEMOS = [
  { id: 'd1', title: 'First Waddle', blurb: 'Frostbite Fields — learn to walk, jump, run and stomp.', difficulty: 1, build: level1 },
  { id: 'd2', title: 'Pine Hollow Trail', blurb: 'Climb to the treetops for the golden key.', difficulty: 2, build: level2 },
  { id: 'd3', title: 'Slippery Slopes', blurb: 'Ice, conveyors, crumbling bridges and a star run.', difficulty: 3, build: level3 },
  { id: 'd4', title: 'Crystal Caverns', blurb: 'Slammers, saws, lava platforms and a ruby key.', difficulty: 4, build: level4 },
  { id: 'd5', title: 'Ember Forge', blurb: 'A race against the clock across lava and fire.', difficulty: 5, build: level5 },
  { id: 'd6', title: 'Walrus Throne', blurb: 'Boss fight! Defeat the Grand Walrus.', difficulty: 5, build: level6 },
];

export function buildDemo(id) { const d = DEMOS.find((x) => x.id === id); return d ? d.build() : null; }
export function buildCampaign() { return { name: 'Penguin Parade', author: 'Penguin Studio', levels: DEMOS.map((d) => d.build()) }; }
